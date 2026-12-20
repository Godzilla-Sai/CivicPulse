import type { MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import type { UserRole } from '@civicpulse/shared';
import type { AppEnv, AuthUser } from '../types.js';
import { sha256Hex } from '../utils/crypto.js';
import { fail } from '../utils/response.js';

export const SESSION_COOKIE_NAME = 'cp_session';
export const CSRF_COOKIE_NAME = 'cp_csrf';

export function extractSessionToken(c: { req: { header: (name: string) => string | undefined } }): string | null {
  const cookieToken = getCookie(c as Parameters<typeof getCookie>[0], SESSION_COOKIE_NAME);
  if (cookieToken && cookieToken.length >= 16) return cookieToken;

  const authHeader = c.req.header('Authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer.length >= 16) return bearer;
  }
  return null;
}

export const attachSession: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.set('user', null);
  c.set('sessionId', null);

  const token = extractSessionToken(c);
  if (!token) {
    return next();
  }

  try {
    const tokenHash = await sha256Hex(token);
    const nowIso = new Date().toISOString();
    const row = await c.env.DB.prepare(
      `SELECT
         s.id AS session_id,
         s.expires_at,
         u.id,
         u.full_name,
         u.email,
         u.role,
         u.department_id,
         d.name AS department_name,
         u.phone,
         u.is_active,
         u.is_demo,
         u.created_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN departments d ON d.id = u.department_id
       WHERE s.token_hash = ? AND s.expires_at > ?
       LIMIT 1`,
    )
      .bind(tokenHash, nowIso)
      .first<{
        session_id: string;
        id: string;
        full_name: string;
        email: string;
        role: UserRole;
        department_id: string | null;
        department_name: string | null;
        phone: string | null;
        is_active: number;
        is_demo: number;
        created_at: string;
      }>();

    if (row && row.is_active === 1) {
      const user: AuthUser = {
        id: row.id,
        fullName: row.full_name,
        email: row.email,
        role: row.role,
        departmentId: row.department_id,
        departmentName: row.department_name,
        phone: row.phone,
        isActive: true,
        isDemo: row.is_demo === 1,
        createdAt: row.created_at,
      };
      c.set('user', user);
      c.set('sessionId', row.session_id);
    }
  } catch {
    // Do not leak session errors; proceed unauthenticated
  }

  return next();
};

export const requireAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  const user = c.get('user');
  if (!user) {
    return fail(c, 'Authentication required', 401);
  }
  return next();
};

export function requireRoles(...allowed: UserRole[]): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const user = c.get('user');
    if (!user) {
      return fail(c, 'Authentication required', 401);
    }
    if (!allowed.includes(user.role)) {
      return fail(c, 'You do not have permission to perform this action', 403);
    }
    return next();
  };
}

/**
 * Double-submit CSRF check for cookie-authenticated mutating requests.
 * Exempts Bearer-token requests and unauthenticated auth entrypoints.
 */
export const csrfGuard: MiddlewareHandler<AppEnv> = async (c, next) => {
  const method = c.req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return next();
  }
  const path = new URL(c.req.url).pathname;
  if (
    path === '/api/auth/login' ||
    path === '/api/auth/register' ||
    path === '/api/auth/password-reset/request' ||
    path === '/api/auth/password-reset/confirm'
  ) {
    return next();
  }

  const authHeader = c.req.header('Authorization');
  if (authHeader?.startsWith('Bearer ')) {
    return next();
  }

  const sessionCookie = getCookie(c, SESSION_COOKIE_NAME);
  if (!sessionCookie) {
    return next();
  }

  const csrfCookie = getCookie(c, CSRF_COOKIE_NAME);
  const csrfHeader = c.req.header('X-CSRF-Token');
  if (!csrfCookie || !csrfHeader || csrfCookie !== csrfHeader) {
    return fail(c, 'Invalid or missing CSRF token', 403);
  }

  return next();
};
