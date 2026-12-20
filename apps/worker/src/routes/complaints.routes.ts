import { Hono } from 'hono';
import {
  MAX_IMAGES_PER_COMPLAINT,
  VALID_STATUS_TRANSITIONS,
  addNoteSchema,
  assignComplaintSchema,
  assignmentDecisionSchema,
  createComplaintSchema,
  feedbackSchema,
  updateComplaintSchema,
  updateStatusSchema,
  type ComplaintStatus,
} from '@civicpulse/shared';
import type { AppEnv } from '../types.js';
import { fail, ok } from '../utils/response.js';
import { createId, generateComplaintId } from '../utils/id.js';
import { verifyTurnstileToken } from '../utils/turnstile.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rate-limit.js';
import {
  addStatusHistory,
  createComplaintRecord,
  getComplaintDetail,
  listComplaints,
  listMapPoints,
} from '../repositories/complaint.repo.js';
import { findDepartmentById } from '../repositories/department.repo.js';
import { writeAuditLog } from '../repositories/audit.repo.js';
import {
  buildR2ObjectKey,
  storeComplaintImage,
  validateImageFile,
} from '../services/storage/r2.service.js';
import {
  emitNotification,
  notifyAdmins,
  notifyDepartmentOfficers,
} from '../services/notifications/notification.service.js';
import { processComplaintAiPipeline } from '../consumers/queue.consumer.js';

export const complaintsRoutes = new Hono<AppEnv>();

// Public map endpoint (returns non-PII generalized complaint coordinates only)
complaintsRoutes.get('/map', async (c) => {
  const user = c.get('user');
  const category = c.req.query('category') || undefined;
  const severity = c.req.query('severity') || undefined;
  const status = c.req.query('status') || undefined;
  const departmentId =
    user?.role === 'AUTHORITY' && user.departmentId
      ? user.departmentId
      : c.req.query('departmentId') || undefined;

  const points = await listMapPoints(c.env.DB, { category, severity, status, departmentId });
  return ok(c, { points }, 'Map complaint coordinates retrieved');
});

complaintsRoutes.use('*', requireAuth);

// List complaints scoped by authenticated role
complaintsRoutes.get('/', async (c) => {
  const user = c.get('user')!;
  const page = Math.max(1, Number.parseInt(c.req.query('page') ?? '1', 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(c.req.query('pageSize') ?? '15', 10) || 15));
  const sortByRaw = c.req.query('sortBy');
  const sortBy =
    sortByRaw === 'priority_score' || sortByRaw === 'status' || sortByRaw === 'updated_at'
      ? sortByRaw
      : 'created_at';
  const sortOrder = c.req.query('sortOrder') === 'asc' ? 'asc' : 'desc';

  let citizenId: string | undefined;
  let departmentId: string | undefined = c.req.query('departmentId') || undefined;

  if (user.role === 'CITIZEN') {
    citizenId = user.id;
    departmentId = undefined;
  } else if (user.role === 'AUTHORITY') {
    departmentId = user.departmentId ?? '__none__';
  }

  const { items, total } = await listComplaints(c.env.DB, {
    citizenId,
    departmentId,
    status: c.req.query('status') || undefined,
    category: c.req.query('category') || undefined,
    severity: c.req.query('severity') || undefined,
    search: c.req.query('search') || undefined,
    dateFrom: c.req.query('dateFrom') || undefined,
    dateTo: c.req.query('dateTo') || undefined,
    sortBy,
    sortOrder,
    page,
    pageSize,
  });

  // Hide citizen personal info from other roles if needed
  const sanitized =
    user.role === 'CITIZEN'
      ? items
      : items.map((item) => ({ ...item }));

  return ok(c, {
    items: sanitized,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  });
});

// Create complaint (Citizens & Admins)
complaintsRoutes.post(
  '/',
  rateLimit({ keyPrefix: 'complaint-create', limit: 20, windowSeconds: 60 }),
  async (c) => {
    const user = c.get('user')!;
    const body = createComplaintSchema.parse(await c.req.json());

    const remoteIp = c.req.header('cf-connecting-ip') ?? null;
    const turnstile = await verifyTurnstileToken(c.env, body.turnstileToken, remoteIp);
    if (!turnstile.valid) {
      return fail(c, turnstile.reason ?? 'Security verification failed', 400);
    }

    const complaintId = await generateComplaintId(c.env.DB);

    await createComplaintRecord(c.env.DB, {
      id: complaintId,
      citizenId: user.id,
      title: body.title,
      description: body.description,
      category: body.category,
      locality: body.locality,
      address: body.address ?? null,
      additionalInfo: body.additionalInfo ?? null,
      latitude: body.latitude ?? null,
      longitude: body.longitude ?? null,
    });

    await addStatusHistory(c.env.DB, {
      complaintId,
      fromStatus: null,
      toStatus: 'SUBMITTED',
      actorId: user.id,
      note: 'Complaint submitted by citizen.',
    });

    await emitNotification(c.env, {
      userId: user.id,
      complaintId,
      type: 'SUBMITTED',
      title: 'Complaint submitted',
      message: `Your report ${complaintId} has been received and queued for AI analysis.`,
    });

    await notifyAdmins(c.env, {
      complaintId,
      type: 'NEW_COMPLAINT',
      title: 'New complaint reported',
      message: `${complaintId}: ${body.title} (${body.locality})`,
    });

    await writeAuditLog(c.env.DB, {
      actorId: user.id,
      action: 'COMPLAINT_CREATED',
      entityType: 'COMPLAINT',
      entityId: complaintId,
      details: `category=${body.category}, locality=${body.locality}, turnstile=${turnstile.mode}`,
    });

    // Trigger AI analysis immediately in tests/dev without Queue, or enqueue on Cloudflare Queues
    const useQueue = Boolean(c.env.QUEUE);
    if (useQueue && c.env.QUEUE) {
      try {
        await c.env.QUEUE.send({
          type: 'ANALYZE_COMPLAINT',
          complaintId,
          idempotencyKey: `analyze:${complaintId}`,
        });
      } catch {
        // Fallback to inline processing if queue send fails
        await processComplaintAiPipeline(c.env, complaintId);
      }
    } else {
      await processComplaintAiPipeline(c.env, complaintId);
    }

    const detail = await getComplaintDetail(c.env.DB, complaintId, user.role !== 'CITIZEN');
    return ok(
      c,
      {
        id: complaintId,
        status: detail?.status ?? 'SUBMITTED',
        turnstileMode: turnstile.mode,
        complaint: detail,
      },
      'Complaint submitted successfully. AI analysis is advisory and subject to authority review.',
      201,
    );
  },
);

// Get complaint details with strict RBAC
complaintsRoutes.get('/:id', async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');
  const includeInternal = user.role === 'AUTHORITY' || user.role === 'ADMIN';
  const detail = await getComplaintDetail(c.env.DB, id, includeInternal);

  if (!detail) {
    return fail(c, 'Complaint not found', 404);
  }
  if (user.role === 'CITIZEN' && detail.citizenId !== user.id) {
    return fail(c, 'You do not have permission to view this complaint', 403);
  }
  if (user.role === 'AUTHORITY' && detail.departmentId !== user.departmentId) {
    return fail(c, 'You can only view complaints assigned to your department', 403);
  }

  return ok(c, detail, 'Complaint details retrieved');
});

// Update complaint details or admin priority override
complaintsRoutes.patch('/:id', async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');
  const body = updateComplaintSchema.parse(await c.req.json());

  const existing = await c.env.DB.prepare(`SELECT * FROM complaints WHERE id = ? LIMIT 1`)
    .bind(id)
    .first<{
      id: string;
      citizen_id: string;
      department_id: string | null;
      title: string;
      description: string;
      category: string;
      locality: string;
      address: string | null;
      additional_info: string | null;
      status: ComplaintStatus;
      priority_override: number | null;
      priority_override_reason: string | null;
    }>();

  if (!existing) return fail(c, 'Complaint not found', 404);

  if (user.role === 'CITIZEN') {
    if (existing.citizen_id !== user.id) {
      return fail(c, 'You cannot modify another citizen complaint', 403);
    }
    if (!['SUBMITTED', 'AI_ANALYZED', 'NEEDS_INFO'].includes(existing.status)) {
      return fail(c, 'This complaint can no longer be edited once under department action', 400);
    }
    if (body.priorityOverride !== undefined) {
      return fail(c, 'Only administrators can override priority scores', 403);
    }
  } else if (user.role === 'AUTHORITY') {
    return fail(c, 'Use the status or note endpoints to update assigned complaints', 403);
  }

  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `UPDATE complaints
     SET title = ?, description = ?, category = ?, locality = ?, address = ?, additional_info = ?,
         priority_override = ?, priority_override_reason = ?, updated_at = ?
     WHERE id = ?`,
  )
    .bind(
      body.title ?? existing.title,
      body.description ?? existing.description,
      body.category ?? existing.category,
      body.locality ?? existing.locality,
      body.address !== undefined ? body.address : existing.address,
      body.additionalInfo !== undefined ? body.additionalInfo : existing.additional_info,
      user.role === 'ADMIN' && body.priorityOverride !== undefined
        ? body.priorityOverride
        : existing.priority_override,
      user.role === 'ADMIN' && body.priorityOverrideReason !== undefined
        ? body.priorityOverrideReason
        : existing.priority_override_reason,
      now,
      id,
    )
    .run();

  await writeAuditLog(c.env.DB, {
    actorId: user.id,
    action: body.priorityOverride !== undefined ? 'PRIORITY_OVERRIDDEN' : 'COMPLAINT_UPDATED',
    entityType: 'COMPLAINT',
    entityId: id,
    details:
      body.priorityOverride !== undefined
        ? `override=${body.priorityOverride}, reason=${body.priorityOverrideReason ?? 'none'}`
        : 'Complaint fields updated',
  });

  const detail = await getComplaintDetail(c.env.DB, id, user.role !== 'CITIZEN');
  return ok(c, detail, 'Complaint updated successfully');
});

// Upload evidence or resolution photograph to R2
complaintsRoutes.post('/:id/images', async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');

  const existing = await c.env.DB.prepare(
    `SELECT id, citizen_id, department_id FROM complaints WHERE id = ? LIMIT 1`,
  )
    .bind(id)
    .first<{ id: string; citizen_id: string; department_id: string | null }>();

  if (!existing) return fail(c, 'Complaint not found', 404);

  if (user.role === 'CITIZEN' && existing.citizen_id !== user.id) {
    return fail(c, 'You do not have permission to upload images to this complaint', 403);
  }
  if (user.role === 'AUTHORITY' && existing.department_id !== user.departmentId) {
    return fail(c, 'You can only upload resolution images for your department complaints', 403);
  }

  const formData = await c.req.formData();
  const rawType = String(formData.get('imageType') ?? 'EVIDENCE').toUpperCase();
  const imageType: 'EVIDENCE' | 'RESOLUTION' =
    rawType === 'RESOLUTION' && (user.role === 'AUTHORITY' || user.role === 'ADMIN')
      ? 'RESOLUTION'
      : 'EVIDENCE';

  const countRow = await c.env.DB.prepare(
    `SELECT COUNT(*) AS cnt FROM complaint_images WHERE complaint_id = ?`,
  )
    .bind(id)
    .first<{ cnt: number }>();

  const files = (formData.getAll('files') as unknown[]).filter((f): f is File => f instanceof File);
  const singleFile = formData.get('file') as unknown;
  if (singleFile instanceof File) files.push(singleFile);

  if (files.length === 0) {
    return fail(c, 'Please attach at least one image file', 400);
  }
  if (Number(countRow?.cnt ?? 0) + files.length > MAX_IMAGES_PER_COMPLAINT * 2) {
    return fail(c, `Maximum image limit reached for this complaint`, 400);
  }

  const uploaded: Array<{
    id: string;
    url: string;
    mimeType: string;
    sizeBytes: number;
    imageType: string;
    storageMode: 'R2' | 'DEV_TEMP_D1';
  }> = [];
  for (const file of files) {
    const check = validateImageFile(file);
    if (!check.valid) {
      return fail(c, check.error, 400);
    }

    const imgId = createId('img');
    const r2Key = buildR2ObjectKey(id, imageType, check.ext);

    await c.env.DB.prepare(
      `INSERT INTO complaint_images (id, complaint_id, image_type, r2_key, mime_type, size_bytes, uploaded_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(imgId, id, imageType, r2Key, file.type, file.size, user.id, new Date().toISOString())
      .run();

    const stored = await storeComplaintImage(c.env, {
      imageId: imgId,
      key: r2Key,
      file,
    });

    uploaded.push({
      id: imgId,
      url: `/api/media/${encodeURIComponent(imgId)}`,
      mimeType: file.type,
      sizeBytes: file.size,
      imageType,
      storageMode: stored.mode,
    });
  }

  const modeLabel = uploaded[0]?.storageMode === 'R2' ? 'R2' : 'temporary private dev storage (no R2)';
  await writeAuditLog(c.env.DB, {
    actorId: user.id,
    action: 'IMAGE_UPLOADED',
    entityType: 'COMPLAINT',
    entityId: id,
    details: `Uploaded ${uploaded.length} ${imageType} image(s) via ${modeLabel}`,
  });

  return ok(c, { images: uploaded }, `${uploaded.length} image(s) uploaded successfully`, 201);
});

// Assign or reassign complaint to a department (ADMIN only)
complaintsRoutes.post('/:id/assign', requireRoles('ADMIN'), async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');
  const body = assignComplaintSchema.parse(await c.req.json());

  const existing = await c.env.DB.prepare(
    `SELECT id, citizen_id, status, title FROM complaints WHERE id = ? LIMIT 1`,
  )
    .bind(id)
    .first<{ id: string; citizen_id: string; status: ComplaintStatus; title: string }>();
  if (!existing) return fail(c, 'Complaint not found', 404);

  const dept = await findDepartmentById(c.env.DB, body.departmentId);
  if (!dept || !dept.isActive) return fail(c, 'Target department not found or inactive', 404);

  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `UPDATE complaint_assignments SET status = 'REASSIGNED', updated_at = ?
     WHERE complaint_id = ? AND status IN ('PENDING', 'ACCEPTED')`,
  )
    .bind(now, id)
    .run();

  const assignmentId = createId('asg');
  await c.env.DB.prepare(
    `INSERT INTO complaint_assignments (id, complaint_id, department_id, assigned_to_user_id, assigned_by_user_id, status, note, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'PENDING', ?, ?, ?)`,
  )
    .bind(
      assignmentId,
      id,
      dept.id,
      body.assignedToUserId ?? null,
      user.id,
      body.note ?? null,
      now,
      now,
    )
    .run();

  const nextStatus: ComplaintStatus =
    existing.status === 'RESOLVED' ? 'RESOLVED' : 'ASSIGNED';

  await c.env.DB.prepare(
    `UPDATE complaints SET department_id = ?, assigned_to_user_id = ?, status = ?, updated_at = ? WHERE id = ?`,
  )
    .bind(dept.id, body.assignedToUserId ?? null, nextStatus, now, id)
    .run();

  await addStatusHistory(c.env.DB, {
    complaintId: id,
    fromStatus: existing.status,
    toStatus: nextStatus,
    actorId: user.id,
    note: body.note ? `Assigned to ${dept.name}: ${body.note}` : `Assigned to ${dept.name}.`,
  });

  await notifyDepartmentOfficers(c.env, dept.id, {
    complaintId: id,
    type: 'ASSIGNED',
    title: 'Complaint assigned to your department',
    message: `${id}: ${existing.title}`,
  });

  await emitNotification(c.env, {
    userId: existing.citizen_id,
    complaintId: id,
    type: 'ASSIGNED',
    title: 'Department assigned',
    message: `Your complaint ${id} has been assigned to ${dept.name}.`,
  });

  await writeAuditLog(c.env.DB, {
    actorId: user.id,
    action: 'COMPLAINT_ASSIGNED',
    entityType: 'COMPLAINT',
    entityId: id,
    details: `Assigned to department=${dept.name} (${dept.id})`,
  });

  const detail = await getComplaintDetail(c.env.DB, id, true);
  return ok(c, detail, `Complaint assigned to ${dept.name}`);
});

// Authority accepts or rejects assignment
complaintsRoutes.post(
  '/:id/assignment/respond',
  requireRoles('AUTHORITY', 'ADMIN'),
  async (c) => {
    const user = c.get('user')!;
    const id = c.req.param('id');
    const body = assignmentDecisionSchema.parse(await c.req.json());

    const complaint = await c.env.DB.prepare(
      `SELECT id, citizen_id, department_id, status FROM complaints WHERE id = ? LIMIT 1`,
    )
      .bind(id)
      .first<{ id: string; citizen_id: string; department_id: string | null; status: ComplaintStatus }>();
    if (!complaint) return fail(c, 'Complaint not found', 404);
    if (user.role === 'AUTHORITY' && complaint.department_id !== user.departmentId) {
      return fail(c, 'You can only respond to assignments in your department', 403);
    }

    const now = new Date().toISOString();
    await c.env.DB.prepare(
      `UPDATE complaint_assignments SET status = ?, assigned_to_user_id = COALESCE(assigned_to_user_id, ?), note = COALESCE(?, note), updated_at = ?
       WHERE complaint_id = ? AND department_id = ? AND status = 'PENDING'`,
    )
      .bind(body.decision, user.id, body.note ?? null, now, id, complaint.department_id)
      .run();

    if (body.decision === 'ACCEPTED') {
      await c.env.DB.prepare(
        `UPDATE complaints SET status = 'ACKNOWLEDGED', assigned_to_user_id = ?, updated_at = ? WHERE id = ?`,
      )
        .bind(user.id, now, id)
        .run();

      await addStatusHistory(c.env.DB, {
        complaintId: id,
        fromStatus: complaint.status,
        toStatus: 'ACKNOWLEDGED',
        actorId: user.id,
        note: body.note ?? 'Assignment accepted by department officer.',
      });

      await emitNotification(c.env, {
        userId: complaint.citizen_id,
        complaintId: id,
        type: 'ACKNOWLEDGED',
        title: 'Complaint acknowledged',
        message: `Your complaint ${id} has been acknowledged by the assigned officer.`,
      });
    } else {
      await addStatusHistory(c.env.DB, {
        complaintId: id,
        fromStatus: complaint.status,
        toStatus: complaint.status,
        actorId: user.id,
        note: `Assignment declined by officer: ${body.note ?? 'Needs reassignment'}`,
        isInternal: true,
      });

      await notifyAdmins(c.env, {
        complaintId: id,
        type: 'ASSIGNMENT_REJECTED',
        title: 'Assignment declined — reassignment needed',
        message: `${user.fullName} declined ${id}: ${body.note ?? 'No reason provided'}`,
      });
    }

    await writeAuditLog(c.env.DB, {
      actorId: user.id,
      action: `ASSIGNMENT_${body.decision}`,
      entityType: 'COMPLAINT',
      entityId: id,
      details: body.note ?? null,
    });

    const detail = await getComplaintDetail(c.env.DB, id, true);
    return ok(c, detail, `Assignment ${body.decision.toLowerCase()}`);
  },
);

// Update complaint status (validated state machine)
complaintsRoutes.patch(
  '/:id/status',
  requireRoles('AUTHORITY', 'ADMIN'),
  async (c) => {
    const user = c.get('user')!;
    const id = c.req.param('id');
    const body = updateStatusSchema.parse(await c.req.json());

    const existing = await c.env.DB.prepare(
      `SELECT id, citizen_id, department_id, status FROM complaints WHERE id = ? LIMIT 1`,
    )
      .bind(id)
      .first<{ id: string; citizen_id: string; department_id: string | null; status: ComplaintStatus }>();
    if (!existing) return fail(c, 'Complaint not found', 404);

    if (user.role === 'AUTHORITY' && existing.department_id !== user.departmentId) {
      return fail(c, 'You can only update complaints assigned to your department', 403);
    }

    const allowedNext = VALID_STATUS_TRANSITIONS[existing.status] ?? [];
    if (body.status !== existing.status && !allowedNext.includes(body.status)) {
      return fail(
        c,
        `Invalid status transition from ${existing.status} to ${body.status}. Allowed: ${allowedNext.join(', ') || 'none'}.`,
        400,
      );
    }

    const now = new Date().toISOString();
    const resolvedAt = body.status === 'RESOLVED' ? now : null;
    await c.env.DB.prepare(
      `UPDATE complaints
       SET status = ?,
           resolution_notes = COALESCE(?, resolution_notes),
           resolved_at = COALESCE(?, resolved_at),
           updated_at = ?
       WHERE id = ?`,
    )
      .bind(body.status, body.resolutionNotes ?? null, resolvedAt, now, id)
      .run();

    await addStatusHistory(c.env.DB, {
      complaintId: id,
      fromStatus: existing.status,
      toStatus: body.status,
      actorId: user.id,
      note: body.resolutionNotes || body.note || `Status updated to ${body.status}.`,
      isInternal: body.isInternal,
    });

    if (!body.isInternal) {
      const notifType =
        body.status === 'RESOLVED'
          ? 'RESOLVED'
          : body.status === 'NEEDS_INFO'
            ? 'NEEDS_INFO'
            : 'STATUS_CHANGED';
      await emitNotification(c.env, {
        userId: existing.citizen_id,
        complaintId: id,
        type: notifType,
        title:
          body.status === 'RESOLVED'
            ? 'Complaint resolved'
            : body.status === 'NEEDS_INFO'
              ? 'Additional information requested'
              : 'Complaint status updated',
        message: `${id} is now ${body.status.replace('_', ' ')}.${body.note ? ` Note: ${body.note}` : ''}`,
      });
    }

    await writeAuditLog(c.env.DB, {
      actorId: user.id,
      action: 'STATUS_UPDATED',
      entityType: 'COMPLAINT',
      entityId: id,
      details: `${existing.status} -> ${body.status}`,
    });

    const detail = await getComplaintDetail(c.env.DB, id, true);
    return ok(c, detail, `Status updated to ${body.status}`);
  },
);

// Add internal/public note
complaintsRoutes.post('/:id/notes', requireRoles('AUTHORITY', 'ADMIN'), async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');
  const body = addNoteSchema.parse(await c.req.json());

  const existing = await c.env.DB.prepare(
    `SELECT id, department_id, status FROM complaints WHERE id = ? LIMIT 1`,
  )
    .bind(id)
    .first<{ id: string; department_id: string | null; status: ComplaintStatus }>();
  if (!existing) return fail(c, 'Complaint not found', 404);

  if (user.role === 'AUTHORITY' && existing.department_id !== user.departmentId) {
    return fail(c, 'You can only add notes to your department complaints', 403);
  }

  await addStatusHistory(c.env.DB, {
    complaintId: id,
    fromStatus: existing.status,
    toStatus: existing.status,
    actorId: user.id,
    note: body.note,
    isInternal: body.isInternal,
  });

  await writeAuditLog(c.env.DB, {
    actorId: user.id,
    action: body.isInternal ? 'INTERNAL_NOTE_ADDED' : 'PUBLIC_NOTE_ADDED',
    entityType: 'COMPLAINT',
    entityId: id,
    details: body.note.slice(0, 120),
  });

  const detail = await getComplaintDetail(c.env.DB, id, true);
  return ok(c, detail, 'Note added');
});

// Status history timeline
complaintsRoutes.get('/:id/history', async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');
  const detail = await getComplaintDetail(c.env.DB, id, user.role !== 'CITIZEN');
  if (!detail) return fail(c, 'Complaint not found', 404);
  if (user.role === 'CITIZEN' && detail.citizenId !== user.id) {
    return fail(c, 'Forbidden', 403);
  }
  if (user.role === 'AUTHORITY' && detail.departmentId !== user.departmentId) {
    return fail(c, 'Forbidden', 403);
  }
  return ok(c, { history: detail.history });
});

// Submit citizen feedback after resolution
complaintsRoutes.post('/:id/feedback', async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');
  const body = feedbackSchema.parse(await c.req.json());

  const existing = await c.env.DB.prepare(
    `SELECT id, citizen_id, status FROM complaints WHERE id = ? LIMIT 1`,
  )
    .bind(id)
    .first<{ id: string; citizen_id: string; status: ComplaintStatus }>();
  if (!existing) return fail(c, 'Complaint not found', 404);
  if (existing.citizen_id !== user.id) {
    return fail(c, 'Only the reporting citizen can submit feedback', 403);
  }
  if (existing.status !== 'RESOLVED') {
    return fail(c, 'Feedback can only be submitted once a complaint is resolved', 400);
  }

  const fbId = createId('fb');
  await c.env.DB.prepare(
    `INSERT INTO feedback (id, complaint_id, citizen_id, rating, comment, created_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(complaint_id) DO UPDATE SET rating = excluded.rating, comment = excluded.comment`,
  )
    .bind(fbId, id, user.id, body.rating, body.comment ?? null, new Date().toISOString())
    .run();

  await writeAuditLog(c.env.DB, {
    actorId: user.id,
    action: 'FEEDBACK_SUBMITTED',
    entityType: 'COMPLAINT',
    entityId: id,
    details: `rating=${body.rating}`,
  });

  const detail = await getComplaintDetail(c.env.DB, id, false);
  return ok(c, detail, 'Thank you for your feedback!', 201);
});
