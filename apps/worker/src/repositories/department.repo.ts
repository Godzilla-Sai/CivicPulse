import type { Department } from '@civicpulse/shared';

interface DeptRow {
  id: string;
  name: string;
  code: string;
  description: string;
  contact_email: string | null;
  is_active: number;
  open_count?: number;
  resolved_count?: number;
  created_at: string;
  updated_at: string;
}

function mapDepartment(row: DeptRow): Department {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    description: row.description,
    contactEmail: row.contact_email,
    isActive: row.is_active === 1,
    openCount: row.open_count !== undefined ? Number(row.open_count) : undefined,
    resolvedCount: row.resolved_count !== undefined ? Number(row.resolved_count) : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listDepartments(db: D1Database, includeInactive = true): Promise<Department[]> {
  const where = includeInactive ? '' : 'WHERE d.is_active = 1';
  const rows = await db
    .prepare(
      `SELECT d.id, d.name, d.code, d.description, d.contact_email, d.is_active, d.created_at, d.updated_at,
              SUM(CASE WHEN c.id IS NOT NULL AND c.status NOT IN ('RESOLVED', 'REJECTED') THEN 1 ELSE 0 END) AS open_count,
              SUM(CASE WHEN c.status = 'RESOLVED' THEN 1 ELSE 0 END) AS resolved_count
       FROM departments d
       LEFT JOIN complaints c ON c.department_id = d.id
       ${where}
       GROUP BY d.id
       ORDER BY d.name ASC`,
    )
    .all<DeptRow>();
  return (rows.results ?? []).map(mapDepartment);
}

export async function findDepartmentById(db: D1Database, id: string): Promise<Department | null> {
  const row = await db
    .prepare(
      `SELECT id, name, code, description, contact_email, is_active, created_at, updated_at
       FROM departments WHERE id = ? LIMIT 1`,
    )
    .bind(id)
    .first<DeptRow>();
  return row ? mapDepartment(row) : null;
}

export async function findDepartmentByName(db: D1Database, name: string): Promise<Department | null> {
  const row = await db
    .prepare(
      `SELECT id, name, code, description, contact_email, is_active, created_at, updated_at
       FROM departments WHERE LOWER(name) = LOWER(?) LIMIT 1`,
    )
    .bind(name)
    .first<DeptRow>();
  return row ? mapDepartment(row) : null;
}

export async function createDepartment(
  db: D1Database,
  input: { id: string; name: string; code: string; description: string; contactEmail?: string | null },
): Promise<Department> {
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO departments (id, name, code, description, contact_email, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
    )
    .bind(input.id, input.name, input.code, input.description, input.contactEmail ?? null, now, now)
    .run();
  return {
    id: input.id,
    name: input.name,
    code: input.code,
    description: input.description,
    contactEmail: input.contactEmail ?? null,
    isActive: true,
    openCount: 0,
    resolvedCount: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export async function updateDepartment(
  db: D1Database,
  id: string,
  updates: { name?: string; description?: string; contactEmail?: string | null; isActive?: boolean },
): Promise<void> {
  const existing = await findDepartmentById(db, id);
  if (!existing) return;
  const now = new Date().toISOString();
  await db
    .prepare(
      `UPDATE departments SET name = ?, description = ?, contact_email = ?, is_active = ?, updated_at = ? WHERE id = ?`,
    )
    .bind(
      updates.name ?? existing.name,
      updates.description ?? existing.description,
      updates.contactEmail !== undefined ? updates.contactEmail : existing.contactEmail,
      updates.isActive !== undefined ? (updates.isActive ? 1 : 0) : existing.isActive ? 1 : 0,
      now,
      id,
    )
    .run();
}
