# CivicPulse AI — Deployment Guide (Cloudflare Infrastructure)

## Environment Variables

### Frontend (`apps/web`, public — safe for browser)
| Variable | Purpose |
|---|---|
| `VITE_API_BASE_URL` | Optional API origin override. Leave empty when served by the same Worker. |
| `VITE_MAP_STYLE_URL` | MapLibre GL vector style URL (default: `https://tiles.openfreemap.org/styles/liberty`). |
| `VITE_TURNSTILE_SITE_KEY` | Public Cloudflare Turnstile site key (optional in dev). |

### Backend Secrets (`apps/worker`, NEVER expose to frontend or commit)
| Secret | Purpose |
|---|---|
| `SESSION_SECRET` | Random 32+ character server secret. |
| `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile secret key for `siteverify`. |
| `APP_BASE_URL` | Exact allowed frontend origin for CORS (e.g., `https://civicpulse-ai.your-subdomain.workers.dev`). |

## Step-by-Step Production Deployment

### 1. Authenticate with Wrangler
```bash
npx wrangler login
```

### 2. Create / Verify Cloudflare Resources
Your hackathon setup already has:
- Worker: `civicpulse-api`
- D1 Database: `civicpulse-db` (bound as `DB`)
- Workers AI: bound as `AI` (`@cf/meta/llama-3.2-11b-vision-instruct`)
- **R2 is NOT required** — when `R2_BUCKET` is omitted, CivicPulse AI stores validated JPEG/PNG/WebP images (max 5 MB) privately in D1 (`dev_temp_images`) and serves them only through RBAC-protected `/api/media/:imageId`.

Optional production upgrades (if you later add billing/extra services):
```bash
npx wrangler r2 bucket create civicpulse-media-prod
npx wrangler queues create civicpulse-tasks-prod
npx wrangler queues create civicpulse-tasks-prod-dlq
npx wrangler vectorize create civicpulse-complaints --dimensions=384 --metric=cosine
```

Update `database_id` inside `apps/worker/wrangler.jsonc` with your `civicpulse-db` ID from **Storage & databases → D1 SQL database → civicpulse-db**.

### 3. Accept Meta Vision Model License (One-Time)
Before `@cf/meta/llama-3.2-11b-vision-instruct` responds, send one initialization request with `{"prompt":"agree"}` via the Cloudflare Workers AI REST API or CLI (`cf ai run @cf/meta/llama-3.2-11b-vision-instruct --body '{ "prompt": "agree" }'`).

### 4. Configure Secrets
```bash
cd apps/worker
npx wrangler secret put SESSION_SECRET --env production
# Optional if enabling Turnstile:
npx wrangler secret put TURNSTILE_SECRET_KEY --env production
```

### 5. Apply D1 Migrations
```bash
npx wrangler d1 execute civicpulse-db --remote --file=./migrations/0001_initial_schema.sql --env production
npx wrangler d1 execute civicpulse-db --remote --file=./migrations/0003_dev_temp_uploads.sql --env production
# Optional demo dataset (fictional records only):
npx wrangler d1 execute civicpulse-db --remote --file=./migrations/0002_seed_demo_data.sql --env production
```

### 5. Build & Deploy
From repository root:
```bash
npm run build
npm run deploy --workspace=@civicpulse/worker -- --env production
```

### 6. Verify Production
1. `GET https://<your-worker-url>/api/health` should report `d1: true`, `r2: true`, `workersAi: true`, `queues: true`.
2. Open the landing page and verify live DB statistics load.
3. Log in, submit a complaint with a photo, confirm AI triage source is `WORKERS_AI`, verify R2 retrieval, assign, update status, resolve, and submit citizen feedback.

## Limitations & Notes
- **Email/SMS delivery**: Not configured by default; password reset exposes a token only when `ENVIRONMENT !== 'production'`.
- **Vision inference**: Image evidence is stored in R2 for human officers; automated classification analyzes text only and clearly states this in the UI.
- **Map tile availability**: If the configured MapLibre style provider is unreachable offline, `ComplaintMap` gracefully falls back to a coordinate card view.
