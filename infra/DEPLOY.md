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

Spec: [`.do/app.yaml`](../.do/app.yaml). It runs one API instance and a pre-deploy migration job at
`https://api.sargow.in`, with a Managed PostgreSQL. The admin panel and website are on Cloudflare, files in R2. There
is no Redis and no worker (`QUEUE_ENABLED=false`): the API runs the timed jobs itself, so **keep `instance_count: 1`**.
The spec has not been deployed yet. `docs/production-checklist.md` is still the go-live gate; the full plan with costs
and backups is `docs/superpowers/plans/2026-12-04-hosting-digitalocean.md`.

### Before real users

1. **Try R2 with the real bucket.** Keep it private. Downloads, previews and deletes are signed. A platform image
   uploaded while `PUBLIC_API_URL` is set gets a permanent link (`GET /api/v1/media/images/:id`, public, redirects to
   a signed URL) for blog covers and banners; images used by a study material are refused. None of this has run against
   a real bucket: upload a blog image and a material, open both, then delete them.
2. **Email** (Brevo) must send: password reset and account deletion codes depend on it. There is no SMS provider.
3. **Live classes** are off (`LIVE_CLASSES_ENABLED=false`).
4. **Razorpay** live keys and webhook secret, and a Firebase service account for push.
5. **Backups** of your own, with a restore tried (plan Task 9; the workflow is not written yet).

### Steps

1. Push the code to `master` (the spec deploys that branch; `deploy_on_push` is off).
2. In DigitalOcean, region **BLR1**, create a Managed PostgreSQL (1 GB) named `sargow-pg`. In the Cloudflare account,
   create a private R2 bucket `sargow-files` and an access key for it.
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
5. In Cloudflare DNS, add the CNAME for `api` that DigitalOcean shows, **DNS only**.
6. Seed roles and permissions once, from your PC (add your IP to the database's trusted sources, then remove it):
   ```powershell
   cd apps/api; $env:NODE_ENV="production"; $env:SEED_ADMIN_EMAIL="<your email>"; $env:SEED_ADMIN_PASSWORD="<12+ characters>"; $env:DATABASE_URL="<sargow-pg connection string>"; npx prisma db seed
   ```
   A hosted seed refuses to run without your own admin email and password; the sample teacher and student get random
   passwords. It still adds sample content and the `DEMO-INST` institute: archive them before launch. Close that
   PowerShell window afterwards.
7. Build and deploy the admin panel and website against `https://api.sargow.in/api/v1` (plan Task 6).
8. Add the Razorpay webhook `https://api.sargow.in/api/v1/payments/webhooks/razorpay`.

### Check after deploy

- `https://api.sargow.in/api/v1/health/ready` shows the database up and `redis: "optional_disabled"`.
- Per-IP limits see real visitors: send the public waitlist more than 5 requests a minute from one network and confirm
  a second network is not blocked. If it is, raise `TRUST_PROXY`.
- Timed jobs run: logs show the 21:00 IST parent cards and the 00:10 IST day close.
- Turn on database and deploy alerts and an uptime check; test one restore.
- Rebuild the Android app with `API_BASE_URL=https://api.sargow.in/api/v1`.

## Free test hosting (Neon + Render + Cloudflare)

For a closed test with a few people only. The API runs with `NODE_ENV=development`, so stub push is on. Payments are unavailable until Razorpay test keys are set (the fake-payment stub never runs on a hosted service), and password reset, email OTP and web account deletion return "Email is not configured" until `SMTP_HOST` is set. One-time codes are never returned by the API. Never use this setup for real users or real money.

| Part | Service | Free limit to know |
|---|---|---|
| Postgres | Neon | 0.5 GB; `btree_gist` works (live-class overlap constraint) |
| API | Render web service, `render.yaml` | sleeps after 15 min idle, ~1 min cold start; disk resets on deploy (uploads lost) |
| Admin | Cloudflare Workers static assets (`apps/admin/wrangler.jsonc`) | free; SPA routing via `not_found_handling` |
| Redis/worker | none | `QUEUE_ENABLED=false`; cron jobs run inside the API while it is awake |

A hosted database (this one too) seeds only with `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` (12+ characters) set, and
replaces any published demo password an earlier seed left. Set them before the seed command below.

1. **Neon:** project `snowy-frog-31976208` (Singapore, Postgres 18) is linked with `neon init --no-agent-setup --no-config`, which wrote `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct) to the gitignored root `.env.local`; `.neon` holds the link. Local dev keeps using `apps/api/.env`.
   Migrate and seed from your PC with the direct URL (PowerShell):
   ```powershell
   cd apps/api; $env:DATABASE_URL="<direct url>"; npx prisma migrate deploy; npx prisma db seed
   ```
   Then sign in with the admin email and password you set.
2. **Render:** push the repo to a private GitHub repo, then New → Blueprint → pick the repo. Render reads `render.yaml`
   and asks for `DATABASE_URL` (pooled URL, add `&pgbouncer=true`) and `CORS_ORIGINS` (the admin URL from step 3; you can
   fill it in after). Check `https://<service>.onrender.com/api/v1/health`.
3. **Cloudflare:** `npx wrangler login`, then build with the API URL and deploy from `apps/admin` (PowerShell):
   ```powershell
   $env:VITE_API_BASE_URL="https://<service>.onrender.com/api/v1"; npm run build:admin
   cd apps/admin; npx wrangler deploy
   ```
   Live at `https://admin.sargow.in` (Sargow Cloudflare account, sargowofficial; check with `npx wrangler whoami`); put
   that into Render's `CORS_ORIGINS`. Run wrangler from `apps/admin`, not the repo root (at the root it tries to rewrite the Vite config).
4. **Android test APK** (debug-signed, sideload only):
   ```powershell
   cd apps/mobile; flutter build apk --release --dart-define=API_BASE_URL=https://<service>.onrender.com/api/v1
   ```
   Output: `apps/mobile/build/app/outputs/flutter-apk/app-release.apk`.

Optional: a free uptime pinger hitting `/api/v1/health` every 10 minutes keeps the API awake (uses Render's 750 free hours/month).
