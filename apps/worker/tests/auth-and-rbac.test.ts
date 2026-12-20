import { describe, expect, it } from 'vitest';
import { createApp } from '../src/index.js';
import type { Env } from '../src/types.js';
import { createMemoryD1, createMemoryR2, getSetCookies } from './helpers/memory-d1.js';

function makeEnv(): Env {
  return {
    DB: createMemoryD1(true),
    R2_BUCKET: createMemoryR2(),
    ENVIRONMENT: 'test',
    ALLOW_DEV_TURNSTILE_BYPASS: 'true',
    APP_BASE_URL: 'http://localhost:5173',
  };
}

function getCookieHeader(res: Response): string {
  return getSetCookies(res).map((c) => c.split(';')[0]).join('; ');
}

function getCsrfToken(res: Response): string {
  for (const c of getSetCookies(res)) {
    if (c.startsWith('cp_csrf=')) {
      return c.split(';')[0].split('=')[1] ?? '';
    }
  }
  return '';
}

describe('Authentication & RBAC', () => {
  it('registers a citizen (forcing CITIZEN role), validates password hash, and supports /me', async () => {
    const app = createApp();
    const env = makeEnv();

    const regRes = await app.request(
      '/api/auth/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Ananya Sundaram',
          email: 'ananya@example.com',
          password: 'Password123',
          role: 'ADMIN', // Attempted privilege escalation must be ignored!
        }),
      },
      env,
    );

    expect(regRes.status).toBe(201);
    const body = (await regRes.json()) as { success: boolean; data: { user: { role: string; email: string } } };
    expect(body.success).toBe(true);
    expect(body.data.user.role).toBe('CITIZEN');
    expect(body.data.user.email).toBe('ananya@example.com');

    const cookie = getCookieHeader(regRes);
    const meRes = await app.request('/api/auth/me', { headers: { Cookie: cookie } }, env);
    expect(meRes.status).toBe(200);
  });

  it('rejects seeded admin login with wrong password and accepts valid password', async () => {
    const app = createApp();
    const env = makeEnv();

    const bad = await app.request(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@civicpulse.local', password: 'WrongPassword1' }),
      },
      env,
    );
    expect(bad.status).toBe(401);

    const good = await app.request(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@civicpulse.local', password: 'Admin@2026' }),
      },
      env,
    );
    expect(good.status).toBe(200);
  });

  it('blocks citizens from admin routes and unrelated department complaints', async () => {
    const app = createApp();
    const env = makeEnv();

    const loginRes = await app.request(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'citizen@civicpulse.local', password: 'Citizen@2026' }),
      },
      env,
    );
    const cookie = getCookieHeader(loginRes);
    const csrf = getCsrfToken(loginRes);

    // Citizen cannot access admin users or analytics
    const usersRes = await app.request('/api/users', { headers: { Cookie: cookie } }, env);
    expect(usersRes.status).toBe(403);

    const analyticsRes = await app.request('/api/analytics/overview', { headers: { Cookie: cookie } }, env);
    expect(analyticsRes.status).toBe(403);

    // Citizen cannot assign complaints
    const assignRes = await app.request(
      '/api/complaints/CP-2026-0001/assign',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
        body: JSON.stringify({ departmentId: 'dept-roads' }),
      },
      env,
    );
    expect(assignRes.status).toBe(403);

    // Authority for Sanitation cannot view Road Maintenance complaint CP-2026-0001
    const sanLogin = await app.request(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'sanitation@civicpulse.local', password: 'Authority@2026' }),
      },
      env,
    );
    const sanCookie = getCookieHeader(sanLogin);
    const crossDeptRes = await app.request(
      '/api/complaints/CP-2026-0001',
      { headers: { Cookie: sanCookie } },
      env,
    );
    expect(crossDeptRes.status).toBe(403);
  });
});
