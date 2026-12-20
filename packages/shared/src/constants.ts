export const USER_ROLES = ['CITIZEN', 'AUTHORITY', 'ADMIN'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const COMPLAINT_CATEGORIES = [
  'Road Damage',
  'Garbage Accumulation',
  'Water Leakage',
  'Streetlight Failure',
  'Drainage Issue',
  'Public Sanitation',
  'Infrastructure Damage',
  'Fallen Trees',
  'Other',
] as const;
export type ComplaintCategory = (typeof COMPLAINT_CATEGORIES)[number];

export const SEVERITY_LEVELS = ['Critical', 'High', 'Medium', 'Low'] as const;
export type SeverityLevel = (typeof SEVERITY_LEVELS)[number];

export const COMPLAINT_STATUSES = [
  'SUBMITTED',
  'AI_ANALYZED',
  'ASSIGNED',
  'ACKNOWLEDGED',
  'IN_PROGRESS',
  'NEEDS_INFO',
  'RESOLVED',
  'REJECTED',
] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

export const DUPLICATE_REVIEW_STATUSES = ['PENDING', 'CONFIRMED', 'REJECTED', 'LINKED'] as const;
export type DuplicateReviewStatus = (typeof DUPLICATE_REVIEW_STATUSES)[number];

export const ASSIGNMENT_STATUSES = ['PENDING', 'ACCEPTED', 'REJECTED', 'REASSIGNED'] as const;
export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_IMAGES_PER_COMPLAINT = 4;

export const DEFAULT_CATEGORY_DEPARTMENT_MAP: Record<ComplaintCategory, string> = {
  'Road Damage': 'Road Maintenance',
  'Garbage Accumulation': 'Sanitation Department',
  'Water Leakage': 'Water Supply Department',
  'Streetlight Failure': 'Electrical Maintenance',
  'Drainage Issue': 'Drainage and Sewage',
  'Public Sanitation': 'Sanitation Department',
  'Infrastructure Damage': 'Road Maintenance',
  'Fallen Trees': 'Road Maintenance',
  'Other': 'Road Maintenance',
};

export const VALID_STATUS_TRANSITIONS: Record<ComplaintStatus, readonly ComplaintStatus[]> = {
  SUBMITTED: ['AI_ANALYZED', 'ASSIGNED', 'NEEDS_INFO', 'REJECTED'],
  AI_ANALYZED: ['ASSIGNED', 'NEEDS_INFO', 'REJECTED'],
  ASSIGNED: ['ACKNOWLEDGED', 'IN_PROGRESS', 'NEEDS_INFO', 'REJECTED', 'ASSIGNED'],
  ACKNOWLEDGED: ['IN_PROGRESS', 'NEEDS_INFO', 'RESOLVED', 'REJECTED'],
  IN_PROGRESS: ['RESOLVED', 'NEEDS_INFO', 'REJECTED'],
  NEEDS_INFO: ['ASSIGNED', 'ACKNOWLEDGED', 'IN_PROGRESS', 'REJECTED'],
  RESOLVED: [],
  REJECTED: ['ASSIGNED'],
};

export const STATUS_LABELS: Record<ComplaintStatus, string> = {
  SUBMITTED: 'Submitted',
  AI_ANALYZED: 'AI Analyzed',
  ASSIGNED: 'Assigned',
  ACKNOWLEDGED: 'Acknowledged',
  IN_PROGRESS: 'In Progress',
  NEEDS_INFO: 'Needs Info',
  RESOLVED: 'Resolved',
  REJECTED: 'Rejected',
};

export const PROGRESS_STEPS: readonly ComplaintStatus[] = [
  'SUBMITTED',
  'AI_ANALYZED',
  'ASSIGNED',
  'ACKNOWLEDGED',
  'IN_PROGRESS',
  'RESOLVED',
];

export const CHENNAI_CENTER = {
  latitude: 13.0475,
  longitude: 80.2335,
} as const;

export const CHENNAI_LOCALITIES = [
  { name: 'Anna Nagar', latitude: 13.085, longitude: 80.2101 },
  { name: 'Velachery', latitude: 12.9815, longitude: 80.218 },
  { name: 'Tambaram', latitude: 12.9249, longitude: 80.1 },
  { name: 'Adyar', latitude: 13.0012, longitude: 80.2565 },
  { name: 'T. Nagar', latitude: 13.0418, longitude: 80.2341 },
  { name: 'Guindy', latitude: 13.0067, longitude: 80.2206 },
  { name: 'Perungudi', latitude: 12.9654, longitude: 80.2461 },
] as const;

export const PRIORITY_WEIGHTS = {
  severity: 0.4,
  safetyImpact: 0.3,
  affectedPopulation: 0.2,
  evidenceConfidence: 0.1,
} as const;

export const DEFAULT_DUPLICATE_THRESHOLDS = {
  maxDistanceMeters: 500,
  maxAgeDays: 30,
  layer1MinScore: 0.45,
  semanticMinScore: 0.72,
} as const;
