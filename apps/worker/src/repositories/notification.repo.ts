import type { NotificationItem } from '@civicpulse/shared';
import { createId } from '../utils/id.js';

export async function insertNotification(
  db: D1Database,
  input: {
    userId: string;
    complaintId: string | null;
    type: string;
    title: string;
    message: string;
  },
): Promise<string> {
  const id = createId('notif');
  await db
    .prepare(
      `INSERT INTO notifications (id, user_id, complaint_id, type, title, message, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
    )
    .bind(
      id,
      input.userId,
      input.complaintId,
      input.type,
      input.title,
      input.message,
      new Date().toISOString(),
    )
    .run();
  return id;
}

export async function listUserNotifications(
  db: D1Database,
  userId: string,
  limit = 50,
): Promise<{ items: NotificationItem[]; unreadCount: number }> {
  const rows = await db
    .prepare(
      `SELECT id, user_id, complaint_id, type, title, message, is_read, created_at
       FROM notifications
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT ?`,
    )
    .bind(userId, limit)
    .all<{
      id: string;
      user_id: string;
      complaint_id: string | null;
      type: string;
      title: string;
      message: string;
      is_read: number;
      created_at: string;
    }>();

  const unreadRow = await db
    .prepare(`SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = 0`)
    .bind(userId)
    .first<{ cnt: number }>();

  return {
    items: (rows.results ?? []).map((r) => ({
      id: r.id,
      userId: r.user_id,
      complaintId: r.complaint_id,
      type: r.type,
      title: r.title,
      message: r.message,
      isRead: r.is_read === 1,
      createdAt: r.created_at,
    })),
    unreadCount: Number(unreadRow?.cnt ?? 0),
  };
}

export async function markNotificationRead(
  db: D1Database,
  id: string,
  userId: string,
): Promise<boolean> {
  const res = await db
    .prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`)
    .bind(id, userId)
    .run();
  return (res.meta?.changes ?? 0) > 0;
}

export async function markAllNotificationsRead(db: D1Database, userId: string): Promise<void> {
  await db.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0`).bind(userId).run();
}
