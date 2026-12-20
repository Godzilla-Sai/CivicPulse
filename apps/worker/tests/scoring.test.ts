import { describe, expect, it } from 'vitest';
import {
  calculateWeightedPriority,
  computeLayer1DuplicateScore,
  extractKeywords,
  haversineDistanceMeters,
  severityLevelFromScore,
} from '@civicpulse/shared';

describe('Priority & Severity Scoring', () => {
  it('calculates exact weighted priority score (40/30/20/10)', () => {
    const result = calculateWeightedPriority({
      severityScore: 90,
      safetyImpactScore: 80,
      affectedPopulationScore: 70,
      evidenceConfidenceScore: 100,
      category: 'Road Damage',
      locality: 'Anna Nagar',
    });
    // 90*0.4 + 80*0.3 + 70*0.2 + 100*0.1 = 36 + 24 + 14 + 10 = 84
    expect(result.weightedPriorityScore).toBe(84);
    expect(result.severityLevel).toBe('High');
    expect(result.explanation).toContain('subject to human verification'.replace('s', 's').replace('subject', 'Subject'));
  });

  it('maps severity levels across all boundary bands', () => {
    expect(severityLevelFromScore(95)).toBe('Critical');
    expect(severityLevelFromScore(90)).toBe('Critical');
    expect(severityLevelFromScore(89)).toBe('High');
    expect(severityLevelFromScore(75)).toBe('High');
    expect(severityLevelFromScore(74)).toBe('Medium');
    expect(severityLevelFromScore(40)).toBe('Medium');
    expect(severityLevelFromScore(39)).toBe('Low');
    expect(severityLevelFromScore(0)).toBe('Low');
  });

  it('computes realistic Haversine distance between Anna Nagar Roundtana reports', () => {
    const dist = haversineDistanceMeters(13.0849, 80.2104, 13.0851, 80.2102);
    expect(dist).toBeGreaterThan(15);
    expect(dist).toBeLessThan(60);
  });

  it('scores nearby matching reports above duplicate threshold', () => {
    const kwA = extractKeywords('There is a large pothole near the bus stand in Anna Nagar');
    const kwB = extractKeywords('A deep hole near the bus shelter in Anna Nagar');
    const { score, reasonParts } = computeLayer1DuplicateScore({
      sameCategory: true,
      distanceMeters: 31,
      ageDays: 1,
      keywordsA: kwA,
      keywordsB: kwB,
      sameLocality: true,
    });
    expect(score).toBeGreaterThan(0.75);
    expect(reasonParts.length).toBeGreaterThanOrEqual(3);
  });
});
