import { Hono } from 'hono';
import type { AppEnv } from '../types.js';
import { ok } from '../utils/response.js';
import { requireRoles } from '../middleware/auth.js';
import { listAuditLogs } from '../repositories/audit.repo.js';

export const auditRoutes = new Hono<AppEnv>();

auditRoutes.use('*', requireRoles('ADMIN'));

auditRoutes.get('/', async (c) => {
  const page = Math.max(1, Number.parseInt(c.req.query('page') ?? '1', 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(c.req.query('pageSize') ?? '30', 10) || 30));
  const { items, total } = await listAuditLogs(c.env.DB, {
    action: c.req.query('action') || undefined,
    entityType: c.req.query('entityType') || undefined,
    page,
    pageSize,
  });
  return ok(c, {
    items,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  });
});
