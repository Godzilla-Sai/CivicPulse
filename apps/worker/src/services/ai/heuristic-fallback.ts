import {
  DEFAULT_CATEGORY_DEPARTMENT_MAP,
  aiStructuredOutputSchema,
  extractKeywords,
  type AiStructuredOutput,
  type ComplaintCategory,
  type SeverityLevel,
} from '@civicpulse/shared';

interface RuleMatch {
  category: ComplaintCategory;
  terms: string[];
  baseSafety: number;
  basePopulation: number;
  action: string;
  steps: string[];
}

const CATEGORY_RULES: RuleMatch[] = [
  {
    category: 'Drainage Issue',
    terms: ['drain', 'drainage', 'sewage', 'manhole', 'gutter', 'clogged', 'overflow', 'stormwater', 'stagnation'],
    baseSafety: 68,
    basePopulation: 72,
    action: 'Inspect drainage line, barricade any open manhole immediately, and clear blockages.',
    steps: ['Verify hazard area and place warning cones', 'Inspect grate/chamber for silt or structural failure', 'Desilt or replace damaged cover'],
  },
  {
    category: 'Water Leakage',
    terms: ['water', 'leak', 'leakage', 'pipe', 'pipeline', 'burst', 'tap', 'supply', 'flooding', 'pressure'],
    baseSafety: 64,
    basePopulation: 78,
    action: 'Inspect supply line, isolate leaking valve if active burst, and schedule repair crew.',
    steps: ['Locate leak point and verify pressure loss', 'Isolate nearest sluice valve if gushing', 'Repair joint or replace pipe section'],
  },
  {
    category: 'Streetlight Failure',
    terms: ['streetlight', 'light', 'lamp', 'dark', 'flickering', 'pole', 'bulb', 'led', 'night', 'outage'],
    baseSafety: 70,
    basePopulation: 66,
    action: 'Inspect feeder pillar circuit, verify pole safety, and restore public lighting.',
    steps: ['Check feeder pillar MCB and timer relay', 'Inspect affected pole wiring for faults', 'Replace defective luminaire or driver'],
  },
  {
    category: 'Garbage Accumulation',
    terms: ['garbage', 'trash', 'waste', 'bin', 'dump', 'litter', 'odor', 'smell', 'rubbish', 'debris'],
    baseSafety: 50,
    basePopulation: 72,
    action: 'Dispatch waste collection vehicle to clear accumulation and sanitize the site.',
    steps: ['Verify volume and accessibility for compactor truck', 'Clear spillover and disinfect pad', 'Adjust pickup schedule if recurring'],
  },
  {
    category: 'Public Sanitation',
    terms: ['toilet', 'restroom', 'urinal', 'sanitation', 'hygiene', 'washroom', 'filthy'],
    baseSafety: 48,
    basePopulation: 65,
    action: 'Dispatch sanitation maintenance crew to clean and repair public facility fixtures.',
    steps: ['Inspect plumbing and door hardware', 'Perform deep cleaning and disinfection', 'Replace damaged fittings'],
  },
  {
    category: 'Fallen Trees',
    terms: ['tree', 'branch', 'fallen', 'uprooted', 'blocking', 'blocked', 'obstructing'],
    baseSafety: 82,
    basePopulation: 78,
    action: 'Clear fallen tree/branch safely and reopen obstructed carriageway.',
    steps: ['Place traffic cones and check overhead wires', 'Cut timber into manageable sections', 'Remove debris and sweep lane'],
  },
  {
    category: 'Road Damage',
    terms: ['pothole', 'hole', 'road', 'asphalt', 'crack', 'crater', 'bump', 'tar', 'street', 'highway'],
    baseSafety: 74,
    basePopulation: 78,
    action: 'Inspect road surface damage, deploy temporary warning markers, and schedule patching.',
    steps: ['Assess crater depth and traffic exposure', 'Place safety cones around active hazard', 'Apply compacted cold/hot-mix patch'],
  },
  {
    category: 'Infrastructure Damage',
    terms: ['footpath', 'sidewalk', 'paver', 'tile', 'railing', 'bench', 'wall', 'bridge', 'signboard', 'curb'],
    baseSafety: 52,
    basePopulation: 58,
    action: 'Inspect damaged public asset and schedule civil repair during ward maintenance cycle.',
    steps: ['Document structural defect measurements', 'Mark tripping or fall hazard if present', 'Repair or replace damaged asset'],
  },
];

const URGENCY_TERMS = ['open manhole', 'burst', 'gushing', 'flooding', 'accident', 'dangerous', 'live wire', 'emergency', 'collapse', 'deep', 'major', 'critical', 'severe', 'sparking'];
const LOW_TERMS = ['minor', 'small', 'slight', 'cosmetic', 'faded', 'flickering'];

/**
 * Deterministic non-LLM heuristic fallback used ONLY when Cloudflare Workers AI
 * is unavailable (e.g. offline local dev or API failure). Explicitly labeled as
 * `HEURISTIC_FALLBACK` in the database and UI — never disguised as live AI.
 */
export function runHeuristicAnalysis(input: {
  title: string;
  description: string;
  locality?: string;
}): {
  output: AiStructuredOutput;
  severityScore: number;
  safetyImpactScore: number;
  affectedPopulationScore: number;
} {
  const combined = `${input.title} ${input.description}`.toLowerCase();

  let bestRule: RuleMatch | null = null;
  let bestHits = 0;

  for (const rule of CATEGORY_RULES) {
    const hits = rule.terms.reduce((acc, term) => (combined.includes(term) ? acc + 1 : acc), 0);
    if (hits > bestHits) {
      bestHits = hits;
      bestRule = rule;
    }
  }

  const category: ComplaintCategory = bestRule?.category ?? 'Other';
  const department = DEFAULT_CATEGORY_DEPARTMENT_MAP[category];
  const keywords = extractKeywords(`${input.title} ${input.description}`, 7);
  const finalKeywords = keywords.length > 0 ? keywords : [category.toLowerCase().split(' ')[0]];

  const urgencyHits = URGENCY_TERMS.reduce((acc, term) => (combined.includes(term) ? acc + 1 : acc), 0);
  const lowHits = LOW_TERMS.reduce((acc, term) => (combined.includes(term) ? acc + 1 : acc), 0);

  const safetyImpactScore = Math.max(
    25,
    Math.min(98, (bestRule?.baseSafety ?? 52) + urgencyHits * 10 - lowHits * 12),
  );
  const affectedPopulationScore = Math.max(
    25,
    Math.min(95, (bestRule?.basePopulation ?? 55) + urgencyHits * 6 - lowHits * 10),
  );
  const severityScore = Math.max(
    22,
    Math.min(97, Math.round(safetyImpactScore * 0.55 + affectedPopulationScore * 0.45)),
  );

  let severity: SeverityLevel = 'Medium';
  if (severityScore >= 90) severity = 'Critical';
  else if (severityScore >= 75) severity = 'High';
  else if (severityScore < 40) severity = 'Low';

  const summarySource = input.title.trim();
  const area = input.locality ? ` in ${input.locality}` : '';
  const summary =
    summarySource.length >= 12
      ? `${summarySource}${area} — flagged for ${department} review.`
      : `Reported ${category.toLowerCase()}${area} requiring ${department} inspection.`;

  const output = aiStructuredOutputSchema.parse({
    category,
    severity,
    summary: summary.slice(0, 380),
    department,
    recommended_action: bestRule?.action ?? 'Inspect the reported civic issue and assign the appropriate field crew.',
    inspection_steps: bestRule?.steps ?? ['Verify exact site location', 'Document condition on arrival', 'Execute corrective action'],
    keywords: finalKeywords,
    safety_impact_score: safetyImpactScore,
    affected_population_score: affectedPopulationScore,
    explanation: `Heuristic fallback evaluated text keywords (${finalKeywords.slice(0, 4).join(', ')}) because Workers AI binding was unavailable.`,
  });

  return { output, severityScore, safetyImpactScore, affectedPopulationScore };
}
