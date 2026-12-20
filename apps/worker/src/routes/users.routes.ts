import { Hono } from 'hono';
import { updateUserRoleSchema } from '@civicpulse/shared';
import type { AppEnv } from '../types.js';
import { fail, ok } from '../utils/response.js';
import { requireRoles } from '../middleware/auth.js';
import { findUserById, listUsers, updateUserRole } from '../repositories/user.repo.js';
import { findDepartmentById } from '../repositories/department.repo.js';
import { writeAuditLog } from '../repositories/audit.repo.js';

export const usersRoutes = new Hono<AppEnv>();

usersRoutes.use('*', requireRoles('ADMIN'));

usersRoutes.get('/', async (c) => {
  const page = Math.max(1, Number.parseInt(c.req.query('page') ?? '1', 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(c.req.query('pageSize') ?? '20', 10) || 20));
  const { items, total } = await listUsers(c.env.DB, {
    role: c.req.query('role') || undefined,
    departmentId: c.req.query('departmentId') || undefined,
    search: c.req.query('search') || undefined,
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

usersRoutes.get('/:id', async (c) => {
  const user = await findUserById(c.env.DB, c.req.param('id'));
  if (!user) return fail(c, 'User not found', 404);
  return ok(c, user);
});

usersRoutes.patch('/:id/role', async (c) => {
  const actor = c.get('user')!;
  const id = c.req.param('id');
  const body = updateUserRoleSchema.parse(await c.req.json());

  const target = await findUserById(c.env.DB, id);
  if (!target) return fail(c, 'User not found', 404);

  if (actor.id === id && body.role !== 'ADMIN') {
    return fail(c, 'You cannot remove your own administrator role', 400);
  }

  let departmentId = body.role === 'AUTHORITY' ? (body.departmentId ?? target.departmentId) : null;
  if (body.role === 'AUTHORITY' && departmentId) {
    const dept = await findDepartmentById(c.env.DB, departmentId);
    if (!dept) return fail(c, 'Selected department does not exist', 400);
  }
  if (body.role === 'AUTHORITY' && !departmentId) {
    return fail(c, 'Authority users must be assigned to a department', 400);
  }

  await updateUserRole(c.env.DB, id, {
    role: body.role,
    departmentId,
    isActive: body.isActive,
  });

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'USER_ROLE_UPDATED',
    entityType: 'USER',
    entityId: id,
    details: `role=${body.role}, departmentId=${departmentId ?? 'none'}, isActive=${body.isActive ?? target.isActive}`,
  });

  const updated = await findUserById(c.env.DB, id);
  return ok(c, updated, 'User role updated successfully');
});
