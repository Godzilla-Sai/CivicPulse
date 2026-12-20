import type { AiAnalysis, ComplaintCategory, DuplicateMatch, DuplicateReviewStatus, SeverityLevel } from '@civicpulse/shared';
import { createId } from '../utils/id.js';

interface AiRow {
  id: string;
  complaint_id: string;
  source: 'WORKERS_AI' | 'HEURISTIC_FALLBACK';
  model_name: string;
  vision_analyzed: number;
  predicted_category: string;
  severity_level: SeverityLevel;
  severity_score: number;
  safety_impact_score: number;
  affected_population_score: number;
  evidence_confidence_score: number;
  priority_score: number;
  summary: string;
  recommended_department: string;
  recommended_action: string;
  inspection_steps_json: string;
  keywords_json: string;
  explanation: string;
  confidence: number;
  status: 'COMPLETED' | 'FAILED';
  error_message: string | null;
  created_at: string;
}

function safeParseArray(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function mapAiAnalysis(row: AiRow): AiAnalysis {
  return {
    id: row.id,
    complaintId: row.complaint_id,
    source: row.source,
    modelName: row.model_name,
    visionAnalyzed: row.vision_analyzed === 1,
    predictedCategory: row.predicted_category as ComplaintCategory,
    severityLevel: row.severity_level,
    severityScore: Number(row.severity_score),
    safetyImpactScore: Number(row.safety_impact_score),
    affectedPopulationScore: Number(row.affected_population_score),
    evidenceConfidenceScore: Number(row.evidence_confidence_score),
    priorityScore: Number(row.priority_score),
    summary: row.summary,
    recommendedDepartment: row.recommended_department,
    recommendedAction: row.recommended_action,
    inspectionSteps: safeParseArray(row.inspection_steps_json),
    keywords: safeParseArray(row.keywords_json),
    explanation: row.explanation,
    confidence: Number(row.confidence),
    status: row.status,
    errorMessage: row.error_message,
    createdAt: row.created_at,
  };
}

export async function getAiAnalysisByComplaintId(
  db: D1Database,
  complaintId: string,
): Promise<AiAnalysis | null> {
  const row = await db
    .prepare(`SELECT * FROM ai_analyses WHERE complaint_id = ? LIMIT 1`)
    .bind(complaintId)
    .first<AiRow>();
  return row ? mapAiAnalysis(row) : null;
}

export async function upsertAiAnalysis(
  db: D1Database,
  analysis: Omit<AiAnalysis, 'id' | 'createdAt'>,
): Promise<AiAnalysis> {
  const id = createId('ai');
  const createdAt = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO ai_analyses (
        id, complaint_id, source, model_name, vision_analyzed, predicted_category, severity_level,
        severity_score, safety_impact_score, affected_population_score, evidence_confidence_score,
        priority_score, summary, recommended_department, recommended_action, inspection_steps_json,
        keywords_json, explanation, confidence, status, error_message, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(complaint_id) DO UPDATE SET
        source = excluded.source,
        model_name = excluded.model_name,
        vision_analyzed = excluded.vision_analyzed,
        predicted_category = excluded.predicted_category,
        severity_level = excluded.severity_level,
        severity_score = excluded.severity_score,
        safety_impact_score = excluded.safety_impact_score,
        affected_population_score = excluded.affected_population_score,
        evidence_confidence_score = excluded.evidence_confidence_score,
        priority_score = excluded.priority_score,
        summary = excluded.summary,
        recommended_department = excluded.recommended_department,
        recommended_action = excluded.recommended_action,
        inspection_steps_json = excluded.inspection_steps_json,
        keywords_json = excluded.keywords_json,
        explanation = excluded.explanation,
        confidence = excluded.confidence,
        status = excluded.status,
        error_message = excluded.error_message,
        created_at = excluded.created_at`,
    )
    .bind(
      id,
      analysis.complaintId,
      analysis.source,
      analysis.modelName,
      analysis.visionAnalyzed ? 1 : 0,
      analysis.predictedCategory,
      analysis.severityLevel,
      analysis.severityScore,
      analysis.safetyImpactScore,
      analysis.affectedPopulationScore,
      analysis.evidenceConfidenceScore,
      analysis.priorityScore,
      analysis.summary,
      analysis.recommendedDepartment,
      analysis.recommendedAction,
      JSON.stringify(analysis.inspectionSteps),
      JSON.stringify(analysis.keywords),
      analysis.explanation,
      analysis.confidence,
      analysis.status,
      analysis.errorMessage,
      createdAt,
    )
    .run();

  return { ...analysis, id, createdAt };
}

export async function listAiAnalyses(
  db: D1Database,
  limit = 50,
): Promise<Array<AiAnalysis & { complaintTitle: string; complaintStatus: string }>> {
  const rows = await db
    .prepare(
      `SELECT a.*, c.title AS complaint_title, c.status AS complaint_status
       FROM ai_analyses a
       JOIN complaints c ON c.id = a.complaint_id
       ORDER BY a.created_at DESC
       LIMIT ?`,
    )
    .bind(limit)
    .all<AiRow & { complaint_title: string; complaint_status: string }>();

  return (rows.results ?? []).map((r) => ({
    ...mapAiAnalysis(r),
    complaintTitle: r.complaint_title,
    complaintStatus: r.complaint_status,
  }));
}

export async function upsertDuplicateMatch(
  db: D1Database,
  match: {
    complaintId: string;
    duplicateOfId: string;
    layer1Score: number;
    semanticScore: number | null;
    combinedScore: number;
    distanceMeters: number | null;
    reason: string;
  },
): Promise<void> {
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO complaint_duplicates (
        id, complaint_id, duplicate_of_id, layer1_score, semantic_score, combined_score,
        distance_meters, reason, review_status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)
      ON CONFLICT(complaint_id, duplicate_of_id) DO UPDATE SET
        layer1_score = excluded.layer1_score,
        semantic_score = COALESCE(excluded.semantic_score, complaint_duplicates.semantic_score),
        combined_score = excluded.combined_score,
        distance_meters = excluded.distance_meters,
        reason = excluded.reason,
        updated_at = excluded.updated_at`,
    )
    .bind(
      createId('dup'),
      match.complaintId,
      match.duplicateOfId,
      match.layer1Score,
      match.semanticScore,
      match.combinedScore,
      match.distanceMeters,
      match.reason,
      now,
      now,
    )
    .run();
}

export async function listDuplicates(
  db: D1Database,
  status?: DuplicateReviewStatus,
): Promise<Array<DuplicateMatch & { sourceTitle: string; sourceLocality: string }>> {
  const where = status ? 'WHERE d.review_status = ?' : '';
  const stmt = status
    ? db
        .prepare(
          `SELECT d.*, c1.title AS source_title, c1.locality AS source_locality,
                  c2.title AS dup_title, c2.category AS dup_category,
                  c2.locality AS dup_locality, c2.status AS dup_status
           FROM complaint_duplicates d
           JOIN complaints c1 ON c1.id = d.complaint_id
           JOIN complaints c2 ON c2.id = d.duplicate_of_id
           ${where}
           ORDER BY d.combined_score DESC, d.created_at DESC`,
        )
        .bind(status)
    : db.prepare(
        `SELECT d.*, c1.title AS source_title, c1.locality AS source_locality,
                c2.title AS dup_title, c2.category AS dup_category,
                c2.locality AS dup_locality, c2.status AS dup_status
         FROM complaint_duplicates d
         JOIN complaints c1 ON c1.id = d.complaint_id
         JOIN complaints c2 ON c2.id = d.duplicate_of_id
         ORDER BY d.combined_score DESC, d.created_at DESC`,
      );

  const rows = await stmt.all<{
    id: string;
    complaint_id: string;
    duplicate_of_id: string;
    source_title: string;
    source_locality: string;
    dup_title: string;
    dup_category: string;
    dup_locality: string;
    dup_status: string;
    layer1_score: number;
    semantic_score: number | null;
    combined_score: number;
    distance_meters: number | null;
    reason: string;
    review_status: DuplicateReviewStatus;
    reviewed_by: string | null;
    review_note: string | null;
    created_at: string;
    updated_at: string;
  }>();

  return (rows.results ?? []).map((r) => ({
    id: r.id,
    complaintId: r.complaint_id,
    duplicateOfId: r.duplicate_of_id,
    sourceTitle: r.source_title,
    sourceLocality: r.source_locality,
    duplicateTitle: r.dup_title,
    duplicateCategory: r.dup_category,
    duplicateLocality: r.dup_locality,
    duplicateStatus: r.dup_status as DuplicateMatch['duplicateStatus'],
    layer1Score: Number(r.layer1_score),
    semanticScore: r.semantic_score !== null ? Number(r.semantic_score) : null,
    combinedScore: Number(r.combined_score),
    distanceMeters: r.distance_meters !== null ? Number(r.distance_meters) : null,
    reason: r.reason,
    reviewStatus: r.review_status,
    reviewedBy: r.reviewed_by,
    reviewNote: r.review_note,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function reviewDuplicate(
  db: D1Database,
  id: string,
  reviewStatus: DuplicateReviewStatus,
  reviewedBy: string,
  reviewNote: string | null,
): Promise<boolean> {
  const res = await db
    .prepare(
      `UPDATE complaint_duplicates
       SET review_status = ?, reviewed_by = ?, review_note = ?, updated_at = ?
       WHERE id = ?`,
    )
    .bind(reviewStatus, reviewedBy, reviewNote, new Date().toISOString(), id)
    .run();
  return (res.meta?.changes ?? 0) > 0;
}
