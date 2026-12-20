import type {
  AssignmentStatus,
  ComplaintAssignment,
  ComplaintCategory,
  ComplaintDetail,
  ComplaintImage,
  ComplaintStatus,
  ComplaintSummary,
  DuplicateMatch,
  FeedbackEntry,
  MapComplaintPoint,
  SeverityLevel,
  StatusHistoryEntry,
} from '@civicpulse/shared';
import { createId } from '../utils/id.js';
import { getAiAnalysisByComplaintId } from './ai.repo.js';

interface SummaryRow {
  id: string;
  citizen_id: string;
  citizen_name: string | null;
  title: string;
  description: string;
  category: ComplaintCategory;
  status: ComplaintStatus;
  severity_level: SeverityLevel;
  priority_score: number;
  priority_override: number | null;
  locality: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  department_id: string | null;
  department_name: string | null;
  assigned_to_user_id: string | null;
  assigned_to_name: string | null;
  image_count: number;
  duplicate_count: number;
  ai_status: 'PENDING' | 'COMPLETED' | 'FAILED';
  is_demo: number;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
}

function mapSummary(r: SummaryRow): ComplaintSummary {
  return {
    id: r.id,
    citizenId: r.citizen_id,
    citizenName: r.citizen_name,
    title: r.title,
    description: r.description,
    category: r.category,
    status: r.status,
    severityLevel: r.severity_level,
    priorityScore: Number(r.priority_score),
    priorityOverride: r.priority_override !== null ? Number(r.priority_override) : null,
    locality: r.locality,
    address: r.address,
    latitude: r.latitude !== null ? Number(r.latitude) : null,
    longitude: r.longitude !== null ? Number(r.longitude) : null,
    departmentId: r.department_id,
    departmentName: r.department_name,
    assignedToUserId: r.assigned_to_user_id,
    assignedToName: r.assigned_to_name,
    imageCount: Number(r.image_count ?? 0),
    duplicateCount: Number(r.duplicate_count ?? 0),
    aiStatus: r.ai_status,
    isDemo: r.is_demo === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    resolvedAt: r.resolved_at,
  };
}

export interface ListComplaintsFilter {
  citizenId?: string;
  departmentId?: string;
  status?: string;
  category?: string;
  severity?: string;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: 'created_at' | 'priority_score' | 'status' | 'updated_at';
  sortOrder?: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export async function listComplaints(
  db: D1Database,
  filter: ListComplaintsFilter,
): Promise<{ items: ComplaintSummary[]; total: number }> {
  const clauses: string[] = [];
  const params: unknown[] = [];

  if (filter.citizenId) {
    clauses.push('c.citizen_id = ?');
    params.push(filter.citizenId);
  }
  if (filter.departmentId) {
    clauses.push('c.department_id = ?');
    params.push(filter.departmentId);
  }
  if (filter.status) {
    clauses.push('c.status = ?');
    params.push(filter.status);
  }
  if (filter.category) {
    clauses.push('c.category = ?');
    params.push(filter.category);
  }
  if (filter.severity) {
    clauses.push('c.severity_level = ?');
    params.push(filter.severity);
  }
  if (filter.dateFrom) {
    clauses.push('c.created_at >= ?');
    params.push(filter.dateFrom);
  }
  if (filter.dateTo) {
    clauses.push('c.created_at <= ?');
    params.push(`${filter.dateTo}T23:59:59.999Z`);
  }
  if (filter.search) {
    clauses.push('(c.id LIKE ? OR c.title LIKE ? OR c.description LIKE ? OR c.locality LIKE ?)');
    const q = `%${filter.search}%`;
    params.push(q, q, q, q);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const sortMap: Record<string, string> = {
    created_at: 'c.created_at',
    priority_score: 'COALESCE(c.priority_override, c.priority_score)',
    status: 'c.status',
    updated_at: 'c.updated_at',
  };
  const sortCol = sortMap[filter.sortBy ?? 'created_at'] ?? 'c.created_at';
  const sortDir = filter.sortOrder === 'asc' ? 'ASC' : 'DESC';
  const offset = (filter.page - 1) * filter.pageSize;

  const countRow = await db
    .prepare(`SELECT COUNT(*) AS total FROM complaints c ${where}`)
    .bind(...params)
    .first<{ total: number }>();

  const rows = await db
    .prepare(
      `SELECT c.id, c.citizen_id, u.full_name AS citizen_name, c.title, c.description,
              c.category, c.status, c.severity_level, c.priority_score, c.priority_override,
              c.locality, c.address, c.latitude, c.longitude,
              c.department_id, d.name AS department_name,
              c.assigned_to_user_id, ao.full_name AS assigned_to_name,
              (SELECT COUNT(*) FROM complaint_images ci WHERE ci.complaint_id = c.id) AS image_count,
              (SELECT COUNT(*) FROM complaint_duplicates cd WHERE cd.complaint_id = c.id OR cd.duplicate_of_id = c.id) AS duplicate_count,
              c.ai_status, c.is_demo, c.created_at, c.updated_at, c.resolved_at
       FROM complaints c
       LEFT JOIN users u ON u.id = c.citizen_id
       LEFT JOIN departments d ON d.id = c.department_id
       LEFT JOIN users ao ON ao.id = c.assigned_to_user_id
       ${where}
       ORDER BY ${sortCol} ${sortDir}
       LIMIT ? OFFSET ?`,
    )
    .bind(...params, filter.pageSize, offset)
    .all<SummaryRow>();

  return {
    items: (rows.results ?? []).map(mapSummary),
    total: Number(countRow?.total ?? 0),
  };
}

export async function getComplaintDetail(
  db: D1Database,
  id: string,
  includeInternalNotes: boolean,
): Promise<ComplaintDetail | null> {
  const row = await db
    .prepare(
      `SELECT c.*, u.full_name AS citizen_name, u.email AS citizen_email,
              d.name AS department_name, ao.full_name AS assigned_to_name,
              (SELECT COUNT(*) FROM complaint_images ci WHERE ci.complaint_id = c.id) AS image_count,
              (SELECT COUNT(*) FROM complaint_duplicates cd WHERE cd.complaint_id = c.id OR cd.duplicate_of_id = c.id) AS duplicate_count
       FROM complaints c
       LEFT JOIN users u ON u.id = c.citizen_id
       LEFT JOIN departments d ON d.id = c.department_id
       LEFT JOIN users ao ON ao.id = c.assigned_to_user_id
       WHERE c.id = ? LIMIT 1`,
    )
    .bind(id)
    .first<
      SummaryRow & {
        additional_info: string | null;
        resolution_notes: string | null;
        priority_override_reason: string | null;
        citizen_email: string | null;
      }
    >();

  if (!row) return null;

  const [imagesRes, aiAnalysis, duplicatesRes, historyRes, assignmentsRes, feedbackRow] =
    await Promise.all([
      db
        .prepare(
          `SELECT id, complaint_id, image_type, r2_key, mime_type, size_bytes, uploaded_by, created_at
           FROM complaint_images WHERE complaint_id = ? ORDER BY created_at ASC`,
        )
        .bind(id)
        .all<{
          id: string;
          complaint_id: string;
          image_type: 'EVIDENCE' | 'RESOLUTION';
          r2_key: string;
          mime_type: string;
          size_bytes: number;
          uploaded_by: string;
          created_at: string;
        }>(),
      getAiAnalysisByComplaintId(db, id),
      db
        .prepare(
          `SELECT cd.*,
                  CASE WHEN cd.complaint_id = ? THEN c2.title ELSE c1.title END AS dup_title,
                  CASE WHEN cd.complaint_id = ? THEN c2.category ELSE c1.category END AS dup_category,
                  CASE WHEN cd.complaint_id = ? THEN c2.locality ELSE c1.locality END AS dup_locality,
                  CASE WHEN cd.complaint_id = ? THEN c2.status ELSE c1.status END AS dup_status
           FROM complaint_duplicates cd
           JOIN complaints c1 ON c1.id = cd.complaint_id
           JOIN complaints c2 ON c2.id = cd.duplicate_of_id
           WHERE cd.complaint_id = ? OR cd.duplicate_of_id = ?
           ORDER BY cd.combined_score DESC`,
        )
        .bind(id, id, id, id, id, id)
        .all<{
          id: string;
          complaint_id: string;
          duplicate_of_id: string;
          dup_title: string;
          dup_category: string;
          dup_locality: string;
          dup_status: ComplaintStatus;
          layer1_score: number;
          semantic_score: number | null;
          combined_score: number;
          distance_meters: number | null;
          reason: string;
          review_status: DuplicateMatch['reviewStatus'];
          reviewed_by: string | null;
          review_note: string | null;
          created_at: string;
          updated_at: string;
        }>(),
      db
        .prepare(
          `SELECT h.id, h.complaint_id, h.from_status, h.to_status, h.actor_id,
                  u.full_name AS actor_name, u.role AS actor_role, h.note, h.is_internal, h.created_at
           FROM status_history h
           LEFT JOIN users u ON u.id = h.actor_id
           WHERE h.complaint_id = ? ${includeInternalNotes ? '' : 'AND h.is_internal = 0'}
           ORDER BY h.created_at ASC`,
        )
        .bind(id)
        .all<{
          id: string;
          complaint_id: string;
          from_status: ComplaintStatus | null;
          to_status: ComplaintStatus;
          actor_id: string | null;
          actor_name: string | null;
          actor_role: string | null;
          note: string | null;
          is_internal: number;
          created_at: string;
        }>(),
      db
        .prepare(
          `SELECT a.id, a.complaint_id, a.department_id, d.name AS department_name,
                  a.assigned_to_user_id, u1.full_name AS assigned_to_name,
                  a.assigned_by_user_id, u2.full_name AS assigned_by_name,
                  a.status, a.note, a.created_at, a.updated_at
           FROM complaint_assignments a
           JOIN departments d ON d.id = a.department_id
           LEFT JOIN users u1 ON u1.id = a.assigned_to_user_id
           LEFT JOIN users u2 ON u2.id = a.assigned_by_user_id
           WHERE a.complaint_id = ?
           ORDER BY a.created_at DESC`,
        )
        .bind(id)
        .all<{
          id: string;
          complaint_id: string;
          department_id: string;
          department_name: string;
          assigned_to_user_id: string | null;
          assigned_to_name: string | null;
          assigned_by_user_id: string | null;
          assigned_by_name: string | null;
          status: AssignmentStatus;
          note: string | null;
          created_at: string;
          updated_at: string;
        }>(),
      db
        .prepare(`SELECT id, complaint_id, citizen_id, rating, comment, created_at FROM feedback WHERE complaint_id = ? LIMIT 1`)
        .bind(id)
        .first<{
          id: string;
          complaint_id: string;
          citizen_id: string;
          rating: number;
          comment: string | null;
          created_at: string;
        }>(),
    ]);

  const images: ComplaintImage[] = (imagesRes.results ?? []).map((img) => ({
    id: img.id,
    complaintId: img.complaint_id,
    imageType: img.image_type,
    r2Key: img.r2_key,
    url: `/api/media/${encodeURIComponent(img.id)}`,
    mimeType: img.mime_type,
    sizeBytes: Number(img.size_bytes),
    uploadedBy: img.uploaded_by,
    createdAt: img.created_at,
  }));

  const duplicates: DuplicateMatch[] = (duplicatesRes.results ?? []).map((d) => ({
    id: d.id,
    complaintId: d.complaint_id,
    duplicateOfId: d.duplicate_of_id,
    duplicateTitle: d.dup_title,
    duplicateCategory: d.dup_category,
    duplicateLocality: d.dup_locality,
    duplicateStatus: d.dup_status,
    layer1Score: Number(d.layer1_score),
    semanticScore: d.semantic_score !== null ? Number(d.semantic_score) : null,
    combinedScore: Number(d.combined_score),
    distanceMeters: d.distance_meters !== null ? Number(d.distance_meters) : null,
    reason: d.reason,
    reviewStatus: d.review_status,
    reviewedBy: d.reviewed_by,
    reviewNote: d.review_note,
    createdAt: d.created_at,
    updatedAt: d.updated_at,
  }));

  const history: StatusHistoryEntry[] = (historyRes.results ?? []).map((h) => ({
    id: h.id,
    complaintId: h.complaint_id,
    fromStatus: h.from_status,
    toStatus: h.to_status,
    actorId: h.actor_id,
    actorName: h.actor_name,
    actorRole: h.actor_role,
    note: h.note,
    isInternal: h.is_internal === 1,
    createdAt: h.created_at,
  }));

  const assignments: ComplaintAssignment[] = (assignmentsRes.results ?? []).map((a) => ({
    id: a.id,
    complaintId: a.complaint_id,
    departmentId: a.department_id,
    departmentName: a.department_name,
    assignedToUserId: a.assigned_to_user_id,
    assignedToName: a.assigned_to_name,
    assignedByUserId: a.assigned_by_user_id,
    assignedByName: a.assigned_by_name,
    status: a.status,
    note: a.note,
    createdAt: a.created_at,
    updatedAt: a.updated_at,
  }));

  const feedback: FeedbackEntry | null = feedbackRow
    ? {
        id: feedbackRow.id,
        complaintId: feedbackRow.complaint_id,
        citizenId: feedbackRow.citizen_id,
        rating: Number(feedbackRow.rating),
        comment: feedbackRow.comment,
        createdAt: feedbackRow.created_at,
      }
    : null;

  return {
    ...mapSummary(row),
    additionalInfo: row.additional_info,
    resolutionNotes: row.resolution_notes,
    priorityOverrideReason: row.priority_override_reason,
    citizenEmail: includeInternalNotes ? row.citizen_email : undefined,
    images,
    aiAnalysis,
    duplicates,
    history,
    assignments,
    feedback,
  };
}

export async function createComplaintRecord(
  db: D1Database,
  input: {
    id: string;
    citizenId: string;
    title: string;
    description: string;
    category: ComplaintCategory;
    locality: string;
    address: string | null;
    additionalInfo: string | null;
    latitude: number | null;
    longitude: number | null;
  },
): Promise<void> {
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO complaints (
        id, citizen_id, title, description, category, locality, address, additional_info,
        latitude, longitude, status, severity_level, priority_score, ai_status, is_demo, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SUBMITTED', 'Medium', 50, 'PENDING', 0, ?, ?)`,
    )
    .bind(
      input.id,
      input.citizenId,
      input.title,
      input.description,
      input.category,
      input.locality,
      input.address,
      input.additionalInfo,
      input.latitude,
      input.longitude,
      now,
      now,
    )
    .run();
}

export async function addStatusHistory(
  db: D1Database,
  entry: {
    complaintId: string;
    fromStatus: ComplaintStatus | null;
    toStatus: ComplaintStatus;
    actorId: string | null;
    note: string | null;
    isInternal?: boolean;
  },
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO status_history (id, complaint_id, from_status, to_status, actor_id, note, is_internal, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      createId('hist'),
      entry.complaintId,
      entry.fromStatus,
      entry.toStatus,
      entry.actorId,
      entry.note,
      entry.isInternal ? 1 : 0,
      new Date().toISOString(),
    )
    .run();
}

export async function listMapPoints(
  db: D1Database,
  filters: { category?: string; severity?: string; status?: string; departmentId?: string },
): Promise<MapComplaintPoint[]> {
  const clauses: string[] = ['c.latitude IS NOT NULL', 'c.longitude IS NOT NULL'];
  const params: unknown[] = [];

  if (filters.category) {
    clauses.push('c.category = ?');
    params.push(filters.category);
  }
  if (filters.severity) {
    clauses.push('c.severity_level = ?');
    params.push(filters.severity);
  }
  if (filters.status) {
    clauses.push('c.status = ?');
    params.push(filters.status);
  }
  if (filters.departmentId) {
    clauses.push('c.department_id = ?');
    params.push(filters.departmentId);
  }

  const rows = await db
    .prepare(
      `SELECT c.id, c.title, c.category, c.severity_level, COALESCE(c.priority_override, c.priority_score) AS priority_score,
              c.status, c.locality, c.latitude, c.longitude, d.name AS department_name, c.created_at
       FROM complaints c
       LEFT JOIN departments d ON d.id = c.department_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY c.created_at DESC
       LIMIT 300`,
    )
    .bind(...params)
    .all<{
      id: string;
      title: string;
      category: ComplaintCategory;
      severity_level: SeverityLevel;
      priority_score: number;
      status: ComplaintStatus;
      locality: string;
      latitude: number;
      longitude: number;
      department_name: string | null;
      created_at: string;
    }>();

  return (rows.results ?? []).map((r) => ({
    id: r.id,
    title: r.title,
    category: r.category,
    severityLevel: r.severity_level,
    priorityScore: Number(r.priority_score),
    status: r.status,
    locality: r.locality,
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    departmentName: r.department_name,
    createdAt: r.created_at,
  }));
}
