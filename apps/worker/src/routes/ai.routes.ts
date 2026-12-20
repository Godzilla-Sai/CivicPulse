import { Hono } from 'hono';
import {
  aiAnalyzeRequestSchema,
  duplicateCheckRequestSchema,
  reviewDuplicateSchema,
  type DuplicateReviewStatus,
} from '@civicpulse/shared';
import type { AppEnv } from '../types.js';
import { fail, ok } from '../utils/response.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rate-limit.js';
import { analyzeComplaintWithAi } from '../services/ai/ai.service.js';
import { detectDuplicates } from '../services/duplicate/duplicate.service.js';
import {
  getAiAnalysisByComplaintId,
  listAiAnalyses,
  listDuplicates,
  reviewDuplicate,
  upsertAiAnalysis,
} from '../repositories/ai.repo.js';
import { writeAuditLog } from '../repositories/audit.repo.js';

export const aiRoutes = new Hono<AppEnv>();

aiRoutes.use('*', requireAuth);

// Live AI triage preview (used during complaint wizard step 1/2) or re-analysis
aiRoutes.post(
  '/analyze',
  rateLimit({ keyPrefix: 'ai-analyze', limit: 30, windowSeconds: 60 }),
  async (c) => {
    const body = aiAnalyzeRequestSchema.parse(await c.req.json());
    const user = c.get('user')!;

    const result = await analyzeComplaintWithAi(c.env, {
      complaintId: body.complaintId ?? 'preview',
      title: body.title,
      description: body.description,
      locality: body.locality,
      hasImages: body.hasImages,
    });

    if (body.complaintId && (user.role === 'ADMIN' || user.role === 'AUTHORITY')) {
      const saved = await upsertAiAnalysis(c.env.DB, result);
      await c.env.DB.prepare(
        `UPDATE complaints SET severity_level = ?, priority_score = ?, ai_status = 'COMPLETED', updated_at = ? WHERE id = ?`,
      )
        .bind(saved.severityLevel, saved.priorityScore, new Date().toISOString(), body.complaintId)
        .run();

      await writeAuditLog(c.env.DB, {
        actorId: user.id,
        action: 'AI_REANALYZED',
        entityType: 'COMPLAINT',
        entityId: body.complaintId,
        details: `source=${saved.source}, priority=${saved.priorityScore}`,
      });

      return ok(c, saved, 'AI analysis completed and saved');
    }

    return ok(c, { ...result, id: 'preview', createdAt: new Date().toISOString() }, 'Advisory AI analysis generated');
  },
);

aiRoutes.get('/analysis/:complaintId', async (c) => {
  const user = c.get('user')!;
  const complaintId = c.req.param('complaintId');

  const comp = await c.env.DB.prepare(
    `SELECT citizen_id, department_id FROM complaints WHERE id = ? LIMIT 1`,
  )
    .bind(complaintId)
    .first<{ citizen_id: string; department_id: string | null }>();
  if (!comp) return fail(c, 'Complaint not found', 404);
  if (user.role === 'CITIZEN' && comp.citizen_id !== user.id) return fail(c, 'Forbidden', 403);
  if (user.role === 'AUTHORITY' && comp.department_id !== user.departmentId) return fail(c, 'Forbidden', 403);

  const analysis = await getAiAnalysisByComplaintId(c.env.DB, complaintId);
  if (!analysis) return fail(c, 'AI analysis not yet completed for this complaint', 404);
  return ok(c, analysis);
});

aiRoutes.post(
  '/duplicates/check',
  rateLimit({ keyPrefix: 'ai-dup-check', limit: 30, windowSeconds: 60 }),
  async (c) => {
    const body = duplicateCheckRequestSchema.parse(await c.req.json());
    const result = await detectDuplicates(c.env, {
      complaintId: body.complaintId,
      title: body.title,
      description: body.description,
      category: body.category,
      locality: body.locality,
      latitude: body.latitude,
      longitude: body.longitude,
      persist: false,
    });
    return ok(c, result, 'Duplicate check completed');
  },
);

// Admin AI monitoring list
aiRoutes.get('/monitor', requireRoles('ADMIN'), async (c) => {
  const items = await listAiAnalyses(c.env.DB, 100);
  const primaryModel = c.env.AI_VISION_MODEL || c.env.AI_TEXT_MODEL || '@cf/meta/llama-3.2-11b-vision-instruct';
  const summary = {
    total: items.length,
    workersAiCount: items.filter((i) => i.source === 'WORKERS_AI').length,
    heuristicFallbackCount: items.filter((i) => i.source === 'HEURISTIC_FALLBACK').length,
    failedCount: items.filter((i) => i.status === 'FAILED').length,
    visionEnabled: primaryModel.toLowerCase().includes('vision'),
    visionModel: primaryModel,
    vectorizeConfigured: Boolean(c.env.VECTORIZE),
    workersAiConfigured: Boolean(c.env.AI),
  };
  return ok(c, { summary, items });
});

// Admin duplicate review queue
aiRoutes.get('/duplicates', requireRoles('ADMIN', 'AUTHORITY'), async (c) => {
  const status = c.req.query('status') as DuplicateReviewStatus | undefined;
  const items = await listDuplicates(c.env.DB, status);
  return ok(c, { items });
});

aiRoutes.patch('/duplicates/:id', requireRoles('ADMIN'), async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');
  const body = reviewDuplicateSchema.parse(await c.req.json());

  const updated = await reviewDuplicate(
    c.env.DB,
    id,
    body.reviewStatus,
    user.id,
    body.reviewNote ?? null,
  );
  if (!updated) return fail(c, 'Duplicate relationship not found', 404);

  await writeAuditLog(c.env.DB, {
    actorId: user.id,
    action: 'DUPLICATE_REVIEWED',
    entityType: 'DUPLICATE',
    entityId: id,
    details: `reviewStatus=${body.reviewStatus}, note=${body.reviewNote ?? ''}`,
  });

  return ok(c, { id, reviewStatus: body.reviewStatus }, 'Duplicate review recorded');
});
