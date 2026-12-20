import { Hono } from 'hono';
import { createDepartmentSchema, updateDepartmentSchema } from '@civicpulse/shared';
import type { AppEnv } from '../types.js';
import { fail, ok } from '../utils/response.js';
import { createId } from '../utils/id.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import {
  createDepartment,
  findDepartmentById,
  listDepartments,
  updateDepartment,
} from '../repositories/department.repo.js';
import { writeAuditLog } from '../repositories/audit.repo.js';

export const departmentsRoutes = new Hono<AppEnv>();

departmentsRoutes.get('/', requireAuth, async (c) => {
  const user = c.get('user')!;
  const items = await listDepartments(c.env.DB, user.role === 'ADMIN');
  return ok(c, { items });
});

departmentsRoutes.post('/', requireRoles('ADMIN'), async (c) => {
  const user = c.get('user')!;
  const body = createDepartmentSchema.parse(await c.req.json());

  try {
    const dept = await createDepartment(c.env.DB, {
      id: createId('dept'),
      name: body.name,
      code: body.code,
      description: body.description,
      contactEmail: body.contactEmail ?? null,
    });
    await writeAuditLog(c.env.DB, {
      actorId: user.id,
      action: 'DEPARTMENT_CREATED',
      entityType: 'DEPARTMENT',
      entityId: dept.id,
      details: `Created department ${dept.name} (${dept.code})`,
    });
    return ok(c, dept, 'Department created', 201);
  } catch {
    return fail(c, 'A department with that name or code already exists', 409);
  }
});

departmentsRoutes.patch('/:id', requireRoles('ADMIN'), async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');
  const body = updateDepartmentSchema.parse(await c.req.json());

  const existing = await findDepartmentById(c.env.DB, id);
  if (!existing) return fail(c, 'Department not found', 404);

  await updateDepartment(c.env.DB, id, body);
  await writeAuditLog(c.env.DB, {
    actorId: user.id,
    action: 'DEPARTMENT_UPDATED',
    entityType: 'DEPARTMENT',
    entityId: id,
    details: JSON.stringify(body),
  });

  const updated = await findDepartmentById(c.env.DB, id);
  return ok(c, updated, 'Department updated');
});
