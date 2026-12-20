-- CivicPulse AI — Additive migration for safe temporary development image storage
-- Used ONLY when Cloudflare R2 (R2_BUCKET binding) is NOT configured (e.g. free hackathon setup without billing).
-- Images are NEVER publicly exposed; retrieval is strictly gated by /api/media/:imageId with RBAC.
-- Migration: 0003_dev_temp_uploads.sql

CREATE TABLE IF NOT EXISTS dev_temp_images (
  image_id TEXT PRIMARY KEY REFERENCES complaint_images(id) ON DELETE CASCADE,
  data_base64 TEXT NOT NULL,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_dev_temp_images_created ON dev_temp_images(created_at DESC);
