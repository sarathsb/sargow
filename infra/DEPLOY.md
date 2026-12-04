# Sargow deploy notes (Phase 8)

## Local stack

```bash
npm run docker:up          # postgres + redis + mailpit
npm run db:setup           # migrate + seed
npm run dev:api            # API (inline queues if Redis down)
```

Full compose with API + worker images:

```bash
# Set secrets in env before production:
# JWT_*, RAZORPAY_*, FCM_PROJECT_ID + FCM_SERVICE_ACCOUNT_JSON, STORAGE_DRIVER=s3 + S3_*
npm run docker:up:stack
```

## Process roles

| Process | Cron reminders | BullMQ workers | HTTP |
|---------|----------------|----------------|------|
| `api` (`node dist/main.js`) | `REMINDERS_CRON_ENABLED=false` when worker present | optional in-process | yes |
| `worker` (`node dist/worker.js`) | `REMINDERS_CRON_ENABLED=true` | yes | no |

## Health

- `GET /api/v1/health` — liveness
- `GET /api/v1/health/ready` — DB + Redis optional status + payments/FCM configured flags

## Production requirements (ops-owned)

1. Real `RAZORPAY_*` + webhook secret; `ALLOW_PAYMENT_STUB=false`
2. `FCM_PROJECT_ID` + `FCM_SERVICE_ACCOUNT_JSON` (FCM HTTP v1); `ALLOW_FCM_STUB=false`
3. `REDIS_URL` + `QUEUE_ENABLED=true`
4. `STORAGE_DRIVER=s3` with credentials (or equivalent object store)
5. HTTPS termination in front of API; Flutter release `API_BASE_URL=https://...`
6. Postgres backups / restore drills (schedule outside this repo)

## DigitalOcean production (App Platform, Bangalore)

Spec: [`.do/app.yaml`](../.do/app.yaml). It runs the API, one worker, a pre-deploy migration job and the admin panel
on one domain (`/api` → API, `/` → admin). The website stays on Cloudflare (`docs/website.md`). The spec has not been
deployed yet. `docs/production-checklist.md` is still the go-live gate.

### Blockers: fix before real users

1. **Try Spaces with a real bucket.** Keep it private. Downloads, previews and deletes are signed. A platform image
   uploaded while `PUBLIC_API_URL` is set gets a permanent link (`GET /api/v1/media/images/:id`, public, redirects to
   a signed URL) for blog covers and banners; images used by a study material are refused. None of this has run against
   a real bucket: upload a blog image and a material, open both, then delete them.
2. **OTP login.** No SMS or email OTP provider is wired; production refuses OTP requests. Needs TRAI DLT registration.
3. **Live classes** need your own Jitsi server (a separate Droplet) for `LIVE_VIDEO_BASE_URL`.
4. **Razorpay** live keys and webhook secret, and a Firebase service account for push.

### Steps

1. Push the code to `master` (the spec deploys that branch; `deploy_on_push` is off).
2. In DigitalOcean, region **BLR1**, create:
   - Managed PostgreSQL named `sargow-pg`
   - Managed Valkey named `sargow-valkey`, eviction policy **noeviction**
   - a private Spaces bucket and a Spaces access key
3. Install `doctl`, run `doctl auth init`, connect GitHub to App Platform, then:
   ```powershell
   doctl apps spec validate .do/app.yaml
   ```
   ```powershell
   doctl apps create --spec .do/app.yaml
   ```
4. In the app's settings, replace every `REPLACE_ME`. JWT secrets: two different random strings of 32+ characters.
   The first deploy fails until they are set (the API refuses to boot).
   After this, edit the spec from DigitalOcean (`doctl apps spec get <app-id>`): applying the repo file again would
   overwrite the secrets with `REPLACE_ME`.
5. Seed roles and permissions once, from your PC (add your IP to the database's trusted sources, then remove it).
   `NODE_ENV=production` skips the demo data:
   ```powershell
   cd apps/api; $env:NODE_ENV="production"; $env:DATABASE_URL="<sargow-pg connection string>"; npx prisma db seed
   ```
   **The seed creates the admin with the published default password.** Change it right away. It also adds some sample
   published content even in production; archive it before launch.
6. Add the Razorpay webhook for the new domain.

### Check after deploy

- `https://<app>/api/v1/health/ready` shows the database and Redis up.
- Per-IP limits see real visitors: send the public waitlist more than 5 requests a minute from one network and confirm
  a second network is not blocked. If it is, raise `TRUST_PROXY`.
- Worker logs say `queues=true, redis=true`.
- Turn on database backups alerts and an uptime check; test one restore.
- Point the website's `VITE_WAITLIST_ENDPOINT` and the app's `API_BASE_URL` at the new domain and rebuild them.

## Free test hosting (Neon + Render + Cloudflare)

For a closed test with a few people only. The API runs with `NODE_ENV=development`, so stub push is on. Payments are unavailable until Razorpay test keys are set (the fake-payment stub never runs on a hosted service), and password reset, email OTP and web account deletion return "Email is not configured" until `SMTP_HOST` is set. One-time codes are never returned by the API. Never use this setup for real users or real money.

| Part | Service | Free limit to know |
|---|---|---|
| Postgres | Neon | 0.5 GB; `btree_gist` works (live-class overlap constraint) |
| API | Render web service, `render.yaml` | sleeps after 15 min idle, ~1 min cold start; disk resets on deploy (uploads lost) |
| Admin | Cloudflare Workers static assets (`apps/admin/wrangler.jsonc`) | free; SPA routing via `not_found_handling` |
| Redis/worker | none | `QUEUE_ENABLED=false`; cron jobs run inside the API while it is awake |

1. **Neon:** project `snowy-frog-31976208` (Singapore, Postgres 18) is linked with `neon init --no-agent-setup --no-config`, which wrote `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct) to the gitignored root `.env.local`; `.neon` holds the link. Local dev keeps using `apps/api/.env`.
   Migrate and seed from your PC with the direct URL (PowerShell):
   ```powershell
   cd apps/api; $env:DATABASE_URL="<direct url>"; npx prisma migrate deploy; npx prisma db seed
   ```
   Then log in once and change the seeded admin password.
2. **Render:** push the repo to a private GitHub repo, then New → Blueprint → pick the repo. Render reads `render.yaml`
   and asks for `DATABASE_URL` (pooled URL, add `&pgbouncer=true`) and `CORS_ORIGINS` (the admin URL from step 3; you can
   fill it in after). Check `https://<service>.onrender.com/api/v1/health`.
3. **Cloudflare:** `npx wrangler login`, then build with the API URL and deploy from `apps/admin` (PowerShell):
   ```powershell
   $env:VITE_API_BASE_URL="https://<service>.onrender.com/api/v1"; npm run build:admin
   cd apps/admin; npx wrangler deploy
   ```
   Live at `https://sargow-admin.sarathsb2003.workers.dev`; put that into Render's `CORS_ORIGINS`. Run wrangler from `apps/admin`, not the repo root (at the root it tries to rewrite the Vite config).
4. **Android test APK** (debug-signed, sideload only):
   ```powershell
   cd apps/mobile; flutter build apk --release --dart-define=API_BASE_URL=https://<service>.onrender.com/api/v1
   ```
   Output: `apps/mobile/build/app/outputs/flutter-apk/app-release.apk`.

Optional: a free uptime pinger hitting `/api/v1/health` every 10 minutes keeps the API awake (uses Render's 750 free hours/month).
