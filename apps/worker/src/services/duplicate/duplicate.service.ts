import {
  DEFAULT_DUPLICATE_THRESHOLDS,
  computeLayer1DuplicateScore,
  extractKeywords,
  haversineDistanceMeters,
  type ComplaintCategory,
} from '@civicpulse/shared';
import type { Env } from '../../types.js';
import { upsertDuplicateMatch } from '../../repositories/ai.repo.js';

const DEFAULT_EMBEDDING_MODEL = '@cf/baai/bge-small-en-v1.5';

export interface DuplicateCandidate {
  duplicateOfId: string;
  title: string;
  category: string;
  locality: string;
  status: string;
  layer1Score: number;
  semanticScore: number | null;
  combinedScore: number;
  distanceMeters: number | null;
  reason: string;
}

async function generateEmbedding(env: Env, text: string): Promise<number[] | null> {
  if (!env.AI) return null;
  try {
    const model = env.AI_EMBEDDING_MODEL || DEFAULT_EMBEDDING_MODEL;
    const res = (await (env.AI.run as (m: string, input: Record<string, unknown>) => Promise<unknown>)(
      model,
      { text: [text.slice(0, 1500)] },
    )) as { data?: number[][] };
    const vec = res?.data?.[0];
    return Array.isArray(vec) && vec.length > 0 ? vec : null;
  } catch {
    return null;
  }
}

async function loadThresholds(db: D1Database): Promise<{
  maxDistanceMeters: number;
  layer1MinScore: number;
  semanticMinScore: number;
}> {
  try {
    const rows = await db
      .prepare(
        `SELECT key, value FROM app_settings WHERE key IN ('duplicate_distance_meters', 'duplicate_similarity_threshold', 'duplicate_semantic_threshold')`,
      )
      .all<{ key: string; value: string }>();
    const map = new Map<string, string>();
    for (const r of rows.results ?? []) map.set(r.key, r.value);
    return {
      maxDistanceMeters: Number(map.get('duplicate_distance_meters') ?? DEFAULT_DUPLICATE_THRESHOLDS.maxDistanceMeters),
      layer1MinScore: Number(map.get('duplicate_similarity_threshold') ?? DEFAULT_DUPLICATE_THRESHOLDS.layer1MinScore),
      semanticMinScore: Number(map.get('duplicate_semantic_threshold') ?? DEFAULT_DUPLICATE_THRESHOLDS.semanticMinScore),
    };
  } catch {
    return {
      maxDistanceMeters: DEFAULT_DUPLICATE_THRESHOLDS.maxDistanceMeters,
      layer1MinScore: DEFAULT_DUPLICATE_THRESHOLDS.layer1MinScore,
      semanticMinScore: DEFAULT_DUPLICATE_THRESHOLDS.semanticMinScore,
    };
  }
}

export async function detectDuplicates(
  env: Env,
  input: {
    complaintId?: string;
    title: string;
    description: string;
    category: ComplaintCategory;
    locality?: string;
    latitude?: number | null;
    longitude?: number | null;
    persist?: boolean;
  },
): Promise<{
  candidates: DuplicateCandidate[];
  vectorizeUsed: boolean;
}> {
  const thresholds = await loadThresholds(env.DB);
  const queryKeywords = extractKeywords(`${input.title} ${input.description}`, 10);
  const nowMs = Date.now();

  // Layer 1: compare against recent complaints from D1 (category, distance, time, keywords)
  const existingRows = await env.DB.prepare(
    `SELECT id, title, description, category, locality, status, latitude, longitude, created_at
     FROM complaints
     WHERE status NOT IN ('REJECTED')
       ${input.complaintId ? 'AND id != ?' : ''}
     ORDER BY created_at DESC
     LIMIT 100`,
  )
    .bind(...(input.complaintId ? [input.complaintId] : []))
    .all<{
      id: string;
      title: string;
      description: string;
      category: string;
      locality: string;
      status: string;
      latitude: number | null;
      longitude: number | null;
      created_at: string;
    }>();

  const existingById = new Map<string, (typeof existingRows.results)[number]>();
  const layer1Scores = new Map<
    string,
    { score: number; distanceMeters: number | null; reasonParts: string[] }
  >();

  for (const row of existingRows.results ?? []) {
    existingById.set(row.id, row);
    const hasCoords =
      input.latitude !== null &&
      input.latitude !== undefined &&
      input.longitude !== null &&
      input.longitude !== undefined &&
      row.latitude !== null &&
      row.longitude !== null;

    const distanceMeters = hasCoords
      ? haversineDistanceMeters(
          Number(input.latitude),
          Number(input.longitude),
          Number(row.latitude),
          Number(row.longitude),
        )
      : null;

    const ageDays = Math.max(0, (nowMs - Date.parse(row.created_at)) / (1000 * 60 * 60 * 24));
    const rowKeywords = extractKeywords(`${row.title} ${row.description}`, 10);
    const sameLocality = Boolean(
      input.locality && row.locality.toLowerCase() === input.locality.toLowerCase(),
    );

    const { score, reasonParts } = computeLayer1DuplicateScore({
      sameCategory: row.category === input.category,
      distanceMeters,
      ageDays,
      keywordsA: queryKeywords,
      keywordsB: rowKeywords,
      sameLocality,
      maxDistanceMeters: thresholds.maxDistanceMeters,
      maxAgeDays: DEFAULT_DUPLICATE_THRESHOLDS.maxAgeDays,
    });

    if (score >= thresholds.layer1MinScore) {
      layer1Scores.set(row.id, { score, distanceMeters, reasonParts });
    }
  }

  // Layer 2: Semantic similarity via Workers AI embeddings + Cloudflare Vectorize (if bound)
  const semanticScores = new Map<string, number>();
  let vectorizeUsed = false;

  if (env.VECTORIZE && env.AI) {
    const embedding = await generateEmbedding(env, `${input.category}: ${input.title}. ${input.description}`);
    if (embedding) {
      vectorizeUsed = true;
      try {
        const matches = await env.VECTORIZE.query(embedding, {
          topK: 5,
          returnMetadata: 'all',
        });
        for (const m of matches.matches ?? []) {
          if (m.id === input.complaintId) continue;
          if (m.score >= thresholds.semanticMinScore) {
            semanticScores.set(m.id, Math.round(m.score * 1000) / 1000);
          }
        }
        // Upsert current complaint embedding into Vectorize for future checks
        if (input.persist && input.complaintId) {
          await env.VECTORIZE.upsert([
            {
              id: input.complaintId,
              values: embedding,
              metadata: {
                category: input.category,
                locality: input.locality ?? '',
              },
            },
          ]);
        }
      } catch {
        vectorizeUsed = false;
      }
    }
  }

  // Combine Layer 1 and Layer 2 candidate IDs
  const allCandidateIds = new Set<string>([...layer1Scores.keys(), ...semanticScores.keys()]);
  const candidates: DuplicateCandidate[] = [];

  for (const candId of allCandidateIds) {
    const row = existingById.get(candId);
    if (!row) continue;

    const l1 = layer1Scores.get(candId);
    const sem = semanticScores.get(candId) ?? null;
    const layer1Score = l1?.score ?? 0;
    const combinedScore =
      sem !== null
        ? Math.round((layer1Score * 0.45 + sem * 0.55) * 1000) / 1000
        : layer1Score;

    const reasons = [...(l1?.reasonParts ?? [])];
    if (sem !== null) {
      reasons.push(`semantic similarity ${Math.round(sem * 100)}%`);
    }

    const candidate: DuplicateCandidate = {
      duplicateOfId: row.id,
      title: row.title,
      category: row.category,
      locality: row.locality,
      status: row.status,
      layer1Score,
      semanticScore: sem,
      combinedScore,
      distanceMeters: l1?.distanceMeters ?? null,
      reason: reasons.length > 0 ? reasons.join(', ') : 'Potential related complaint',
    };
    candidates.push(candidate);

    if (input.persist && input.complaintId) {
      await upsertDuplicateMatch(env.DB, {
        complaintId: input.complaintId,
        duplicateOfId: candId,
        layer1Score: candidate.layer1Score,
        semanticScore: candidate.semanticScore,
        combinedScore: candidate.combinedScore,
        distanceMeters: candidate.distanceMeters,
        reason: candidate.reason,
      });
    }
  }

  candidates.sort((a, b) => b.combinedScore - a.combinedScore);
  return { candidates: candidates.slice(0, 5), vectorizeUsed };
}
