import { describe, expect, it } from 'vitest';
import { createApp } from '../src/index.js';
import { analyzeComplaintWithAi } from '../src/services/ai/ai.service.js';
import { detectDuplicates } from '../src/services/duplicate/duplicate.service.js';
import { validateImageFile } from '../src/services/storage/r2.service.js';
import type { Env } from '../src/types.js';
import { createMemoryD1, createMemoryR2, getSetCookies } from './helpers/memory-d1.js';

describe('AI Analysis, Validation, Duplicates & R2 Upload Guards', () => {
  it('validates live Workers AI JSON output with Zod', async () => {
    const mockAi = {
      async run() {
        return {
          response: JSON.stringify({
            category: 'Water Leakage',
            severity: 'Critical',
            summary: 'Major water main burst flooding the road intersection.',
            department: 'Water Supply Department',
            recommended_action: 'Isolate valve and dispatch repair crew.',
            inspection_steps: ['Close nearest sluice valve', 'Inspect joint collar'],
            keywords: ['water', 'burst', 'main', 'flooding'],
            safety_impact_score: 90,
            affected_population_score: 95,
            explanation: 'Active potable main rupture impacts public safety and supply.',
          }),
        };
      },
    } as unknown as Ai;

    const result = await analyzeComplaintWithAi(
      { DB: createMemoryD1(true), AI: mockAi },
      {
        complaintId: 'CP-2026-TEST',
        title: 'Burst main pipe in Adyar',
        description: 'Clean water is gushing across the arterial road causing flooding.',
        locality: 'Adyar',
        hasImages: true,
      },
    );

    expect(result.source).toBe('WORKERS_AI');
    expect(result.predictedCategory).toBe('Water Leakage');
    expect(result.severityLevel).toBe('Critical');
    expect(result.visionAnalyzed).toBe(false);
  });

  it('sends multimodal image_url payload to @cf/meta/llama-3.2-11b-vision-instruct when image bytes are provided', async () => {
    let capturedModel = '';
    let capturedInput: Record<string, unknown> = {};
    const mockVisionAi = {
      async run(model: string, input: Record<string, unknown>) {
        capturedModel = model;
        capturedInput = input;
        return {
          response: JSON.stringify({
            category: 'Road Damage',
            severity: 'High',
            summary: 'Photo shows a deep pothole spanning half the lane.',
            department: 'Road Maintenance',
            recommended_action: 'Place warning cones and patch asphalt.',
            inspection_steps: ['Measure pothole depth'],
            keywords: ['pothole', 'asphalt', 'lane'],
            safety_impact_score: 85,
            affected_population_score: 80,
            explanation: 'Visual damage poses a high risk to two-wheelers.',
          }),
        };
      },
    } as unknown as Ai;

    const sampleBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    const result = await analyzeComplaintWithAi(
      { DB: createMemoryD1(true), AI: mockVisionAi, AI_VISION_MODEL: '@cf/meta/llama-3.2-11b-vision-instruct' },
      {
        complaintId: 'CP-2026-VIS',
        title: 'Deep pothole near bus stop',
        description: 'Large road crater visible in attached photo.',
        locality: 'Anna Nagar',
        hasImages: true,
        image: { bytes: sampleBytes, mimeType: 'image/jpeg' },
      },
    );

    expect(capturedModel).toBe('@cf/meta/llama-3.2-11b-vision-instruct');
    const messages = capturedInput.messages as Array<{ role: string; content: unknown }>;
    expect(Array.isArray(messages[1].content)).toBe(true);
    const parts = messages[1].content as Array<{ type: string; image_url?: { url: string } }>;
    expect(parts.some((p) => p.type === 'image_url' && p.image_url?.url.startsWith('data:image/jpeg;base64,'))).toBe(true);
    expect(result.visionAnalyzed).toBe(true);
    expect(result.source).toBe('WORKERS_AI');
  });

  it('surfaces clear license guidance if Workers AI requires Meta license agreement', async () => {
    const licenseAi = {
      async run() {
        throw new Error('Error 5016: You must agree to the Meta license agreement before using this model');
      },
    } as unknown as Ai;

    const result = await analyzeComplaintWithAi(
      { DB: createMemoryD1(true), AI: licenseAi, AI_VISION_MODEL: '@cf/meta/llama-3.2-11b-vision-instruct' },
      {
        complaintId: 'CP-2026-LIC',
        title: 'Broken streetlight on main road',
        description: 'Dark stretch with three streetlights out.',
        locality: 'Adyar',
      },
    );

    expect(result.source).toBe('HEURISTIC_FALLBACK');
    expect(result.errorMessage).toContain('Meta license agreement');
  });

  it('supports safe temporary dev image upload & RBAC-gated retrieval without R2', async () => {
    const app = createApp();
    const env: Env = {
      DB: createMemoryD1(true),
      // R2_BUCKET intentionally omitted to simulate user setup without billing
      ENVIRONMENT: 'test',
      ALLOW_DEV_TURNSTILE_BYPASS: 'true',
    };

    const loginAs = async (email: string, password: string) => {
      const r = await app.request(
        '/api/auth/login',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        },
        env,
      );
      const cookies = getSetCookies(r);
      return {
        Cookie: cookies.map((c) => c.split(';')[0]).join('; '),
        'X-CSRF-Token': cookies.find((c) => c.startsWith('cp_csrf='))?.split(';')[0].split('=')[1] ?? '',
      };
    };

    const citizenHdrs = await loginAs('citizen@civicpulse.local', 'Citizen@2026');
    const sanHdrs = await loginAs('sanitation@civicpulse.local', 'Authority@2026');

    const form = new FormData();
    form.append('imageType', 'EVIDENCE');
    form.append('files', new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 9, 8, 7])], 'road.jpg', { type: 'image/jpeg' }));

    const uploadRes = await app.request(
      '/api/complaints/CP-2026-0001/images',
      { method: 'POST', headers: citizenHdrs, body: form },
      env,
    );
    expect(uploadRes.status).toBe(201);
    const body = (await uploadRes.json()) as { data: { images: Array<{ url: string; storageMode: string }> } };
    expect(body.data.images[0].storageMode).toBe('DEV_TEMP_D1');

    // Owner citizen can read image privately
    const okRead = await app.request(body.data.images[0].url, { headers: citizenHdrs }, env);
    expect(okRead.status).toBe(200);
    expect(okRead.headers.get('x-storage-mode')).toBe('DEV_TEMP_D1');

    // Unauthenticated user is blocked
    const anonRead = await app.request(body.data.images[0].url, {}, env);
    expect(anonRead.status).toBe(401);

    // Unrelated department officer is blocked
    const wrongDeptRead = await app.request(body.data.images[0].url, { headers: sanHdrs }, env);
    expect(wrongDeptRead.status).toBe(403);
  });

  it('falls back safely when Workers AI returns malformed output', async () => {
    const brokenAi = {
      async run() {
        return { response: 'NOT VALID JSON AT ALL' };
      },
    } as unknown as Ai;

    const result = await analyzeComplaintWithAi(
      { DB: createMemoryD1(true), AI: brokenAi },
      {
        complaintId: 'CP-2026-FALLBACK',
        title: 'Deep pothole near school bus stop',
        description: 'Dangerous crater on road asphalt near school entrance.',
        locality: 'Velachery',
      },
    );

    expect(result.source).toBe('HEURISTIC_FALLBACK');
    expect(result.predictedCategory).toBe('Road Damage');
    expect(result.errorMessage).toBeTruthy();
  });

  it('detects duplicate complaints near Anna Nagar Roundtana bus stand', async () => {
    const env: Env = { DB: createMemoryD1(true), R2_BUCKET: createMemoryR2() };
    const dupRes = await detectDuplicates(env, {
      title: 'Huge pothole right at Anna Nagar Roundtana bus stand',
      description: 'Deep hole next to the bus stand causing scooter accidents.',
      category: 'Road Damage',
      locality: 'Anna Nagar',
      latitude: 13.085,
      longitude: 80.2103,
      persist: false,
    });

    expect(dupRes.candidates.length).toBeGreaterThan(0);
    expect(['CP-2026-0001', 'CP-2026-0002']).toContain(dupRes.candidates[0].duplicateOfId);
  });

  it('enforces image upload MIME type and size limits', () => {
    const badMime = new File(['hello'], 'evil.exe', { type: 'application/octet-stream' });
    expect(validateImageFile(badMime).valid).toBe(false);

    const validJpg = new File([new Uint8Array(1024)], 'pothole.jpg', { type: 'image/jpeg' });
    expect(validateImageFile(validJpg).valid).toBe(true);

    const tooBig = new File([new Uint8Array(6 * 1024 * 1024)], 'huge.png', { type: 'image/png' });
    expect(validateImageFile(tooBig).valid).toBe(false);
  });

  it('rejects missing CSRF token on authenticated mutating cookie requests', async () => {
    const app = createApp();
    const env: Env = { DB: createMemoryD1(true), R2_BUCKET: createMemoryR2(), ENVIRONMENT: 'test', ALLOW_DEV_TURNSTILE_BYPASS: 'true' };

    const loginRes = await app.request(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'citizen@civicpulse.local', password: 'Citizen@2026' }),
      },
      env,
    );
    const cookie = getSetCookies(loginRes).map((c) => c.split(';')[0]).join('; ');

    const noCsrf = await app.request(
      '/api/complaints',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({
          title: 'Test complaint title',
          description: 'Detailed test description longer than fifteen chars.',
          category: 'Road Damage',
          locality: 'Adyar',
        }),
      },
      env,
    );
    expect(noCsrf.status).toBe(403);
  });
});
