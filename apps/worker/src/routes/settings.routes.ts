import { Hono } from 'hono';
import { updateSettingSchema } from '@civicpulse/shared';
import type { AppEnv } from '../types.js';
import { ok } from '../utils/response.js';
import { requireRoles } from '../middleware/auth.js';
import { writeAuditLog } from '../repositories/audit.repo.js';

export const settingsRoutes = new Hono<AppEnv>();

settingsRoutes.use('*', requireRoles('ADMIN'));

settingsRoutes.get('/', async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT key, value, updated_by, updated_at FROM app_settings ORDER BY key ASC`,
  ).all<{ key: string; value: string; updated_by: string | null; updated_at: string }>();

  const infra = {
    d1Bound: Boolean(c.env.DB),
    r2Bound: Boolean(c.env.R2_BUCKET),
    imageStorageMode: c.env.R2_BUCKET ? 'R2' : 'DEV_TEMP_D1',
    aiBound: Boolean(c.env.AI),
    aiVisionModel: c.env.AI_VISION_MODEL || c.env.AI_TEXT_MODEL || '@cf/meta/llama-3.2-11b-vision-instruct',
    queueBound: Boolean(c.env.QUEUE),
    vectorizeBound: Boolean(c.env.VECTORIZE),
    turnstileConfigured: Boolean(c.env.TURNSTILE_SECRET_KEY),
    environment: c.env.ENVIRONMENT ?? 'development',
  };

  return ok(c, { settings: rows.results ?? [], infrastructure: infra });
});

settingsRoutes.put('/', async (c) => {
  const user = c.get('user')!;
  const body = updateSettingSchema.parse(await c.req.json());
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO app_settings (key, value, updated_by, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
  )
    .bind(body.key, body.value, user.id, now)
    .run();

  await writeAuditLog(c.env.DB, {
    actorId: user.id,
    action: 'SETTING_UPDATED',
    entityType: 'SETTING',
    entityId: body.key,
    details: body.value.slice(0, 200),
  });

  return ok(c, { key: body.key, value: body.value, updatedAt: now }, 'Setting saved');
});
