import type { Env } from '../types.js';

interface TurnstileVerifyResponse {
  success: boolean;
  'error-codes'?: string[];
}

export async function verifyTurnstileToken(
  env: Env,
  token: string | null | undefined,
  remoteIp: string | null,
): Promise<{ valid: boolean; mode: 'LIVE' | 'DEV_BYPASS' | 'FAILED'; reason?: string }> {
  const secret = env.TURNSTILE_SECRET_KEY?.trim();
  const allowBypass = env.ALLOW_DEV_TURNSTILE_BYPASS === 'true' && env.ENVIRONMENT !== 'production';

  if (!secret) {
    if (allowBypass) {
      return { valid: true, mode: 'DEV_BYPASS', reason: 'Turnstile secret not configured (development bypass active)' };
    }
    // Fail-open is never allowed in production unless explicitly disabled via dev flag
    return { valid: false, mode: 'FAILED', reason: 'Turnstile verification is not configured on this server.' };
  }

  if (!token || token.trim().length === 0) {
    return { valid: false, mode: 'FAILED', reason: 'Security verification (Turnstile) token is required.' };
  }

  const form = new URLSearchParams();
  form.set('secret', secret);
  form.set('response', token);
  if (remoteIp) form.set('remoteip', remoteIp);

  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
    if (!res.ok) {
      return { valid: false, mode: 'FAILED', reason: 'Turnstile verification service unavailable.' };
    }
    const data = (await res.json()) as TurnstileVerifyResponse;
    if (!data.success) {
      return {
        valid: false,
        mode: 'FAILED',
        reason: 'Turnstile verification failed. Please complete the challenge again.',
      };
    }
    return { valid: true, mode: 'LIVE' };
  } catch {
    return { valid: false, mode: 'FAILED', reason: 'Unable to reach Turnstile verification service.' };
  }
}
