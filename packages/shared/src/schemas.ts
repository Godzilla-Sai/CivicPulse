import { z } from 'zod';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUSES,
  DUPLICATE_REVIEW_STATUSES,
  SEVERITY_LEVELS,
  USER_ROLES,
} from './constants.js';

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  email: z.string().trim().email('Enter a valid email address').max(180).transform((v) => v.toLowerCase()),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/[A-Za-z]/, 'Password must contain at least one letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  phone: z.string().trim().max(24).optional().nullable(),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(180).transform((v) => v.toLowerCase()),
  password: z.string().min(1, 'Password is required').max(128),
});

export const passwordResetRequestSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').transform((v) => v.toLowerCase()),
});

export const passwordResetConfirmSchema = z.object({
  token: z.string().min(10, 'Reset token is required'),
  newPassword: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/[A-Za-z]/, 'Password must contain at least one letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
});

export const createComplaintSchema = z.object({
  title: z.string().trim().min(5, 'Title must be at least 5 characters').max(160),
  description: z.string().trim().min(15, 'Please provide at least 15 characters describing the issue').max(3000),
  category: z.enum(COMPLAINT_CATEGORIES),
  locality: z.string().trim().min(2, 'Affected locality/area is required').max(120),
  address: z.string().trim().max(300).optional().nullable(),
  additionalInfo: z.string().trim().max(1000).optional().nullable(),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
  turnstileToken: z.string().optional().nullable(),
});

export const updateComplaintSchema = z.object({
  title: z.string().trim().min(5).max(160).optional(),
  description: z.string().trim().min(15).max(3000).optional(),
  category: z.enum(COMPLAINT_CATEGORIES).optional(),
  locality: z.string().trim().min(2).max(120).optional(),
  address: z.string().trim().max(300).optional().nullable(),
  additionalInfo: z.string().trim().max(1000).optional().nullable(),
  priorityOverride: z.number().min(0).max(100).optional().nullable(),
  priorityOverrideReason: z.string().trim().max(500).optional().nullable(),
});

export const assignComplaintSchema = z.object({
  departmentId: z.string().trim().min(1, 'Department is required'),
  assignedToUserId: z.string().trim().optional().nullable(),
  note: z.string().trim().max(500).optional().nullable(),
});

export const assignmentDecisionSchema = z.object({
  decision: z.enum(['ACCEPTED', 'REJECTED']),
  note: z.string().trim().max(500).optional().nullable(),
});

export const updateStatusSchema = z.object({
  status: z.enum(COMPLAINT_STATUSES),
  note: z.string().trim().max(1000).optional().nullable(),
  resolutionNotes: z.string().trim().max(2000).optional().nullable(),
  isInternal: z.boolean().optional().default(false),
});

export const addNoteSchema = z.object({
  note: z.string().trim().min(2, 'Note cannot be empty').max(1000),
  isInternal: z.boolean().default(true),
});

export const feedbackSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional().nullable(),
});

export const aiAnalyzeRequestSchema = z.object({
  complaintId: z.string().trim().optional(),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(5).max(3000),
  locality: z.string().trim().max(120).optional(),
  hasImages: z.boolean().optional().default(false),
});

export const aiStructuredOutputSchema = z.object({
  category: z.enum(COMPLAINT_CATEGORIES),
  severity: z.enum(SEVERITY_LEVELS),
  summary: z.string().trim().min(5).max(400),
  department: z.string().trim().min(2).max(120),
  recommended_action: z.string().trim().min(5).max(500),
  inspection_steps: z.array(z.string().trim().min(3).max(200)).min(1).max(5).optional(),
  keywords: z.array(z.string().trim().min(1).max(40)).min(1).max(10),
  safety_impact_score: z.number().min(0).max(100).optional(),
  affected_population_score: z.number().min(0).max(100).optional(),
  explanation: z.string().trim().min(5).max(400).optional(),
});
export type AiStructuredOutput = z.infer<typeof aiStructuredOutputSchema>;

export const duplicateCheckRequestSchema = z.object({
  complaintId: z.string().trim().optional(),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(5).max(3000),
  category: z.enum(COMPLAINT_CATEGORIES),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
  locality: z.string().trim().max(120).optional(),
});

export const reviewDuplicateSchema = z.object({
  reviewStatus: z.enum(DUPLICATE_REVIEW_STATUSES),
  reviewNote: z.string().trim().max(500).optional().nullable(),
});

export const createDepartmentSchema = z.object({
  name: z.string().trim().min(2).max(100),
  code: z.string().trim().min(2).max(20).transform((v) => v.toUpperCase().replace(/[^A-Z0-9_]/g, '_')),
  description: z.string().trim().min(5).max(400),
  contactEmail: z.string().trim().email().optional().nullable(),
});

export const updateDepartmentSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().min(5).max(400).optional(),
  contactEmail: z.string().trim().email().optional().nullable(),
  isActive: z.boolean().optional(),
});

export const updateUserRoleSchema = z.object({
  role: z.enum(USER_ROLES),
  departmentId: z.string().trim().optional().nullable(),
  isActive: z.boolean().optional(),
});

export const updateSettingSchema = z.object({
  key: z.string().trim().min(2).max(100),
  value: z.string().max(4000),
});
