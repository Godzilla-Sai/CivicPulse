import type {
  AssignmentStatus,
  ComplaintCategory,
  ComplaintStatus,
  DuplicateReviewStatus,
  SeverityLevel,
  UserRole,
} from './constants.js';

export interface ApiSuccessResponse<T> {
  success: true;
  message: string;
  data: T;
}

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  errors: ApiErrorDetail[];
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResult<T> {
  items: T[];
  pagination: PaginationMeta;
}

export interface UserSummary {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  departmentId: string | null;
  departmentName: string | null;
  phone: string | null;
  isActive: boolean;
  isDemo: boolean;
  createdAt: string;
}

export interface Department {
  id: string;
  name: string;
  code: string;
  description: string;
  contactEmail: string | null;
  isActive: boolean;
  openCount?: number;
  resolvedCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ComplaintImage {
  id: string;
  complaintId: string;
  imageType: 'EVIDENCE' | 'RESOLUTION';
  r2Key: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: string;
  createdAt: string;
}

export interface PriorityBreakdown {
  severityScore: number;
  safetyImpactScore: number;
  affectedPopulationScore: number;
  evidenceConfidenceScore: number;
  weightedPriorityScore: number;
  severityLevel: SeverityLevel;
  explanation: string;
}

export interface AiAnalysis {
  id: string;
  complaintId: string;
  source: 'WORKERS_AI' | 'HEURISTIC_FALLBACK';
  modelName: string;
  visionAnalyzed: boolean;
  predictedCategory: ComplaintCategory;
  severityLevel: SeverityLevel;
  severityScore: number;
  safetyImpactScore: number;
  affectedPopulationScore: number;
  evidenceConfidenceScore: number;
  priorityScore: number;
  summary: string;
  recommendedDepartment: string;
  recommendedAction: string;
  inspectionSteps: string[];
  keywords: string[];
  explanation: string;
  confidence: number;
  status: 'COMPLETED' | 'FAILED';
  errorMessage: string | null;
  createdAt: string;
}

export interface DuplicateMatch {
  id: string;
  complaintId: string;
  duplicateOfId: string;
  duplicateTitle?: string;
  duplicateCategory?: string;
  duplicateLocality?: string;
  duplicateStatus?: ComplaintStatus;
  layer1Score: number;
  semanticScore: number | null;
  combinedScore: number;
  distanceMeters: number | null;
  reason: string;
  reviewStatus: DuplicateReviewStatus;
  reviewedBy: string | null;
  reviewNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StatusHistoryEntry {
  id: string;
  complaintId: string;
  fromStatus: ComplaintStatus | null;
  toStatus: ComplaintStatus;
  actorId: string | null;
  actorName: string | null;
  actorRole: string | null;
  note: string | null;
  isInternal: boolean;
  createdAt: string;
}

export interface ComplaintAssignment {
  id: string;
  complaintId: string;
  departmentId: string;
  departmentName: string;
  assignedToUserId: string | null;
  assignedToName: string | null;
  assignedByUserId: string | null;
  assignedByName: string | null;
  status: AssignmentStatus;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FeedbackEntry {
  id: string;
  complaintId: string;
  citizenId: string;
  rating: number;
  comment: string | null;
  createdAt: string;
}

export interface ComplaintSummary {
  id: string;
  citizenId: string;
  citizenName: string | null;
  title: string;
  description: string;
  category: ComplaintCategory;
  status: ComplaintStatus;
  severityLevel: SeverityLevel;
  priorityScore: number;
  priorityOverride: number | null;
  locality: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  departmentId: string | null;
  departmentName: string | null;
  assignedToUserId: string | null;
  assignedToName: string | null;
  imageCount: number;
  duplicateCount: number;
  aiStatus: 'PENDING' | 'COMPLETED' | 'FAILED';
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
}

export interface ComplaintDetail extends ComplaintSummary {
  additionalInfo: string | null;
  resolutionNotes: string | null;
  priorityOverrideReason: string | null;
  citizenEmail?: string | null;
  images: ComplaintImage[];
  aiAnalysis: AiAnalysis | null;
  duplicates: DuplicateMatch[];
  history: StatusHistoryEntry[];
  assignments: ComplaintAssignment[];
  feedback: FeedbackEntry | null;
}

export interface NotificationItem {
  id: string;
  userId: string;
  complaintId: string | null;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface AuditLogItem {
  id: string;
  actorId: string | null;
  actorName: string | null;
  actorRole: string | null;
  action: string;
  entityType: string;
  entityId: string;
  details: string | null;
  createdAt: string;
}

export interface AnalyticsOverview {
  totalComplaints: number;
  openComplaints: number;
  highPriorityComplaints: number;
  inProgressComplaints: number;
  resolvedComplaints: number;
  rejectedComplaints: number;
  avgResolutionHours: number;
  departmentCount: number;
  citizenCount: number;
  pendingDuplicates: number;
  aiCompletedCount: number;
  aiFallbackCount: number;
  aiFailedCount: number;
}

export interface CategoryStat {
  category: string;
  count: number;
  resolved: number;
  open: number;
}

export interface PriorityStat {
  severity: SeverityLevel;
  count: number;
}

export interface DepartmentStat {
  departmentId: string;
  departmentName: string;
  total: number;
  open: number;
  inProgress: number;
  resolved: number;
  avgResolutionHours: number;
}

export interface TrendPoint {
  date: string;
  submitted: number;
  resolved: number;
}

export interface LocalityHotspot {
  locality: string;
  count: number;
  open: number;
  avgPriority: number;
}

export interface MapComplaintPoint {
  id: string;
  title: string;
  category: ComplaintCategory;
  severityLevel: SeverityLevel;
  priorityScore: number;
  status: ComplaintStatus;
  locality: string;
  latitude: number;
  longitude: number;
  departmentName: string | null;
  createdAt: string;
}

export interface PublicStats {
  totalComplaints: number;
  resolvedComplaints: number;
  activeDepartments: number;
  avgResolutionHours: number;
  isDemoSeeded: boolean;
}
