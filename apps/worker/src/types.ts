import type { UserRole } from '@civicpulse/shared';

export interface QueueMessagePayload {
  type: 'ANALYZE_COMPLAINT' | 'CREATE_NOTIFICATION';
  complaintId?: string;
  idempotencyKey: string;
  notification?: {
    userId: string;
    complaintId: string | null;
    type: string;
    title: string;
    message: string;
  };
}

export interface Env {
  DB: D1Database;
  R2_BUCKET?: R2Bucket;
  AI?: Ai;
  QUEUE?: Queue<QueueMessagePayload>;
  VECTORIZE?: VectorizeIndex;
  ASSETS?: Fetcher;

  // Vars & Secrets
  ENVIRONMENT?: string;
  APP_BASE_URL?: string;
  SESSION_SECRET?: string;
  TURNSTILE_SECRET_KEY?: string;
  ALLOW_DEV_TURNSTILE_BYPASS?: string;
  AI_TEXT_MODEL?: string;
  AI_VISION_MODEL?: string;
  AI_FALLBACK_MODEL?: string;
  AI_EMBEDDING_MODEL?: string;
}

export interface AuthUser {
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

export interface AppVariables {
  user: AuthUser | null;
  sessionId: string | null;
  requestId: string;
}

export interface AppEnv {
  Bindings: Env;
  Variables: AppVariables;
}
