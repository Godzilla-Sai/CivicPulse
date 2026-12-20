import { Hono } from 'hono';
import type { AppEnv } from '../types.js';
import { ok } from '../utils/response.js';
import { requireRoles } from '../middleware/auth.js';
import {
  getCategoryStats,
  getDepartmentStats,
  getLocalityHotspots,
  getOverviewStats,
  getPriorityStats,
  getPublicStats,
  getTrends,
} from '../repositories/analytics.repo.js';

export const analyticsRoutes = new Hono<AppEnv>();

// Public non-PII live stats for landing page Impact section
analyticsRoutes.get('/public', async (c) => {
  const stats = await getPublicStats(c.env.DB);
  return ok(c, stats, 'Live platform statistics retrieved');
});

analyticsRoutes.use('*', requireRoles('AUTHORITY', 'ADMIN'));

function scopedDepartmentId(c: { get: (k: 'user') => { role: string; departmentId: string | null } | null; req: { query: (k: string) => string | undefined } }): string | undefined {
  const user = c.get('user');
  if (user?.role === 'AUTHORITY') return user.departmentId ?? '__none__';
  return c.req.query('departmentId') || undefined;
}

analyticsRoutes.get('/overview', async (c) => {
  const overview = await getOverviewStats(c.env.DB, scopedDepartmentId(c));
  return ok(c, overview);
});

analyticsRoutes.get('/categories', async (c) => {
  const categories = await getCategoryStats(c.env.DB, scopedDepartmentId(c));
  return ok(c, { items: categories });
});

analyticsRoutes.get('/priorities', async (c) => {
  const priorities = await getPriorityStats(c.env.DB, scopedDepartmentId(c));
  return ok(c, { items: priorities });
});

analyticsRoutes.get('/departments', async (c) => {
  const departments = await getDepartmentStats(c.env.DB);
  return ok(c, { items: departments });
});

analyticsRoutes.get('/trends', async (c) => {
  const [trends, hotspots] = await Promise.all([
    getTrends(c.env.DB, scopedDepartmentId(c)),
    getLocalityHotspots(c.env.DB, scopedDepartmentId(c)),
  ]);
  return ok(c, { trends, hotspots });
});
