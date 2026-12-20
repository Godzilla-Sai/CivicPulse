import type { ApiErrorDetail, ApiSuccessResponse } from '@civicpulse/shared';

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

export class ApiError extends Error {
  status: number;
  errors: ApiErrorDetail[];

  constructor(message: string, status: number, errors: ApiErrorDetail[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
  }
}

function readCookie(name: string): string | null {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { json?: unknown } = {},
): Promise<T> {
  const { json, headers: rawHeaders, ...rest } = options;
  const headers = new Headers(rawHeaders);

  if (json !== undefined) {
    headers.set('Content-Type', 'application/json');
  }

  const method = (rest.method ?? 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    const csrfToken = readCookie('cp_csrf');
    if (csrfToken) {
      headers.set('X-CSRF-Token', csrfToken);
    }
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers,
    credentials: 'include',
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });

  const payload = (await response.json().catch(() => null)) as
    | ApiSuccessResponse<T>
    | { success: false; message?: string; errors?: ApiErrorDetail[] }
    | null;

  if (!response.ok || !payload || !payload.success) {
    throw new ApiError(
      payload?.message ?? `Request failed (${response.status})`,
      response.status,
      payload && 'errors' in payload ? (payload.errors ?? []) : [],
    );
  }

  return payload.data;
}

export async function apiUploadFiles<T>(
  path: string,
  files: File[],
  imageType: 'EVIDENCE' | 'RESOLUTION' = 'EVIDENCE',
): Promise<T> {
  const form = new FormData();
  form.append('imageType', imageType);
  for (const file of files) {
    form.append('files', file);
  }

  const headers = new Headers();
  const csrfToken = readCookie('cp_csrf');
  if (csrfToken) {
    headers.set('X-CSRF-Token', csrfToken);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers,
    credentials: 'include',
    body: form,
  });

  const payload = (await response.json().catch(() => null)) as
    | ApiSuccessResponse<T>
    | { success: false; message?: string; errors?: ApiErrorDetail[] }
    | null;

  if (!response.ok || !payload || !payload.success) {
    throw new ApiError(
      payload?.message ?? `Upload failed (${response.status})`,
      response.status,
      payload && 'errors' in payload ? (payload.errors ?? []) : [],
    );
  }

  return payload.data;
}
