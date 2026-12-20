import { describe, expect, it } from 'vitest';
import { createApp } from '../src/index.js';
import type { Env } from '../src/types.js';
import { createMemoryD1, createMemoryR2, getSetCookies } from './helpers/memory-d1.js';

function sessionCreds(res: Response) {
  const cookies = getSetCookies(res);
  const cookieHeader = cookies.map((c) => c.split(';')[0]).join('; ');
  const csrf =
    cookies.find((c) => c.startsWith('cp_csrf='))?.split(';')[0].split('=')[1] ?? '';
  return { Cookie: cookieHeader, 'X-CSRF-Token': csrf };
}

describe('End-to-End Complaint Lifecycle Integration', () => {
  it('completes full flow: submit -> R2 photo -> AI triage -> assign -> acknowledge -> in progress -> resolve -> feedback -> analytics', async () => {
    const app = createApp();
    const env: Env = {
      DB: createMemoryD1(true),
      R2_BUCKET: createMemoryR2(),
      ENVIRONMENT: 'test',
      ALLOW_DEV_TURNSTILE_BYPASS: 'true',
      APP_BASE_URL: 'http://localhost:5173',
    };

    const login = async (email: string, password: string) => {
      const r = await app.request(
        '/api/auth/login',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        },
        env,
      );
      expect(r.status).toBe(200);
      return sessionCreds(r);
    };

    const citizenHdrs = await login('citizen@civicpulse.local', 'Citizen@2026');
    const adminHdrs = await login('admin@civicpulse.local', 'Admin@2026');
    const waterHdrs = await login('water@civicpulse.local', 'Authority@2026');

    // Initial public stats baseline
    const statsBeforeRes = await app.request('/api/analytics/public', {}, env);
    const statsBefore = (await statsBeforeRes.json()) as { data: { totalComplaints: number; resolvedComplaints: number } };

    // 1. Citizen submits complaint
    const createRes = await app.request(
      '/api/complaints',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...citizenHdrs },
        body: JSON.stringify({
          title: 'Major water pipe burst flooding Guindy main lane',
          description: 'Drinking water is gushing rapidly from a broken underground pipe near Guindy signal causing severe flooding.',
          category: 'Water Leakage',
          locality: 'Guindy',
          latitude: 13.0069,
          longitude: 80.2211,
        }),
      },
      env,
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      data: { id: string; status: string; complaint: { aiAnalysis: { priorityScore: number; predictedCategory: string } } };
    };
    const complaintId = created.data.id;
    expect(created.data.status).toBe('AI_ANALYZED');
    expect(created.data.complaint.aiAnalysis.predictedCategory).toBe('Water Leakage');
    expect(created.data.complaint.aiAnalysis.priorityScore).toBeGreaterThanOrEqual(70);

    // 2. Upload photo evidence to R2
    const form = new FormData();
    form.append('imageType', 'EVIDENCE');
    form.append('files', new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])], 'leak.jpg', { type: 'image/jpeg' }));
    const uploadRes = await app.request(
      `/api/complaints/${complaintId}/images`,
      { method: 'POST', headers: citizenHdrs, body: form },
      env,
    );
    expect(uploadRes.status).toBe(201);
    const uploaded = (await uploadRes.json()) as { data: { images: Array<{ url: string }> } };

    // Authorized citizen can retrieve image from private R2 endpoint
    const mediaRes = await app.request(uploaded.data.images[0].url, { headers: citizenHdrs }, env);
    expect(mediaRes.status).toBe(200);
    expect(mediaRes.headers.get('content-type')).toBe('image/jpeg');

    // 3. Admin assigns complaint to Water Supply Department
    const assignRes = await app.request(
      `/api/complaints/${complaintId}/assign`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...adminHdrs },
        body: JSON.stringify({ departmentId: 'dept-water', note: 'Urgent valve team dispatch' }),
      },
      env,
    );
    expect(assignRes.status).toBe(200);

    // 4. Authority accepts assignment -> ACKNOWLEDGED
    const acceptRes = await app.request(
      `/api/complaints/${complaintId}/assignment/respond`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...waterHdrs },
        body: JSON.stringify({ decision: 'ACCEPTED', note: 'Crew en route' }),
      },
      env,
    );
    expect(acceptRes.status).toBe(200);

    // 5. Authority rejects invalid transition (cannot jump back to SUBMITTED)
    const invalidRes = await app.request(
      `/api/complaints/${complaintId}/status`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...waterHdrs },
        body: JSON.stringify({ status: 'SUBMITTED' }),
      },
      env,
    );
    expect(invalidRes.status).toBe(400);

    // 6. Authority marks IN_PROGRESS -> RESOLVED
    const progRes = await app.request(
      `/api/complaints/${complaintId}/status`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...waterHdrs },
        body: JSON.stringify({ status: 'IN_PROGRESS', note: 'Isolated main valve and replacing collar' }),
      },
      env,
    );
    expect(progRes.status).toBe(200);

    const resolveRes = await app.request(
      `/api/complaints/${complaintId}/status`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...waterHdrs },
        body: JSON.stringify({ status: 'RESOLVED', resolutionNotes: 'Replaced burst collar and pressure tested.' }),
      },
      env,
    );
    expect(resolveRes.status).toBe(200);

    // 7. Citizen submits feedback after resolution
    const fbRes = await app.request(
      `/api/complaints/${complaintId}/feedback`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...citizenHdrs },
        body: JSON.stringify({ rating: 5, comment: 'Quick emergency response!' }),
      },
      env,
    );
    expect(fbRes.status).toBe(201);

    // 8. Citizen verifies full status history & feedback
    const detailRes = await app.request(`/api/complaints/${complaintId}`, { headers: citizenHdrs }, env);
    const detail = (await detailRes.json()) as {
      data: { status: string; feedback: { rating: number }; history: Array<{ toStatus: string }> };
    };
    expect(detail.data.status).toBe('RESOLVED');
    expect(detail.data.feedback.rating).toBe(5);
    expect(detail.data.history.length).toBeGreaterThanOrEqual(5);

    // 9. Analytics reflect the newly created and resolved complaint
    const statsAfterRes = await app.request('/api/analytics/public', {}, env);
    const statsAfter = (await statsAfterRes.json()) as { data: { totalComplaints: number; resolvedComplaints: number } };
    expect(statsAfter.data.totalComplaints).toBe(statsBefore.data.totalComplaints + 1);
    expect(statsAfter.data.resolvedComplaints).toBe(statsBefore.data.resolvedComplaints + 1);
  });
});
