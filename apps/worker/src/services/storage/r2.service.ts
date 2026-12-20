import { ALLOWED_IMAGE_MIME_TYPES, MAX_IMAGE_SIZE_BYTES } from '@civicpulse/shared';
import type { Env } from '../../types.js';

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export type ImageStorageMode = 'R2' | 'DEV_TEMP_D1';

export function getImageStorageMode(env: Env): ImageStorageMode {
  return env.R2_BUCKET ? 'R2' : 'DEV_TEMP_D1';
}

export function validateImageFile(
  file: File,
): { valid: true; ext: string } | { valid: false; error: string } {
  if (!(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) {
    return {
      valid: false,
      error: `Unsupported image type "${file.type}". Allowed types: JPEG, PNG, WebP.`,
    };
  }
  if (file.size === 0) {
    return { valid: false, error: 'Image file is empty.' };
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return {
      valid: false,
      error: `Image exceeds maximum size of ${Math.round(MAX_IMAGE_SIZE_BYTES / (1024 * 1024))} MB.`,
    };
  }
  return { valid: true, ext: MIME_TO_EXT[file.type] ?? 'bin' };
}

export function buildR2ObjectKey(
  complaintId: string,
  imageType: 'EVIDENCE' | 'RESOLUTION',
  ext: string,
): string {
  const randomId = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  return `complaints/${complaintId}/${imageType.toLowerCase()}/${randomId}.${ext}`;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function uploadImageToR2(
  env: Env,
  key: string,
  file: File,
): Promise<{ stored: boolean; key: string; reason?: string }> {
  if (!env.R2_BUCKET) {
    return {
      stored: false,
      key,
      reason: 'R2_BUCKET binding is not configured in this environment.',
    };
  }
  const buffer = await file.arrayBuffer();
  await env.R2_BUCKET.put(key, buffer, {
    httpMetadata: {
      contentType: file.type,
      cacheControl: 'private, max-age=3600',
    },
  });
  return { stored: true, key };
}

/**
 * Stores a validated complaint image in Cloudflare R2 when configured, OR safely falls
 * back to the private, RBAC-gated `dev_temp_images` table in D1 during development
 * (so no payment details / R2 setup are required).
 * Images are NEVER exposed publicly—all reads go through `/api/media/:imageId`.
 */
export async function storeComplaintImage(
  env: Env,
  params: {
    imageId: string;
    key: string;
    file: File;
  },
): Promise<{ stored: boolean; mode: ImageStorageMode; key: string }> {
  if (env.R2_BUCKET) {
    await uploadImageToR2(env, params.key, params.file);
    return { stored: true, mode: 'R2', key: params.key };
  }

  const buffer = await params.file.arrayBuffer();
  const base64 = bytesToBase64(new Uint8Array(buffer));
  const now = new Date().toISOString();

  await env.DB.prepare(
    `INSERT INTO dev_temp_images (image_id, data_base64, mime_type, size_bytes, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  )
    .bind(params.imageId, base64, params.file.type, params.file.size, now)
    .run();

  return { stored: true, mode: 'DEV_TEMP_D1', key: params.key };
}

/**
 * Loads raw image bytes + MIME type for private serving or multimodal Workers AI vision calls.
 */
export async function readStoredImage(
  env: Env,
  imageId: string,
  r2Key: string,
): Promise<{ bytes: Uint8Array; mimeType: string; mode: ImageStorageMode } | null> {
  if (env.R2_BUCKET) {
    const obj = await env.R2_BUCKET.get(r2Key);
    if (obj) {
      const buf = await obj.arrayBuffer();
      return {
        bytes: new Uint8Array(buf),
        mimeType: obj.httpMetadata?.contentType ?? 'image/jpeg',
        mode: 'R2',
      };
    }
  }

  const row = await env.DB.prepare(
    `SELECT data_base64, mime_type FROM dev_temp_images WHERE image_id = ? LIMIT 1`,
  )
    .bind(imageId)
    .first<{ data_base64: string; mime_type: string }>();

  if (!row) return null;
  return {
    bytes: base64ToBytes(row.data_base64),
    mimeType: row.mime_type,
    mode: 'DEV_TEMP_D1',
  };
}

export async function getImageFromR2(env: Env, key: string): Promise<R2ObjectBody | null> {
  if (!env.R2_BUCKET) return null;
  return env.R2_BUCKET.get(key);
}
