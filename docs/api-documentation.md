# CivicPulse AI — REST API Documentation

All API responses follow a consistent envelope:

**Success**
```json
{ "success": true, "message": "...", "data": {} }
```

**Error**
```json
{ "success": false, "message": "...", "errors": [{ "field": "title", "message": "..." }] }
```

Cookie-authenticated mutating requests (`POST`, `PATCH`, `PUT`, `DELETE`) require the `X-CSRF-Token` header matching the `cp_csrf` cookie (automatically handled by `apps/web/src/lib/api.ts`).

## Health
- `GET /api/health` — Returns service health and active Cloudflare bindings.

## Authentication (`/api/auth`)
- `POST /api/auth/register` — Register a new citizen (role forced server-side to `CITIZEN`).
- `POST /api/auth/login` — Authenticate with email/password; sets HttpOnly session cookie.
- `POST /api/auth/logout` — Revokes active session in D1 and clears cookies.
- `GET /api/auth/me` — Returns authenticated user profile.
- `POST /api/auth/password-reset/request` — Creates a one-time hashed reset token.
- `POST /api/auth/password-reset/confirm` — Resets password and revokes existing sessions.

## Complaints (`/api/complaints`)
- `GET /api/complaints/map` — Public non-PII coordinates with optional `category`, `severity`, `status` filters.
- `GET /api/complaints` — Paginated list scoped by role (`CITIZEN`: own, `AUTHORITY`: department, `ADMIN`: all). Supports `search`, `category`, `severity`, `status`, `dateFrom`, `dateTo`, `sortBy`, `sortOrder`, `page`, `pageSize`.
- `POST /api/complaints` — Submit a complaint, persist to D1, trigger AI triage & duplicate check.
- `GET /api/complaints/:id` — Full complaint detail (internal notes hidden from citizens).
- `PATCH /api/complaints/:id` — Update complaint (citizen own early-stage) or admin priority override.
- `POST /api/complaints/:id/images` — Multipart upload (JPEG/PNG/WebP, max 5 MB) to private R2 bucket.
- `POST /api/complaints/:id/assign` — **Admin only.** Assign or reassign to department.
- `POST /api/complaints/:id/assignment/respond` — **Authority/Admin.** Accept or reject assignment.
- `PATCH /api/complaints/:id/status` — **Authority/Admin.** Validated status state machine transition.
- `POST /api/complaints/:id/notes` — **Authority/Admin.** Append internal or public timeline note.
- `GET /api/complaints/:id/history` — Status history timeline.
- `POST /api/complaints/:id/feedback` — Citizen submits 1–5 star rating after resolution.

## Private Media (`/api/media`)
- `GET /api/media/:imageId` — Authorized streaming of private R2 image objects.

## AI & Duplicate Detection (`/api/ai`)
- `POST /api/ai/analyze` — Advisory classification & priority preview (or re-run & persist for officers/admins).
- `GET /api/ai/analysis/:complaintId` — Fetch stored AI analysis.
- `POST /api/ai/duplicates/check` — Two-layer duplicate detection preview.
- `GET /api/ai/duplicates` — **Authority/Admin.** Duplicate review queue.
- `PATCH /api/ai/duplicates/:id` — **Admin only.** Review duplicate (`CONFIRMED`, `LINKED`, `REJECTED`).
- `GET /api/ai/monitor` — **Admin only.** AI runs, fallback counts, binding health.

## Departments, Users, Analytics, Notifications, Audits & Settings
- `GET /api/departments` · `POST /api/departments` (Admin) · `PATCH /api/departments/:id` (Admin)
- `GET /api/users` (Admin) · `GET /api/users/:id` (Admin) · `PATCH /api/users/:id/role` (Admin)
- `GET /api/analytics/public` (Landing page live metrics)
- `GET /api/analytics/overview` · `/categories` · `/priorities` · `/departments` · `/trends` (Authority/Admin)
- `GET /api/notifications` · `PATCH /api/notifications/:id/read` · `PATCH /api/notifications/read-all`
- `GET /api/audit-logs` (Admin)
- `GET /api/settings` (Admin) · `PUT /api/settings` (Admin)
