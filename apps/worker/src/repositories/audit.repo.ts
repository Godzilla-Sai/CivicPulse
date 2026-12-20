import type { AuditLogItem } from '@civicpulse/shared';
import { createId } from '../utils/id.js';

export async function writeAuditLog(
  db: D1Database,
  entry: {
    actorId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    details?: string | null;
  },
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      createId('aud'),
      entry.actorId,
      entry.action,
      entry.entityType,
      entry.entityId,
      entry.details ?? null,
      new Date().toISOString(),
    )
    .run();
}

export async function listAuditLogs(
  db: D1Database,
  filters: { action?: string; entityType?: string; page: number; pageSize: number },
): Promise<{ items: AuditLogItem[]; total: number }> {
  const clauses: string[] = [];
  const params: unknown[] = [];

  if (filters.action) {
    clauses.push('a.action LIKE ?');
    params.push(`%${filters.action}%`);
  }
  if (filters.entityType) {
    clauses.push('a.entity_type = ?');
    params.push(filters.entityType);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const offset = (filters.page - 1) * filters.pageSize;

  const countRow = await db
    .prepare(`SELECT COUNT(*) AS total FROM audit_logs a ${where}`)
    .bind(...params)
    .first<{ total: number }>();

  const rows = await db
    .prepare(
      `SELECT a.id, a.actor_id, u.full_name AS actor_name, u.role AS actor_role,
              a.action, a.entity_type, a.entity_id, a.details, a.created_at
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.actor_id
       ${where}
       ORDER BY a.created_at DESC
       LIMIT ? OFFSET ?`,
    )
    .bind(...params, filters.pageSize, offset)
    .all<{
      id: string;
      actor_id: string | null;
      actor_name: string | null;
      actor_role: string | null;
      action: string;
      entity_type: string;
      entity_id: string;
      details: string | null;
      created_at: string;
    }>();

  return {
    items: (rows.results ?? []).map((r) => ({
      id: r.id,
      actorId: r.actor_id,
      actorName: r.actor_name,
      actorRole: r.actor_role,
      action: r.action,
      entityType: r.entity_type,
      entityId: r.entity_id,
      details: r.details,
      createdAt: r.created_at,
    })),
    total: Number(countRow?.total ?? 0),
  };
}
