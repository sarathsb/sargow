# Production checklist (go-live gate)

Source: 2026-12-02 readiness audit. Tick each box before real users or real money. `NODE_ENV=production`
turns the stubs off and the boot checks in `apps/api/src/config/production-config.ts` enforce most of Config.

## Config (boot fails without these)
- [ ] `NODE_ENV=production`, JWT secrets 32+ chars, not placeholders
- [ ] `RAZORPAY_KEY_ID/SECRET/WEBHOOK_SECRET`, `LIVE_VIDEO_BASE_URL` (not needed with `LIVE_CLASSES_ENABLED=false`)
- [ ] `CORS_ORIGINS` = explicit origins, no `*` (enforced)
- [ ] `FCM_PROJECT_ID` + `FCM_SERVICE_ACCOUNT_JSON`
- [ ] `REDIS_URL` or `QUEUE_ENABLED=false`
- [ ] `STORAGE_DRIVER=s3` (R2/S3); local disk is wiped on deploy
- [ ] `DATABASE_URL` has `?connection_limit=5` per process (warned, not enforced). Budget: instances x pool + 10 < DB `max_connections`
- [ ] Migrations and worker/cron use the **direct** DB URL (advisory locks break behind a transaction pooler)

- [ ] `SMTP_*` and `MAIL_FROM`: password reset and account deletion send codes by email
- [ ] `CORS_ORIGINS` includes `https://sargow.in`; website built with `VITE_API_BASE_URL`
- [ ] Play Console has `https://sargow.in/delete-account/` as the account deletion URL

## Resilience
- [x] API retries the DB at boot (8 attempts, backoff to 8 s; `DB_CONNECT_ATTEMPTS`), then exits so the supervisor restarts it
- [x] Graceful shutdown hooks on API and worker
- [ ] Host restarts crashed processes (docker `restart: unless-stopped`, Render/Railway default). Verify by killing the process
- [ ] Uptime monitor on `/api/v1/health/ready`
- [ ] Daily `pg_dump` to object storage and one tested restore
- [ ] Sentry on API, admin, Flutter; structured logs (`nestjs-pino` is installed, not wired)

## Security
- [x] Admin CSP and security headers (`apps/admin/public/_headers`; confirm they are served after the next deploy)
- [ ] Admin refresh token moved out of `localStorage` (httpOnly cookie). Needs the panel and API on one site first, or the cookie is a third-party cookie and sign-in breaks
- [x] Redis-backed throttler (`common/throttler/redis-throttler.storage.ts`): shared counters when `REDIS_URL` is set, fails open to per-instance memory when Redis is down (5 s cooldown). `THROTTLE_STORAGE=memory` opts out. Still verify against a real Redis once Docker is up; with no `REDIS_URL` (free tier) limits stay per instance, so keep to one API instance
- [x] Learner list endpoints are bounded: `/quizzes` pages (`page`, `limit`, default 50, max 100); planner, bookmarks, liked blogs and announcements are hard-capped. Content lists, feed, blogs, exams, search and inbox already paged
- [ ] Remaining `findMany` without `take` (about 160) are mostly per-parent child sets, admin or institute (CRM) lists and nightly jobs. Reviewed 2026-12-03: daily-loop is paged by parent; reports compute totals, so a `take` would give wrong numbers (needs SQL aggregates when data grows); engage lists are small admin-made sets
- [x] `/quizzes` list cached 30 s per instance (`common/cache/ttl-cache.ts`); a publish or archive shows within 30 s
- [x] Quiz submit is safe to repeat: the attempt is claimed once, repeats return the stored result (`quizzes.submit.spec.ts`). Mock tests (`mock-tests.submit.spec.ts`) and scheduled papers (same quiz submit) behave the same
- [ ] Cached answer key and queued leaderboard writes (exam-end spike): measure on the real host first

## Product / compliance (long lead time: start first)
- [ ] Razorpay edtech approval, in writing
- [ ] TRAI DLT registration and a real SMS OTP provider; email provider for resets
- [ ] Play Billing vs web checkout decision for digital content
- [ ] Play account type (personal accounts need a 12-tester, 14-day closed test)
- [ ] Parental consent, nickname-only leaderboards, no ad SDK (DPDP; core duties ~May 2027)
- [ ] Written permission for exam papers, or original questions
- [ ] "Sargow" trademark search, classes 9, 41, 42
- [ ] Content volume per target exam is real, not seed data

## Load and chaos (rerun on the real host, not a laptop)
- [ ] k6: steady, ramp, exam-end submit spike, soak. Targets: errors < 1%, read p95 < 500 ms, submit p95 < 2 s, 0 lost submits, 0 `P2024`
- [ ] Chaos: kill API under load (recovers), kill Redis, kill DB, add DB latency. Needs Docker running
- Local baseline 2026-12-02 (dev PC, local DB, GET only): `/home` ~400-450 req/s, p99 525 ms at 200 connections, 0 errors

## Security and settings

- Run migration `20261209090000_security_settings` and then the seed (new admin permissions). See `docs/security.md`.
- Set `TRUST_PROXY` so sessions and alerts record the real IP address.
