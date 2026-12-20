import type { Env } from '../../types.js';
import { insertNotification } from '../../repositories/notification.repo.js';

export async function emitNotification(
  env: Env,
  payload: {
    userId: string;
    complaintId: string | null;
    type: string;
    title: string;
    message: string;
  },
): Promise<void> {
  if (env.QUEUE) {
    try {
      await env.QUEUE.send({
        type: 'CREATE_NOTIFICATION',
        idempotencyKey: `notif:${payload.type}:${payload.userId}:${payload.complaintId ?? 'sys'}:${Date.now()}`,
        notification: payload,
      });
      return;
    } catch {
      // Fall back to synchronous D1 write if Queue enqueue fails
    }
  }
  await insertNotification(env.DB, payload);
}

export async function notifyAdmins(
  env: Env,
  payload: { complaintId: string | null; type: string; title: string; message: string },
): Promise<void> {
  const admins = await env.DB.prepare(`SELECT id FROM users WHERE role = 'ADMIN' AND is_active = 1`).all<{ id: string }>();
  for (const admin of admins.results ?? []) {
    await emitNotification(env, { userId: admin.id, ...payload });
  }
}

export async function notifyDepartmentOfficers(
  env: Env,
  departmentId: string,
  payload: { complaintId: string | null; type: string; title: string; message: string },
): Promise<void> {
  const officers = await env.DB.prepare(
    `SELECT id FROM users WHERE role = 'AUTHORITY' AND department_id = ? AND is_active = 1`,
  )
    .bind(departmentId)
    .all<{ id: string }>();
  for (const officer of officers.results ?? []) {
    await emitNotification(env, { userId: officer.id, ...payload });
  }
}
