import { PRIORITY_WEIGHTS, type SeverityLevel } from './constants.js';
import type { PriorityBreakdown } from './types.js';

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function severityLevelFromScore(score: number): SeverityLevel {
  const s = clampScore(score);
  if (s >= 90) return 'Critical';
  if (s >= 75) return 'High';
  if (s >= 40) return 'Medium';
  return 'Low';
}

export function baseScoreFromSeverityLevel(level: SeverityLevel): number {
  switch (level) {
    case 'Critical':
      return 94;
    case 'High':
      return 82;
    case 'Medium':
      return 58;
    case 'Low':
      return 28;
  }
}

export function calculateWeightedPriority(input: {
  severityScore: number;
  safetyImpactScore: number;
  affectedPopulationScore: number;
  evidenceConfidenceScore: number;
  category: string;
  locality?: string;
}): PriorityBreakdown {
  const severityScore = clampScore(input.severityScore);
  const safetyImpactScore = clampScore(input.safetyImpactScore);
  const affectedPopulationScore = clampScore(input.affectedPopulationScore);
  const evidenceConfidenceScore = clampScore(input.evidenceConfidenceScore);

  const weighted =
    severityScore * PRIORITY_WEIGHTS.severity +
    safetyImpactScore * PRIORITY_WEIGHTS.safetyImpact +
    affectedPopulationScore * PRIORITY_WEIGHTS.affectedPopulation +
    evidenceConfidenceScore * PRIORITY_WEIGHTS.evidenceConfidence;

  const weightedPriorityScore = clampScore(weighted);
  const severityLevel = severityLevelFromScore(weightedPriorityScore);
  const area = input.locality ? ` in ${input.locality}` : '';

  const explanation =
    `AI-assisted priority ${weightedPriorityScore}/100 (${severityLevel}) computed from ` +
    `severity (${severityScore}, 40%), safety impact (${safetyImpactScore}, 30%), ` +
    `affected population (${affectedPopulationScore}, 20%), and evidence confidence (${evidenceConfidenceScore}, 10%) ` +
    `for reported ${input.category.toLowerCase()}${area}. Subject to human verification.`;

  return {
    severityScore,
    safetyImpactScore,
    affectedPopulationScore,
    evidenceConfidenceScore,
    weightedPriorityScore,
    severityLevel,
    explanation,
  };
}

/** Haversine distance in meters between two WGS84 coordinates */
export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'near', 'this', 'that', 'from', 'have', 'been',
  'there', 'here', 'very', 'some', 'area', 'road', 'issue', 'please', 'about',
  'into', 'over', 'after', 'before', 'beside', 'around', 'facing', 'problem',
  'report', 'reported', 'since', 'days', 'week', 'today', 'yesterday', 'still',
]);

export function extractKeywords(text: string, maxKeywords = 8): string[] {
  const normalized = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !STOPWORDS.has(token));

  const counts = new Map<string, number>();
  for (const token of normalized) {
    counts.set(token, (counts.get(token) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, maxKeywords)
    .map(([token]) => token);
}

export function jaccardSimilarity(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setA = new Set(a.map((s) => s.toLowerCase()));
  const setB = new Set(b.map((s) => s.toLowerCase()));
  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function computeLayer1DuplicateScore(params: {
  sameCategory: boolean;
  distanceMeters: number | null;
  ageDays: number;
  keywordsA: string[];
  keywordsB: string[];
  sameLocality: boolean;
  maxDistanceMeters?: number;
  maxAgeDays?: number;
}): { score: number; reasonParts: string[] } {
  const maxDist = params.maxDistanceMeters ?? 500;
  const maxAge = params.maxAgeDays ?? 30;
  const reasonParts: string[] = [];

  const categoryScore = params.sameCategory ? 0.35 : 0;
  if (params.sameCategory) reasonParts.push('matching category');

  let geoScore = 0;
  if (params.distanceMeters !== null) {
    if (params.distanceMeters <= maxDist) {
      geoScore = 0.35 * (1 - params.distanceMeters / (maxDist * 1.25));
      reasonParts.push(`${params.distanceMeters}m apart`);
    }
  } else if (params.sameLocality) {
    geoScore = 0.22;
    reasonParts.push('same locality');
  }

  const timeScore =
    params.ageDays <= maxAge ? 0.1 * (1 - Math.max(0, params.ageDays) / (maxAge * 1.2)) : 0;
  if (params.ageDays <= 7) reasonParts.push('reported within 7 days');

  const kwSim = jaccardSimilarity(params.keywordsA, params.keywordsB);
  const kwScore = Math.min(0.25, kwSim * 0.45);
  if (kwSim >= 0.2) reasonParts.push(`keyword overlap ${Math.round(kwSim * 100)}%`);

  const score = Math.min(1, Math.round((categoryScore + geoScore + timeScore + kwScore) * 1000) / 1000);
  return { score, reasonParts };
}
