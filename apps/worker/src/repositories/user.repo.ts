import type { UserRole, UserSummary } from '@civicpulse/shared';

interface UserRow {
  id: string;
  full_name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  department_id: string | null;
  department_name: string | null;
  phone: string | null;
  is_active: number;
  is_demo: number;
  created_at: string;
}

export function mapUserSummary(row: Omit<UserRow, 'password_hash'>): UserSummary {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    departmentId: row.department_id,
    departmentName: row.department_name,
    phone: row.phone,
    isActive: row.is_active === 1,
    isDemo: row.is_demo === 1,
    createdAt: row.created_at,
  };
}

export async function findUserByEmail(db: D1Database, email: string): Promise<UserRow | null> {
  return db
    .prepare(
      `SELECT u.id, u.full_name, u.email, u.password_hash, u.role, u.department_id,
              d.name AS department_name, u.phone, u.is_active, u.is_demo, u.created_at
       FROM users u
       LEFT JOIN departments d ON d.id = u.department_id
       WHERE u.email = ? LIMIT 1`,
    )
    .bind(email.toLowerCase())
    .first<UserRow>();
}

export async function findUserById(db: D1Database, id: string): Promise<UserSummary | null> {
  const row = await db
    .prepare(
      `SELECT u.id, u.full_name, u.email, u.role, u.department_id,
              d.name AS department_name, u.phone, u.is_active, u.is_demo, u.created_at
       FROM users u
       LEFT JOIN departments d ON d.id = u.department_id
       WHERE u.id = ? LIMIT 1`,
    )
    .bind(id)
    .first<Omit<UserRow, 'password_hash'>>();
  return row ? mapUserSummary(row) : null;
}

export async function createUser(
  db: D1Database,
  input: {
    id: string;
    fullName: string;
    email: string;
    passwordHash: string;
    role: UserRole;
    departmentId?: string | null;
    phone?: string | null;
    isDemo?: boolean;
  },
): Promise<void> {
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO users (id, full_name, email, password_hash, role, department_id, phone, is_active, is_demo, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
    )
    .bind(
      input.id,
      input.fullName,
      input.email.toLowerCase(),
      input.passwordHash,
      input.role,
      input.departmentId ?? null,
      input.phone ?? null,
      input.isDemo ? 1 : 0,
      now,
      now,
    )
    .run();
}

export async function listUsers(
  db: D1Database,
  filters: { role?: string; search?: string; departmentId?: string; page: number; pageSize: number },
): Promise<{ items: UserSummary[]; total: number }> {
  const clauses: string[] = [];
  const params: unknown[] = [];

  if (filters.role) {
    clauses.push('u.role = ?');
    params.push(filters.role);
  }
  if (filters.departmentId) {
    clauses.push('u.department_id = ?');
    params.push(filters.departmentId);
  }
  if (filters.search) {
    clauses.push('(u.full_name LIKE ? OR u.email LIKE ?)');
    const q = `%${filters.search}%`;
    params.push(q, q);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const offset = (filters.page - 1) * filters.pageSize;

  const countRow = await db
    .prepare(`SELECT COUNT(*) AS total FROM users u ${where}`)
    .bind(...params)
    .first<{ total: number }>();

  const rows = await db
    .prepare(
      `SELECT u.id, u.full_name, u.email, u.role, u.department_id,
              d.name AS department_name, u.phone, u.is_active, u.is_demo, u.created_at
       FROM users u
       LEFT JOIN departments d ON d.id = u.department_id
       ${where}
       ORDER BY u.created_at DESC
       LIMIT ? OFFSET ?`,
    )
    .bind(...params, filters.pageSize, offset)
    .all<Omit<UserRow, 'password_hash'>>();

  return {
    items: (rows.results ?? []).map(mapUserSummary),
    total: Number(countRow?.total ?? 0),
  };
}

export async function updateUserRole(
  db: D1Database,
  id: string,
  updates: { role: UserRole; departmentId: string | null; isActive?: boolean },
): Promise<void> {
  const now = new Date().toISOString();
  if (typeof updates.isActive === 'boolean') {
    await db
      .prepare(
        `UPDATE users SET role = ?, department_id = ?, is_active = ?, updated_at = ? WHERE id = ?`,
      )
      .bind(updates.role, updates.departmentId, updates.isActive ? 1 : 0, now, id)
      .run();
  } else {
    await db
      .prepare(`UPDATE users SET role = ?, department_id = ?, updated_at = ? WHERE id = ?`)
      .bind(updates.role, updates.departmentId, now, id)
      .run();
  }
}

export async function createSession(
  db: D1Database,
  input: { id: string; userId: string; tokenHash: string; expiresAt: string },
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)`,
    )
    .bind(input.id, input.userId, input.tokenHash, input.expiresAt, new Date().toISOString())
    .run();
}

export async function deleteSessionById(db: D1Database, sessionId: string): Promise<void> {
  await db.prepare(`DELETE FROM sessions WHERE id = ?`).bind(sessionId).run();
}

export async function deleteUserSessions(db: D1Database, userId: string): Promise<void> {
  await db.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(userId).run();
}
