import { Hono } from 'hono';
import type { AppEnv } from '../types.js';
import { fail, ok } from '../utils/response.js';
import { requireAuth } from '../middleware/auth.js';
import {
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../repositories/notification.repo.js';

export const notificationsRoutes = new Hono<AppEnv>();

notificationsRoutes.use('*', requireAuth);

notificationsRoutes.get('/', async (c) => {
  const user = c.get('user')!;
  const data = await listUserNotifications(c.env.DB, user.id, 60);
  return ok(c, data);
});

notificationsRoutes.patch('/read-all', async (c) => {
  const user = c.get('user')!;
  await markAllNotificationsRead(c.env.DB, user.id);
  return ok(c, { updated: true }, 'All notifications marked as read');
});

notificationsRoutes.patch('/:id/read', async (c) => {
  const user = c.get('user')!;
  const updated = await markNotificationRead(c.env.DB, c.req.param('id'), user.id);
  if (!updated) return fail(c, 'Notification not found', 404);
  return ok(c, { updated: true }, 'Notification marked as read');
});
