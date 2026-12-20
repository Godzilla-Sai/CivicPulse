# CivicPulse AI

**Turning Citizen Reports into Intelligent City Action.**

CivicPulse AI is a full-stack, AI-powered smart city civic intelligence platform built on **Cloudflare Workers, D1, R2, Queues, Workers AI, Vectorize (optional), Turnstile**, and **React 19 + TypeScript + Vite + Tailwind CSS + Recharts + MapLibre GL JS**.

> **Important Note on Demonstration Data:** Seeded records (`0002_seed_demo_data.sql`) represent **fictional Chennai demonstration data** (`is_demo = 1`). They are not actual reports from Chennai residents.

---

## Key Features

- **Public Landing Page**: Modern SaaS experience featuring live platform statistics fetched from D1.
- **Role-Based Authentication & Authorization**: Server-side RBAC for `CITIZEN`, `AUTHORITY`, and `ADMIN` with PBKDF2-SHA256 salted password hashes, SHA-256 hashed HttpOnly session cookies, double-submit CSRF protection, and password reset flow.
- **5-Step Guided Report Wizard**:
  1. Issue category selection with live AI category suggestion.
  2. Structured title, description, and additional details.
  3. Drag-and-drop evidence photo upload (JPEG/PNG/WebP, max 5 MB) stored in **Cloudflare R2** with authorized retrieval.
  4. Optional browser GPS, Chennai locality quick-select, manual coordinates, and interactive **MapLibre GL JS** pin picker.
  5. Full review & submission summary noting that AI triage is advisory.
- **AI Intelligence Engine (Cloudflare Workers AI)**:
  - Structured JSON classification using `@cf/meta/llama-3.3-70b-instruct-fp8-fast` with `@cf/meta/llama-3.2-3b-instruct` retry fallback.
  - Strict Zod output validation treating user input as untrusted data.
  - Transparent, explainable weighted priority score: Severity (40%) + Safety Impact (30%) + Affected Population (20%) + Evidence Confidence (10%).
  - Explicit deterministic `HEURISTIC_FALLBACK` label when Workers AI is unavailable (never disguised as live AI).
  - Vision classification is transparently marked disabled; uploaded photos are stored in R2 for human officers.
- **Two-Layer Duplicate Complaint Detection**:
  - Layer 1: Category match, Haversine geographic distance, reporting time window, and keyword Jaccard similarity.
  - Layer 2: Semantic similarity via `@cf/baai/bge-small-en-v1.5` embeddings + **Cloudflare Vectorize** (when bound).
  - Never auto-deletes or merges complaints—flagged for human verification.
- **Full Complaint Lifecycle**: `SUBMITTED` → `AI_ANALYZED` → `ASSIGNED` → `ACKNOWLEDGED` → `IN_PROGRESS` → `RESOLVED` (plus `NEEDS_INFO` and `REJECTED`), with validated state transitions, internal officer notes, resolution evidence uploads, status timeline, and citizen feedback ratings.
- **Dashboards & Analytics**: Citizen dashboard, Department Authority operations console, Administrator control center (departments, users/roles, duplicates, AI monitor, audit logs, settings), Recharts analytics, and interactive MapLibre GL JS issue map.
- **In-App Notifications**: Async-capable notification queue for submissions, AI completion, assignments, status changes, and resolutions.

---

## Repository Structure

```text
civicpulse-ai/
├── packages/shared/           # Shared constants, TS types, Zod schemas, scoring & geo helpers
├── apps/
│   ├── worker/                # Cloudflare Worker (Hono REST API, Queue consumer, D1 migrations, tests)
│   │   ├── migrations/        # 0001_initial_schema.sql, 0002_seed_demo_data.sql
│   │   ├── src/               # routes, middleware, repositories, services (ai, duplicate, storage, notifications)
│   │   ├── tests/             # Vitest unit & full SQLite D1 integration tests
│   │   └── wrangler.jsonc     # Dev & production Cloudflare bindings config
│   └── web/                   # React 19 + Vite + Tailwind + TanStack Query + Recharts + MapLibre
└── docs/
    ├── architecture.md
    ├── api-documentation.md
    └── deployment.md
```

---

## Seeded Demonstration Accounts (Local Development Only)

> **Never use these accounts or passwords in production.** All hashes in `0002_seed_demo_data.sql` use unique salted PBKDF2-SHA256 (100,000 iterations).

| Role | Email | Password | Department |
|---|---|---|---|
| **Administrator** | `admin@civicpulse.local` | `Admin@2026` | All Departments |
| **Citizen** | `citizen@civicpulse.local` | `Citizen@2026` | — |
| **Authority** | `roads@civicpulse.local` | `Authority@2026` | Road Maintenance |
| **Authority** | `sanitation@civicpulse.local` | `Authority@2026` | Sanitation Department |
| **Authority** | `water@civicpulse.local` | `Authority@2026` | Water Supply Department |
| **Authority** | `electrical@civicpulse.local` | `Authority@2026` | Electrical Maintenance |
| **Authority** | `drainage@civicpulse.local` | `Authority@2026` | Drainage and Sewage |

---

## Quick Start (Local Development)

### Prerequisites
- Node.js >= 20
- Cloudflare account (optional for local D1/R2 simulation via Wrangler; required for remote Workers AI/Vectorize/deployment)

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Local Environment
```bash
cp .env.example apps/web/.env.local
cp .dev.vars.example apps/worker/.dev.vars
```
Edit `apps/worker/.dev.vars` to set a strong `SESSION_SECRET`.

### 3. Initialize & Seed Local D1 Database
```bash
npm run db:migrate:local
npm run db:seed:local
```

### 4. Run Dev Servers
In two terminals:
```bash
npm run dev:worker   # http://127.0.0.1:8787 (Hono API + local D1/R2/Queues)
npm run dev:web      # http://localhost:5173 (Vite React SPA proxying /api -> 8787)
```

### 5. Build & Test
```bash
npm run build        # Builds shared, web (tsc + vite build), and worker typecheck
npm run typecheck    # Strict TypeScript check across all 3 workspaces
npm test             # Runs Vitest unit + end-to-end SQLite D1 lifecycle tests
```

---

## Documentation

- [Architecture Guide](docs/architecture.md)
- [REST API Documentation](docs/api-documentation.md)
- [Deployment & Cloudflare Infrastructure Guide](docs/deployment.md)
