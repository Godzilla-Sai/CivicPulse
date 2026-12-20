import type { Env, QueueMessagePayload } from '../types.js';
import { analyzeComplaintWithAi, type VisionImageInput } from '../services/ai/ai.service.js';
import { readStoredImage } from '../services/storage/r2.service.js';
import { detectDuplicates } from '../services/duplicate/duplicate.service.js';
import { upsertAiAnalysis } from '../repositories/ai.repo.js';
import { findDepartmentByName } from '../repositories/department.repo.js';
import { addStatusHistory } from '../repositories/complaint.repo.js';
import { insertNotification } from '../repositories/notification.repo.js';
import { emitNotification, notifyAdmins } from '../services/notifications/notification.service.js';
import { writeAuditLog } from '../repositories/audit.repo.js';

/**
 * Shared idempotent processor invoked both by the Queue consumer and
 * synchronously when Queue binding is unavailable in local dev/tests.
 */
export async function processComplaintAiPipeline(env: Env, complaintId: string): Promise<void> {
  const complaint = await env.DB.prepare(
    `SELECT c.id, c.citizen_id, c.title, c.description, c.category, c.locality,
            c.latitude, c.longitude, c.status, c.department_id,
            (SELECT COUNT(*) FROM complaint_images ci WHERE ci.complaint_id = c.id) AS image_count
     FROM complaints c
     WHERE c.id = ? LIMIT 1`,
  )
    .bind(complaintId)
    .first<{
      id: string;
      citizen_id: string;
      title: string;
      description: string;
      category: string;
      locality: string;
      latitude: number | null;
      longitude: number | null;
      status: string;
      department_id: string | null;
      image_count: number;
    }>();

  if (!complaint) return;

  let firstImage: VisionImageInput | null = null;
  if (Number(complaint.image_count) > 0) {
    const imgRow = await env.DB.prepare(
      `SELECT id, r2_key FROM complaint_images WHERE complaint_id = ? AND image_type = 'EVIDENCE' ORDER BY created_at ASC LIMIT 1`,
    )
      .bind(complaint.id)
      .first<{ id: string; r2_key: string }>();
    if (imgRow) {
      const stored = await readStoredImage(env, imgRow.id, imgRow.r2_key);
      if (stored && stored.bytes.byteLength > 0 && stored.bytes.byteLength <= 4 * 1024 * 1024) {
        firstImage = { bytes: stored.bytes, mimeType: stored.mimeType };
      }
    }
  }

  const analysis = await analyzeComplaintWithAi(env, {
    complaintId: complaint.id,
    title: complaint.title,
    description: complaint.description,
    locality: complaint.locality,
    hasImages: Number(complaint.image_count) > 0,
    image: firstImage,
  });

  await upsertAiAnalysis(env.DB, analysis);

  // Recommend department from configured mapping or department name match
  let recommendedDeptId = complaint.department_id;
  if (!recommendedDeptId) {
    const mapRow = await env.DB.prepare(`SELECT value FROM app_settings WHERE key = 'category_department_map'`)
      .first<{ value: string }>();
    if (mapRow?.value) {
      try {
        const mapObj = JSON.parse(mapRow.value) as Record<string, string>;
        if (mapObj[analysis.predictedCategory]) {
          recommendedDeptId = mapObj[analysis.predictedCategory];
        }
      } catch {
        // Ignore malformed setting JSON
      }
    }
    if (!recommendedDeptId) {
      const dept = await findDepartmentByName(env.DB, analysis.recommendedDepartment);
      if (dept) recommendedDeptId = dept.id;
    }
  }

  const nextStatus = complaint.status === 'SUBMITTED' ? 'AI_ANALYZED' : complaint.status;
  const now = new Date().toISOString();

  await env.DB.prepare(
    `UPDATE complaints
     SET severity_level = ?, priority_score = ?, ai_status = 'COMPLETED',
         department_id = COALESCE(department_id, ?),
         status = ?, updated_at = ?
     WHERE id = ?`,
  )
    .bind(analysis.severityLevel, analysis.priorityScore, recommendedDeptId, nextStatus, now, complaint.id)
    .run();

  if (complaint.status === 'SUBMITTED') {
    await addStatusHistory(env.DB, {
      complaintId: complaint.id,
      fromStatus: 'SUBMITTED',
      toStatus: 'AI_ANALYZED',
      actorId: null,
      note: `Analysis completed (${analysis.source === 'WORKERS_AI' ? 'Workers AI' : 'Heuristic Fallback'}): ${analysis.predictedCategory} / ${analysis.severityLevel} (${analysis.priorityScore}/100).`,
    });
  }

  // Two-layer duplicate detection (never auto-deletes or auto-merges)
  const dupResult = await detectDuplicates(env, {
    complaintId: complaint.id,
    title: complaint.title,
    description: complaint.description,
    category: analysis.predictedCategory,
    locality: complaint.locality,
    latitude: complaint.latitude,
    longitude: complaint.longitude,
    persist: true,
  });

  if (dupResult.candidates.length > 0) {
    await notifyAdmins(env, {
      complaintId: complaint.id,
      type: 'DUPLICATE_DETECTED',
      title: 'Potential duplicate detected',
      message: `${complaint.id} resembles ${dupResult.candidates[0].duplicateOfId} (${Math.round(dupResult.candidates[0].combinedScore * 100)}% match). Pending human review.`,
    });
  }

  await emitNotification(env, {
    userId: complaint.citizen_id,
    complaintId: complaint.id,
    type: 'AI_ANALYZED',
    title: 'AI analysis completed',
    message: `Your report ${complaint.id} was triaged as ${analysis.severityLevel} priority (${analysis.priorityScore}/100). Advisory only; pending authority review.`,
  });

  await writeAuditLog(env.DB, {
    actorId: null,
    action: 'AI_ANALYSIS_COMPLETED',
    entityType: 'COMPLAINT',
    entityId: complaint.id,
    details: `source=${analysis.source}, model=${analysis.modelName}, priority=${analysis.priorityScore}, duplicates=${dupResult.candidates.length}`,
  });
}

export async function handleQueueBatch(batch: MessageBatch<QueueMessagePayload>, env: Env): Promise<void> {
  for (const msg of batch.messages) {
    const payload = msg.body;
    try {
      if (payload.type === 'ANALYZE_COMPLAINT' && payload.complaintId) {
        await processComplaintAiPipeline(env, payload.complaintId);
      } else if (payload.type === 'CREATE_NOTIFICATION' && payload.notification) {
        await insertNotification(env.DB, payload.notification);
      }
      msg.ack();
    } catch (err) {
      console.error(`[Queue Error] key=${payload.idempotencyKey}`, err instanceof Error ? err.message : String(err));
      msg.retry();
    }
  }
}
