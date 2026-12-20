# CivicPulse AI — System Architecture

## Overview

CivicPulse AI uses a single-origin Cloudflare Workers architecture in production:
- **Static Assets Binding (`ASSETS`)** serves the built React 19 + Vite SPA (`apps/web/dist`).
- **`/api/*` requests** always execute the Hono Worker backend first (`run_worker_first: ["/api/*"]`).

```text
Citizen / Officer / Admin Browser
        │
        ▼
Cloudflare Edge Worker (CivicPulse AI)
  ├── Static SPA (apps/web/dist via env.ASSETS)
  └── Hono REST API (/api/*)
        ├── Security headers, CORS, Rate Limiting, Request ID
        ├── Session Cookie (SHA-256 hashed in D1) + Double-Submit CSRF + Server-side RBAC
        ├── Cloudflare D1 (env.DB)           — 12 normalized relational tables
        ├── Cloudflare R2 (env.R2_BUCKET)    — private evidence & resolution photos
        ├── Cloudflare Workers AI (env.AI)   — classification + embeddings
        ├── Cloudflare Queues (env.QUEUE)    — async AI triage & notifications (with DLQ)
        ├── Cloudflare Vectorize (optional)  — semantic duplicate vector index
        └── Cloudflare Turnstile (optional)  — complaint submission bot protection
```

## AI Intelligence & Safety Guarantees

1. **Untrusted Input Isolation**: Citizen text is passed as JSON user payload and system instructions explicitly forbid following embedded prompt instructions.
2. **Strict Schema Validation**: Every model response must parse against `aiStructuredOutputSchema` (Zod). Invalid JSON triggers fallback to `@cf/meta/llama-3.2-3b-instruct`, then to the explicitly labeled deterministic `HEURISTIC_FALLBACK`.
3. **Explainable Priority Model**:
   - `severityScore` (40%)
   - `safetyImpactScore` (30%)
   - `affectedPopulationScore` (20%)
   - `evidenceConfidenceScore` (10%)
   - Bands: Critical (90–100), High (75–89), Medium (40–74), Low (0–39).
4. **Human Verification**: AI never deletes complaints, merges duplicates, executes SQL, or claims repairs are complete.
5. **Vision Honesty**: `visionAnalyzed` is explicitly `false`; images are preserved in R2 for human inspection.

## Database Schema (Cloudflare D1)

1. `departments` — municipal departments
2. `users` — citizen, authority, and admin accounts (PBKDF2-SHA256 hashed)
3. `sessions` & `password_reset_tokens` — SHA-256 hashed tokens only
4. `complaints` — core complaint records + coordinates + priority override
5. `complaint_images` — R2 object metadata only (no binary blobs in D1)
6. `ai_analyses` — separated AI classification, factor breakdown, model & source
7. `complaint_assignments` — full assignment & reassignment history
8. `complaint_duplicates` — non-destructive duplicate candidate pairs + review state
9. `status_history` — public & internal officer timeline entries
10. `notifications` — in-app notifications
11. `feedback` — post-resolution citizen ratings & comments
12. `audit_logs` — immutable audit trail
13. `app_settings` — admin-configurable category mappings & duplicate thresholds
