# Sargow Production Hosting (DigitalOcean, Bangalore) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Run Sargow for real users on managed hosting in India for about $27 a month, with no data that disappears on a trial or free-tier rule.

**Architecture:** One API container on DigitalOcean App Platform and one Managed PostgreSQL, both in Bangalore. Admin panel and website on Cloudflare, files and backups in Cloudflare R2. No Redis and no separate worker at launch (`QUEUE_ENABLED=false`): the API runs the background jobs itself.

**Tech Stack:** NestJS 11, Prisma 6, PostgreSQL, Docker (`infra/Dockerfile.api`), DigitalOcean App Platform, Cloudflare Workers static assets and R2, Brevo, Firebase Cloud Messaging, Razorpay, GitHub Actions.

**Spec:** the "Decisions" and "How it fits together" sections of this file.

**Who does what:** Tasks 1, 1B, 2, 4 (file edit) and 9 (workflow file) are code. Everything that creates an account, enters a card or types a secret is done by the owner.

## Global Constraints

- Region: Bangalore (`blr` / BLR1) for API and database.
- Budget: ₹3,000 a month at most.
- Exactly **one** API instance (`instance_count: 1`). Timed jobs and in-memory rate limits assume it.
- `QUEUE_ENABLED=false`, no `REDIS_URL`.
- Database URL carries `connection_limit=5`. The 1 GB database allows 22 backend connections.
- Secrets are typed into the provider's panel. Never in Git, chat or screenshots.
- `NODE_ENV=production` for real users. The fake payment stub stays off.
- Never reset or reseed a database that holds real data.
- Commit and push only when the owner asks. Deploys come from GitHub `master` (`sarathsb/sargow`).

## Review Focus

1. A card payment to DigitalOcean fails: resources can be suspended and later destroyed, taking the database and its backups. Expected: billing alert, a second payment method, own backup outside DigitalOcean (Task 9).
2. Timed jobs silently off because the old `*_CRON_ENABLED=false` lines survive in the app spec. Expected: the lines are removed (Task 4) and checked in logs (Task 10).
3. Seeded admin `admin@sargow.local` / published password reachable on the internet. Expected: production seed refuses it (Task 2).
4. Razorpay **test** keys left in place at launch: students get premium without paying. Expected: live keys checked before opening (Task 11).
5. A teacher or student books a live class that is not launched. Expected: "Coming soon" in the app and booking refused by the server (Tasks 1, 1B).

---

## Decisions

| Option | Monthly | Trade-off | Result |
|---|---|---|---|
| A: one server you manage | $16–31 | Cheap, India, but you do all server care | Rejected: no DevOps experience |
| B: all managed with Redis and worker | $55+ | Safest | Rejected: over budget |
| C: Render, Singapore | about $13 | Cheapest, small, outside India | Fallback |
| **D: managed DigitalOcean, no Redis** | **about $27** | India, little upkeep, one copy of each part | **Chosen** |

Calls made here (change any):
- Live (online) classes come later. The app shows them as "Coming soon"; the server refuses bookings. Google Meet links are the preferred way to add them (no monthly video server); that is a separate plan after launch, with a legal check on recording and children.
- Domains: `api.sargow.in`, `admin.sargow.in`, `sargow.in`.
- Own encrypted database backup every night, kept 30 days in R2.

## How it fits together

```
Android app ─┐
Admin panel ─┼─ HTTPS ─> api.sargow.in (API, Bangalore) ──> PostgreSQL (Bangalore)
Website ─────┘                 │
                               ├─> R2 (PDFs, images)
                               ├─> Brevo (email codes)
                               ├─> Firebase (push)
                               └─> Razorpay (payments)
GitHub Actions (nightly) ──> database dump ──> encrypted file in a separate R2 bucket
```

| Part | What it is | Why this one | Cost | Good | Bad |
|---|---|---|---|---|---|
| App Platform | runs your Docker image | no server to patch, HTTPS included | $12 (1 GB) | push button deploy, rollback | one copy; a restart is a short outage risk |
| Managed PostgreSQL | all your data | daily backups, 7-day rewind | about $15.15 | you do not manage it | one node, no standby; backups live inside the same account |
| Cloudflare Workers assets | admin and website pages | already configured in the repo | free at this size | fast | none that matters now |
| Cloudflare R2 | files | no download charges | free to 10 GB, then about $0.015/GB | cheap | one more account to protect |
| Brevo | email codes | already in the code | free to 300 a day | simple | 300 a day can run out at launch |
| Firebase | push notifications | already in the app | free | standard | Google account needed |
| Razorpay | payments | already in the code | fee per payment | Indian methods | needs business approval |
| GitHub Actions | nightly backup job | already used for CI | free minutes cover it | no extra server | failures must be watched |
| Redis + worker | job queue | **not at launch** | would add $20–27 | | added later |

Not included: 18% tax if charged (about ₹2,800 total), domain renewal, Play Store one-time fee, Razorpay fees. Prices were read on 4 December 2026; check them at signup.

**Words you will meet:** *environment variable* = a setting or secret given to the running program. *Migration* = a scripted database change. *DNS record* = tells a domain name where to go. *Rollback* = return to the previous release (it does **not** undo database changes). *Restore* = bring data back from a backup.

**Without Redis:** announcements and reports run while the request waits, with no automatic retry, and a timed job is missed if the API is down at that moment.

## Calendar

The website announces launch on 1 January 2027, so long waits start now, in parallel with the tasks:
- [ ] Razorpay account and approval for an education business.
- [ ] Play Console account. A personal account needs a closed test with 12 testers for 14 days: start by 12 December.
- [ ] Privacy policy, parental consent wording, legal check (children's data).
- [ ] Rights to every exam paper you publish.

| Dates | Work |
|---|---|
| 5–7 Dec | Tasks 1, 1B, 2, 3 |
| 8–11 Dec | Tasks 4–8, so the closed test has a working app |
| by 12 Dec | Play closed test running |
| 13–20 Dec | Tasks 9, 10 and fixes |
| 21–31 Dec | Task 11, closed test, fixes. No big changes after 28 Dec |

---

### Task 1: Server refuses live classes until they launch

**Files:**
- Modify: `apps/api/src/config/production-config.ts`, `apps/api/src/config/production-config.spec.ts`
- Modify: `apps/api/src/modules/live-classes/live-classes.controller.ts`, `admin-live.controller.ts`
- Create: `apps/api/src/modules/live-classes/live-enabled.guard.ts`, `live-enabled.guard.spec.ts`
- Modify: `apps/api/.env.example`, `docs/live-classes.md`

**Interfaces:**
- Produces: env `LIVE_CLASSES_ENABLED` (unset means on); `LiveEnabledGuard` (`CanActivate`).

- [ ] **Step 1: Write failing tests.** In `production-config.spec.ts`: `boots in production without LIVE_VIDEO_BASE_URL when LIVE_CLASSES_ENABLED=false` (no throw) and keep the case that throws when the flag is unset. In `live-enabled.guard.spec.ts`: with the flag `false`, a `POST` throws `ServiceUnavailableException('Live classes are not available yet')`; a `GET` passes; with the flag unset, `POST` passes.
- [ ] **Step 2:** `npm run test:api` — expected: the new tests fail.
- [ ] **Step 3:** Require `LIVE_VIDEO_BASE_URL` only when the flag is not `false`. Apply the guard to `LiveClassesController`, `TeacherStudioController` and the `live-sessions` create route in `AdminLiveController`. Cancel and refund routes need no exception at launch because no booking can exist.
- [ ] **Step 4:** `npm run test:api; if ($?) { npm run build:api }` — expected: pass.
- [ ] **Step 5:** Update the two docs. Commit when the owner asks.

### Task 1B: "Coming soon" in the app

**Files:**
- Modify: `apps/mobile/lib/core/config/app_config.dart`, `lib/core/config/app_router.dart` (teacher studio route), `lib/features/classes/presentation/classes_screen.dart`
- Create: `apps/mobile/lib/features/live/presentation/live_coming_soon.dart`
- Test: `apps/mobile/test/features/live/live_coming_soon_test.dart`
- Modify: `docs/mobile-app.md` (it has uncommitted changes already: keep them)

**Interfaces:**
- Produces: `AppConfig.liveClasses` (`bool.fromEnvironment('LIVE_CLASSES')`, default false); `liveClassesEnabledProvider` (`Provider<bool>`, so tests can override it); `LiveComingSoon` widget.

- [ ] **Step 1: Write failing widget tests:** with the provider false, `ClassesScreen` shows "Coming soon" (Malayalam "ഉടൻ വരുന്നു"), shows no tabs and makes no live API call; the teacher studio route shows the same widget; with the provider true, the three tabs show as today.
- [ ] **Step 2:** `cd apps/mobile; flutter test` (expected: the new tests fail).
- [ ] **Step 3:** Implement. Title stays "Online classes". Message, English: "Online classes are coming soon." Malayalam: "ഓൺലൈൻ ക്ലാസുകൾ ഉടൻ വരുന്നു." No button that leads to booking or payment. Demo mode stays as it is.
- [ ] **Step 4:** `flutter analyze; if ($?) { flutter test }` (expected: pass; existing tests that need the live tabs override the provider to true).
- [ ] **Step 5:** Search the app for other texts that promise live classes (premium and onboarding screens) and show the owner the list. Commit when the owner asks.

Turning classes on later needs `LIVE_CLASSES_ENABLED` removed on the server **and** a new app release built with `--dart-define=LIVE_CLASSES=true`. Local development of live screens uses the same define.

The website says only launch features are shown as launching: check that live classes there are marked as later.

### Task 2: Safe production seed

**Files:**
- Modify: `apps/api/prisma/seed.ts` (admin block near line 328)
- Create: `apps/api/prisma/seed-admin.ts`, `apps/api/src/config/seed-admin.spec.ts`

**Interfaces:**
- Produces: `seedAdminCredentials(env: NodeJS.ProcessEnv): { email: string; password: string }`; env `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`.

- [ ] **Step 1: Write failing tests:** in production, missing either value throws; a password shorter than 12 characters or equal to `Admin@12345` throws; an email ending `.local` throws; outside production, empty env returns `admin@sargow.local` / `Admin@12345`.
- [ ] **Step 2:** `npm run test:api` — expected: fail.
- [ ] **Step 3:** Implement and use it in `seed.ts`.
- [ ] **Step 4:** `npm run test:api` — expected: pass. `npm run db:setup` still works locally.
- [ ] **Step 5:** Commit when the owner asks.

### Task 3: Accounts and keys (owner)

Turn on two-step login on every account. Keep all secrets in a password manager.

- [ ] DigitalOcean: add a card, set a billing alert at $35, add a backup payment method.
- [ ] Cloudflare (exists): create two **private** R2 buckets, `sargow-files` and `sargow-backups`, with one access key each. On `sargow-backups` add a lifecycle rule: delete after 30 days.
- [ ] Brevo: verify `sargow.in` (add the DNS records it shows in Cloudflare), create SMTP login.
- [ ] Firebase: download the service account JSON; make it one line.
- [ ] Razorpay: test keys now, live keys after approval. Choose a webhook secret.
- [ ] Two JWT secrets, different. Run twice:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### Task 4: Trim the app spec

**Files:**
- Modify: `.do/app.yaml`, `infra/DEPLOY.md`

- [ ] Remove: the `cache` database, `REDIS_URL`, the `workers` block, the `static_sites` block, the admin ingress rule.
- [ ] Remove every `*_CRON_ENABLED: "false"` line from the `api` service. **Without this no reminder or daily job runs.**
- [ ] Set `QUEUE_ENABLED: "false"`, `LIVE_CLASSES_ENABLED: "false"`, and delete `LIVE_VIDEO_BASE_URL`.
- [ ] Set `CORS_ORIGINS: https://admin.sargow.in,https://sargow.in,https://www.sargow.in` and `PUBLIC_API_URL: https://api.sargow.in`.
- [ ] Set `S3_ENDPOINT: https://<cloudflare-account-id>.r2.cloudflarestorage.com`, `S3_REGION: auto`, `S3_BUCKET: sargow-files`.
- [ ] Add `domains: [{ domain: api.sargow.in, type: PRIMARY }]`; ingress `/` → `api`.
- [ ] Keep `instance_size_slug: apps-s-1vcpu-1gb`, `instance_count: 1` and the `migrate` pre-deploy job.
- [ ] Rewrite the DigitalOcean section of `infra/DEPLOY.md` to match.
- [ ] The owner commits and pushes. Check first with `git status`: there are uncommitted mobile changes that need their own decision.

### Task 5: Database and API (owner, with help)

- [ ] DigitalOcean → Databases → Create: PostgreSQL (17 if offered), 1 GB / 1 vCPU, BLR1, name `sargow-pg`. If BLR1 or this size is not offered, stop and decide again.
- [ ] Install `doctl`, then:

```powershell
doctl auth init
```

```powershell
doctl apps spec validate .do/app.yaml
```

```powershell
doctl apps create --spec .do/app.yaml
```

- [ ] In the app's settings replace every `REPLACE_ME`. The first deploy fails until all are set; that is the safety check working.
- [ ] In the database's trusted sources allow the app, and your PC's IP for the next step only.
- [ ] Deploy. The pre-deploy job runs the migrations. Expected: job succeeds (this also proves the `btree_gist` migration works).
- [ ] Seed once, then remove your IP:

```powershell
cd apps/api; $env:NODE_ENV="production"; $env:SEED_ADMIN_EMAIL="<your email>"; $env:SEED_ADMIN_PASSWORD="<long password>"; $env:DATABASE_URL="<connection string>"; npx prisma db seed
```

- [ ] Close that PowerShell window so the production URL does not stay in it.
- [ ] Sign in to the admin panel (after Task 6) and archive the sample content the seed creates.
- [ ] After the first deploy, edit settings in DigitalOcean only. Applying the repo file again overwrites secrets with `REPLACE_ME`.

### Task 6: Domain, admin panel, website

- [ ] Cloudflare DNS: add the CNAME for `api` that DigitalOcean shows, set to **DNS only**.
- [ ] Open `https://api.sargow.in/api/v1/health` — expected: `"status":"ok"`.
- [ ] Admin panel:

```powershell
$env:VITE_API_BASE_URL="https://api.sargow.in/api/v1"; npm run build:admin
```

```powershell
cd apps/admin; npx wrangler deploy
```

- [ ] Website:

```powershell
$env:VITE_API_BASE_URL="https://api.sargow.in/api/v1"; $env:VITE_WAITLIST_ENDPOINT="https://api.sargow.in/api/v1/public/waitlist"; npm run build:website
```

```powershell
cd apps/website; npx wrangler deploy
```

- [ ] Admin login works; the waitlist form saves; `https://sargow.in/delete-account/` opens.

### Task 7: Files, email, push, payments

- [ ] Upload a blog image and a study material, open both, delete them. Expected: they open, and the bucket is not public. This has never been run against a real bucket, so allow time for fixes.
- [ ] "Forgot password" sends an email that arrives (check spam).
- [ ] A test notification reaches a real phone.
- [ ] Razorpay (test mode): webhook `https://api.sargow.in/api/v1/payments/webhooks/razorpay`, one test purchase unlocks premium, one failed payment does not.

### Task 8: Android app

- [ ] Create the upload key once. Back up the file and passwords in two places.

```powershell
keytool -genkey -v -keystore apps/mobile/android/upload-keystore.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload
```

- [ ] Copy `android/key.properties.example` to `android/key.properties` and fill it. Set `storeFile=upload-keystore.jks` (the path is read from `apps/mobile/android`, so the example's `../` would miss this file). Git already ignores both files.
- [ ] Build:

```powershell
cd apps/mobile; flutter build appbundle --release --dart-define=API_BASE_URL=https://api.sargow.in/api/v1
```

- [ ] Upload to a Play closed test. Raise the number after `+` in `pubspec.yaml` for every upload.
- [ ] Decide with Play's rules whether digital content may be sold through Razorpay inside the app or needs Play Billing.

### Task 9: Backups and a tested restore

**Files:**
- Create: `.github/workflows/db-backup.yml`
- Modify: `infra/DEPLOY.md` (restore steps)

**Interfaces:**
- Consumes GitHub secrets: `DO_API_TOKEN`, `DO_DB_ID`, `BACKUP_DATABASE_URL`, `BACKUP_PASSPHRASE`, `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`.

- [ ] Workflow runs daily at `30 20 * * *` (02:00 IST) and on demand. Steps: add the runner's IP to the database trusted sources (`doctl databases firewalls append`); `pg_dump --format=custom` using the `postgres` Docker image of the **same major version** as the cluster; encrypt with `gpg --symmetric --cipher-algo AES256`; upload to `sargow-backups` as `db/YYYY-MM-DD.dump.gpg`; remove the IP in a step with `if: always()`. Fail if the dump is under 10 KB.
- [ ] Add the secrets. Keep a copy of `BACKUP_PASSPHRASE` outside GitHub: without it the backups are useless.
- [ ] Run it by hand. Expected: green, and the file is in R2.
- [ ] **Restore drill:** download, decrypt, and `pg_restore` into a new empty local database. Expected: tables and your admin user are there. Never restore over production. Delete the decrypted file afterwards.
- [ ] GitHub emails you on failure; confirm that notification is on. Repeat the drill monthly.

Two safety nets: DigitalOcean's 7-day rewind (restores into a new cluster) for recent mistakes, and your R2 copy for account or billing disasters.

### Task 10: Watching and load test

- [ ] Uptime check every few minutes on `https://api.sargow.in/api/v1/health/ready`, alerting your email and phone.
- [ ] DigitalOcean alerts: deploy failed; API memory above 80%; database CPU, memory and disk above 80%.
- [ ] `health/ready` shows `database: true`, `redis: "optional_disabled"`, payments and FCM configured.
- [ ] Next morning, logs show the 00:10 IST day close ran; the previous evening shows the 21:00 IST parent cards.
- [ ] Send the public waitlist more than 5 requests a minute from one network; a second network must still work. If not, raise `TRUST_PROXY`.
- [ ] Load test with k6 before real users, with test accounts: normal use, ramp, and everyone submitting a quiz at once. Targets: errors under 1%, read p95 under 500 ms, submit p95 under 2 s, no lost submissions, no Prisma `P2024`. Write the real user numbers into `docs/production-checklist.md`; they replace all earlier guesses.
- [ ] Note: error tracking (Sentry) is not in the code. It is the first thing to add after this plan.

### Task 11: Go-live gate

- [ ] Every item in `docs/production-checklist.md` ticked or knowingly postponed.
- [ ] Razorpay **live** key, secret and webhook set. One real small payment, then refunded.
- [ ] `ALLOW_PAYMENT_STUB=false`, `ALLOW_FCM_STUB=false`.
- [ ] Test accounts and test content removed.
- [ ] Last night's backup exists and a restore drill passed this month.
- [ ] You know how to roll back: DigitalOcean → app → Deployments → previous → Rollback.

---

## Running it after launch

| When | Do |
|---|---|
| Daily | read alerts; check the backup went green |
| Weekly | look at memory, database size, Brevo daily count |
| Monthly | restore drill; check the bill |
| Each release | `npm run verify`, push, deploy, check `health/ready`. Avoid exam-time and evening peaks |

### If something breaks

| Problem | First move |
|---|---|
| API down after a release | roll back |
| API down, no release | read runtime logs; check database status and billing |
| Data deleted by mistake | stop the damage, then rewind into a **new** cluster and copy back what is needed |
| Secret leaked | replace it at the provider and in DigitalOcean; changing JWT secrets signs everyone out |

### When to grow

| Sign | Change | Extra per month |
|---|---|---|
| Memory above 80% or slow screens | bigger API instance | price at the time |
| Database CPU high or "too many connections" | bigger database | price at the time |
| Announcements or reports slow | add Valkey and a worker, `QUEUE_ENABLED=true`, timed jobs on the worker only | about $20–27 |
| Downtime costs money | database standby node, second API instance (needs Redis first) | price at the time |
