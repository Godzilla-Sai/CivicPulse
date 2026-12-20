import { Hono } from 'hono';
import { setCookie, deleteCookie } from 'hono/cookie';
import {
  loginSchema,
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  registerSchema,
} from '@civicpulse/shared';
import type { AppEnv } from '../types.js';
import { fail, ok } from '../utils/response.js';
import { generateSecureToken, hashPassword, sha256Hex, verifyPassword } from '../utils/crypto.js';
import { createId } from '../utils/id.js';
import {
  createSession,
  createUser,
  deleteSessionById,
  deleteUserSessions,
  findUserByEmail,
  findUserById,
} from '../repositories/user.repo.js';
import { writeAuditLog } from '../repositories/audit.repo.js';
import { CSRF_COOKIE_NAME, SESSION_COOKIE_NAME, requireAuth } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rate-limit.js';

export const authRoutes = new Hono<AppEnv>();

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

function setSessionCookies(
  c: Parameters<typeof setCookie>[0],
  sessionToken: string,
  csrfToken: string,
  isSecure: boolean,
) {
  setCookie(c, SESSION_COOKIE_NAME, sessionToken, {
    httpOnly: true,
    secure: isSecure,
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  // Readable by frontend JS for double-submit CSRF header
  setCookie(c, CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    secure: isSecure,
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

authRoutes.post(
  '/register',
  rateLimit({ keyPrefix: 'auth-register', limit: 15, windowSeconds: 60 }),
  async (c) => {
    const body = registerSchema.parse(await c.req.json());
    const existing = await findUserByEmail(c.env.DB, body.email);
    if (existing) {
      return fail(c, 'An account with this email already exists', 409);
    }

    const userId = createId('usr');
    const passwordHash = await hashPassword(body.password);

    // Role is always forced server-side to CITIZEN on public registration
    await createUser(c.env.DB, {
      id: userId,
      fullName: body.fullName,
      email: body.email,
      passwordHash,
      role: 'CITIZEN',
      phone: body.phone ?? null,
    });

    const rawToken = generateSecureToken(32);
    const csrfToken = generateSecureToken(16);
    const tokenHash = await sha256Hex(rawToken);
    const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000).toISOString();

    await createSession(c.env.DB, {
      id: createId('ses'),
      userId,
      tokenHash,
      expiresAt,
    });

    const isSecure = c.req.url.startsWith('https://');
    setSessionCookies(c, rawToken, csrfToken, isSecure);

    await writeAuditLog(c.env.DB, {
      actorId: userId,
      action: 'USER_REGISTERED',
      entityType: 'USER',
      entityId: userId,
      details: `Citizen registration: ${body.email}`,
    });

    const user = await findUserById(c.env.DB, userId);
    return ok(c, { user, csrfToken }, 'Account created successfully', 201);
  },
);

authRoutes.post(
  '/login',
  rateLimit({ keyPrefix: 'auth-login', limit: 20, windowSeconds: 60 }),
  async (c) => {
    const body = loginSchema.parse(await c.req.json());
    const userRow = await findUserByEmail(c.env.DB, body.email);
    if (!userRow) {
      return fail(c, 'Invalid email or password', 401);
    }
    if (userRow.is_active !== 1) {
      return fail(c, 'This account has been deactivated. Contact an administrator.', 403);
    }

    const valid = await verifyPassword(body.password, userRow.password_hash);
    if (!valid) {
      return fail(c, 'Invalid email or password', 401);
    }

    const rawToken = generateSecureToken(32);
    const csrfToken = generateSecureToken(16);
    const tokenHash = await sha256Hex(rawToken);
    const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000).toISOString();

    await createSession(c.env.DB, {
      id: createId('ses'),
      userId: userRow.id,
      tokenHash,
      expiresAt,
    });

    const isSecure = c.req.url.startsWith('https://');
    setSessionCookies(c, rawToken, csrfToken, isSecure);

    const user = await findUserById(c.env.DB, userRow.id);
    return ok(c, { user, csrfToken }, 'Signed in successfully');
  },
);

authRoutes.post('/logout', async (c) => {
  const sessionId = c.get('sessionId');
  if (sessionId) {
    await deleteSessionById(c.env.DB, sessionId);
  }
  deleteCookie(c, SESSION_COOKIE_NAME, { path: '/' });
  deleteCookie(c, CSRF_COOKIE_NAME, { path: '/' });
  return ok(c, { loggedOut: true }, 'Signed out successfully');
});

authRoutes.get('/me', requireAuth, async (c) => {
  return ok(c, { user: c.get('user') }, 'Authenticated session active');
});

authRoutes.post(
  '/password-reset/request',
  rateLimit({ keyPrefix: 'auth-reset', limit: 8, windowSeconds: 60 }),
  async (c) => {
    const body = passwordResetRequestSchema.parse(await c.req.json());
    const user = await findUserByEmail(c.env.DB, body.email);

    let devResetToken: string | undefined;
    if (user && user.is_active === 1) {
      const token = generateSecureToken(24);
      const tokenHash = await sha256Hex(token);
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      await c.env.DB.prepare(
        `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
        .bind(createId('rst'), user.id, tokenHash, expiresAt, new Date().toISOString())
        .run();

      // Only expose reset token in non-production development mode (no email provider configured)
      if (c.env.ENVIRONMENT !== 'production') {
        devResetToken = token;
      }
    }

    return ok(
      c,
      {
        requested: true,
        ...(devResetToken
          ? {
              devResetToken,
              note: 'Email delivery is not configured in local development. Use this token on the Reset Password screen.',
            }
          : {}),
      },
      'If an account exists for that email, reset instructions have been prepared.',
    );
  },
);

authRoutes.post(
  '/password-reset/confirm',
  rateLimit({ keyPrefix: 'auth-reset-confirm', limit: 10, windowSeconds: 60 }),
  async (c) => {
    const body = passwordResetConfirmSchema.parse(await c.req.json());
    const tokenHash = await sha256Hex(body.token);
    const nowIso = new Date().toISOString();

    const row = await c.env.DB.prepare(
      `SELECT id, user_id FROM password_reset_tokens
       WHERE token_hash = ? AND used_at IS NULL AND expires_at > ? LIMIT 1`,
    )
      .bind(tokenHash, nowIso)
      .first<{ id: string; user_id: string }>();

    if (!row) {
      return fail(c, 'Invalid or expired password reset token', 400);
    }

    const newHash = await hashPassword(body.newPassword);
    await c.env.DB.prepare(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`)
      .bind(newHash, nowIso, row.user_id)
      .run();
    await c.env.DB.prepare(`UPDATE password_reset_tokens SET used_at = ? WHERE id = ?`)
      .bind(nowIso, row.id)
      .run();
    await deleteUserSessions(c.env.DB, row.user_id);

    await writeAuditLog(c.env.DB, {
      actorId: row.user_id,
      action: 'PASSWORD_RESET',
      entityType: 'USER',
      entityId: row.user_id,
      details: 'Password reset completed via reset token; existing sessions revoked.',
    });

    return ok(c, { reset: true }, 'Password updated successfully. Please sign in.');
  },
);
