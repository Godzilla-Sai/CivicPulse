import { Hono } from 'hono';
import type { AppEnv } from '../types.js';
import { fail } from '../utils/response.js';
import { requireAuth } from '../middleware/auth.js';
import { readStoredImage } from '../services/storage/r2.service.js';

export const mediaRoutes = new Hono<AppEnv>();

mediaRoutes.use('*', requireAuth);

/**
 * Authorized private image streaming.
 * Reads from R2 when R2_BUCKET is configured, otherwise from the private RBAC-gated
 * `dev_temp_images` table in D1. Citizens can only view images on their own complaints;
 * authorities only their department's complaints.
 */
mediaRoutes.get('/:imageId', async (c) => {
  const user = c.get('user')!;
  const imageId = c.req.param('imageId');

  const row = await c.env.DB.prepare(
    `SELECT ci.id, ci.r2_key, ci.mime_type, c.citizen_id, c.department_id
     FROM complaint_images ci
     JOIN complaints c ON c.id = ci.complaint_id
     WHERE ci.id = ? LIMIT 1`,
  )
    .bind(imageId)
    .first<{
      id: string;
      r2_key: string;
      mime_type: string;
      citizen_id: string;
      department_id: string | null;
    }>();

  if (!row) return fail(c, 'Image not found', 404);
  if (user.role === 'CITIZEN' && row.citizen_id !== user.id) {
    return fail(c, 'Forbidden', 403);
  }
  if (user.role === 'AUTHORITY' && row.department_id !== user.departmentId) {
    return fail(c, 'Forbidden', 403);
  }

  const stored = await readStoredImage(c.env, row.id, row.r2_key);
  if (!stored) {
    return fail(c, 'Image binary not found in storage', 404);
  }

  const headers = new Headers();
  headers.set('Content-Type', stored.mimeType || row.mime_type);
  headers.set('Cache-Control', 'private, max-age=3600');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Storage-Mode', stored.mode);

  return new Response(stored.bytes, { status: 200, headers });
});
