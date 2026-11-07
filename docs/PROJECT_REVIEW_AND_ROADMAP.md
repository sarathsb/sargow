# Vidhyamithru — Architecture Review, Feature Inventory & Roadmap

> **Update (2026-11-03):** the product direction is now a single unified app (school + exams + institute CRM). The phased plan in §5 is replaced by `docs/UNIFIED_APP_PLAN.md`. The findings in §2–§3 still apply.

**Date:** 2026-11-03 · **Reviewer stance:** Senior solution architect · **Method:** read the code, ran the test suite and builds, checked the claims in `docs/PRODUCTION_READINESS_AUDIT.md`.

---

## 1. Executive summary

| Area | Verdict |
|---|---|
| Backend (NestJS API) | **Strong.** It's well layered and security-conscious, has 42 test suites (183 tests) and builds cleanly. |
| Database (Prisma/Postgres) | **Rich, maybe too rich for an MVP:** about 100 models and 40 enums in one 2,100-line schema |
| Admin (React) | **Works but is shallow.** It builds, but many pages are one big file, it leans on mock data and has no tests. |
| Mobile (Flutter) | **Good shell.** The quiz flow is real and `flutter analyze` is clean, but many screens still have demo fallbacks and there's no real push or payment SDK. |
| Content (the actual product) | **Almost empty.** The seed has 1 exam (Kerala PSC LDC), 1 subject and 1 topic. |
| Ops / release | **Not ready.** Nothing is committed to git, the Android release build is missing the INTERNET permission, there's no signing setup and no backups or monitoring. |

**What it's really like right now:** the engineering is better than most early-stage EdTech code, but it was built *wide*, not *deep*. The AI agent built two products at once:

1. **A learner app for exam prep** (B2C: Kerala PSC quizzes, mock tests, study material, premium plans).
2. **An institute ERP/LMS** (B2B: organizations, branches, batches, students, staff, parents, attendance, fees, timetable, assignments, reports).

Either one is a startup on its own. Today neither is finished enough to put in front of a paying user. **My main recommendation is to pick one to launch first (I'd pick B2C Kerala PSC prep), freeze the other, and spend the next 6–8 weeks on content and finishing the core learner loop.**

---

## 2. What exists today (verified)

### 2.1 Repository layout

```
apps/api      NestJS 11 + Prisma 6 + PostgreSQL, BullMQ/Redis workers, Swagger at /docs
apps/admin    React 19 + Vite 8 + react-router 7 (CMS + institute console)
apps/mobile   Flutter (Riverpod 2, go_router 16, Dio, secure storage)
packages/shared  Shared TS constants (NOT imported by any app yet)
infra/        docker-compose (postgres, redis, mailpit, api, worker), Dockerfile.api, DEPLOY.md
docs/         ~18 domain docs + a 1,280-line production-readiness audit
.github/      CI: API test+build, admin build, flutter analyze
```

### 2.2 Health check I ran

| Check | Result |
|---|---|
| `npm run test:api` | ✅ 42 suites, 183 tests passed |
| `npm run build:api` | ✅ |
| `npm run build:admin` | ✅ (413 KB JS, 116 KB gzipped) |
| `flutter analyze` | ✅ No issues |
| `test/app.e2e-spec.ts` | ⚠️ Default Nest scaffold that tests `GET /`, a route that doesn't exist. It's useless as written. |
| Git | ❌ **No commits at all.** Everything is untracked on `master`, while CI and docs expect `main`. |

### 2.3 Feature inventory

Status legend: ✅ real end-to-end · 🟡 partial, or real API with weak UI or tests · 🔴 stub, demo-only or missing

#### Learner (B2C exam prep)
| Feature | API | Admin | Mobile | Notes |
|---|---|---|---|---|
| Register / login / refresh / logout | ✅ | ✅ | ✅ | bcrypt(12), rotating refresh with CAS revoke, session check in JWT strategy |
| OTP login | 🔴 | – | 🔴 | No SMS/email provider; returns 503 in prod |
| Password reset / change | 🔴 | 🔴 | 🔴 | Missing entirely |
| Exam taxonomy (Exam → Subject → Topic) | ✅ | ✅ | 🟡 | Localized `{en, ml}` JSON fields |
| Question bank + review workflow | ✅ | ✅ | – | DRAFT→REVIEW→APPROVED→PUBLISHED→ARCHIVED. Types: MCQ, multi-correct, T/F, match, assertion-reason |
| Daily quiz (server-scored) | ✅ | ✅ | ✅ | Strongest flow: intro → player → result → review |
| Mock tests (timed, negative marking) | ✅ | 🟡 | 🟡 | Player exists; demo paths remain |
| Study materials + versions + downloads | ✅ | ✅ | 🟡 | |
| Blogs / current affairs | ✅ | ✅ | ✅ | |
| Bookmarks | ✅ | – | 🟡 | |
| Progress, streaks, XP, topic mastery | ✅ | – | 🟡 | |
| Leaderboards (scheduled compute) | ✅ | 🟡 | ✅ | Weak protection against cheating |
| Study planner | ✅ | – | 🟡 | |
| Unified search (published content) | ✅ | – | 🟡 | Postgres-based |
| Subscriptions / premium / entitlements | ✅ | 🟡 | 🔴 | Mobile has no Razorpay SDK, so checkout can't finish |
| Coupons (atomic redemption) | ✅ | ✅ | – | |
| Push notifications | 🔴 | – | 🔴 | FCM legacy API + stub; no `firebase_messaging` |
| Notifications inbox | ✅ | ✅ | ✅ | |
| Malayalam UI | 🟡 | – | 🟡 | Only some strings are translated |

#### Institute (B2B ERP/LMS), multi-tenant via `X-Organization-Id`
| Feature | API | Admin | Mobile |
|---|---|---|---|
| Organizations, branches, academic years, memberships | ✅ | ✅ | 🟡 |
| Courses, batches, students, staff, parent links | ✅ | ✅ | 🟡 |
| Learning materials (targeted), assignments, grading | ✅ | ✅ | 🟡 |
| Scheduled assessments (reuse the quiz engine) | ✅ | ✅ | ✅ |
| Attendance | ✅ | ✅ | ✅ |
| Fees: plans, installments, discounts, receipts, refunds, Razorpay | ✅ (stub without keys) | ✅ | ✅ |
| Timetable (branch-scoped) | ✅ | 🟡 | ✅ |
| Announcements + reminders (cron / BullMQ) | ✅ | ✅ | ✅ |
| Reports, dashboard, CSV export | ✅ | ✅ | – |
| Parent portal | ✅ | 🟡 | ✅ |

#### Platform / growth / ops
RBAC with permissions (platform + tenant), audit log, feature flags, analytics event ingest, banners, affiliates, marketing campaigns, support tickets, content reviews, admin users/roles API, health/readiness checks, local and S3 storage drivers (S3 fails closed), production config guard that refuses to boot with placeholder secrets or missing Razorpay/Redis.

---

## 3. Architecture review

### 3.1 What's done well (keep these)
1. **A modular monolith is the right call.** The domain modules are cleanly separated and `docs/architecture.md` explicitly forbids early microservices. Good.
2. **Fail-closed production config** (`apps/api/src/config/production-config.ts`). It refuses placeholder JWT secrets, missing Razorpay keys and missing Redis. Most teams forget this.
3. **Tenant isolation is taken seriously.** `TenantGuard` checks the path org id against the header, scope is resolved on the server, branch-level `where` filters are applied at the Prisma level, and there are dedicated IDOR/BOLA test suites.
4. **Scoring, payment verification and entitlements happen on the server only.** Payment webhooks check the captured amount, and coupon redemption is atomic.
5. **Localized JSON fields** (`{en, ml}`). Adding Hindi or Tamil later is cheap.
6. **Global guards:** throttler, JWT, a response envelope and an exception filter. Validation uses `whitelist + forbidNonWhitelisted`.
7. **Content review workflow**, which matters for exam accuracy and trust.

### 3.2 Problems and risks (ranked)

#### 🔴 Critical: fix this week
| # | Issue | Why it matters | Fix |
|---|---|---|---|
| C1 | **No git history.** All files are untracked. | One bad AI edit or disk failure loses everything, and you can't review what changed. | Rename the branch to `main`, make an initial commit, push to a private GitHub repo. |
| C2 | **Android main manifest has no `INTERNET` permission.** | Release APK/AAB builds **can't reach the API**. Debug builds work because the debug manifest adds it, which hides the bug. | Add `<uses-permission android:name="android.permission.INTERNET"/>` to `android/app/src/main/AndroidManifest.xml`. |
| C3 | **Release build signs with debug keys** and `applicationId` is `com.vidhyamithru.vidhyamithru_mobile`. | Play Store will reject it, and the package id is permanent once published. | Choose your final id now (e.g. `com.vidhyamithru.app`), add a keystore with `key.properties` (gitignored), set the app label to "Vidhyamithru". |
| C4 | ~~`gradle-wrapper.jar`, `gradlew`, `gradlew.bat` are gitignored.~~ | **Correction (2026-11-07): not a problem.** This is Flutter's standard template; the tool regenerates these files. | None needed. |
| C5 | **Content is nearly empty** (1 exam / 1 subject / 1 topic in the seed). | The product's value *is* the questions. No content, no users. | See Phase 1 of the roadmap: content pipeline and bulk import. |

#### 🟠 High
| # | Issue | Fix |
|---|---|---|
| H1 | **Scope creep: B2C and B2B built in parallel.** About 60% of the schema serves institutes, with no paying institute yet. | Feature-flag the institute module off for launch and concentrate on B2C. Turn it back on once you have a pilot institute. |
| H2 | No **password reset / OTP delivery**. Users will get locked out. | Add an email provider (Resend, SES or Brevo) and an SMS/WhatsApp OTP provider (MSG91 / 2Factor are India-friendly). Add a `password-reset` flow. |
| H3 | **Mobile payments can't finish**: no `razorpay_flutter` and no Play Billing. | Integrate `razorpay_flutter`. Note: Google Play policy requires Play Billing for digital content bought *inside* the app. Decide on web checkout vs Play Billing early, because it affects pricing. |
| H4 | **Push is a stub** (legacy FCM key API, which Google has shut down). | Move to the FCM HTTP v1 service account + `firebase_messaging` on mobile. Clean up invalid tokens. |
| H5 | **Admin keeps JWTs in `localStorage`.** | XSS can steal admin tokens. Move the refresh token to an httpOnly cookie, keep the access token in memory, add a strict CSP. |
| H6 | **Throttler is in-memory.** | With more than one API instance, rate limits don't hold. Use `@nest-lab/throttler-storage-redis`. |
| H7 | **Demo/presentation mode ships in the mobile release** (an "Enter demo mode" button, about 20 screens import demo data). | Gate it with `kDebugMode` or a `--dart-define=DEMO=true` flavor, and strip it from production builds. |
| H8 | **No crash reporting / APM / backups.** | Sentry (API + admin + Flutter), daily `pg_dump` to object storage plus a tested restore, uptime monitor on `/health/ready`. |

#### 🟡 Medium (tech debt)
| # | Issue | Fix |
|---|---|---|
| M1 | `apps/admin/src/pages/FeaturePages.tsx` is a 1,600-line file holding 12 pages; `more_screens.dart` is 1,000 lines. | Split into `features/<name>/pages/*`, matching the newer folders. |
| M2 | `@tanstack/react-query` is installed but **never used**; admin does manual `fetch` + `useState` + silent `.catch(() => [])`. | Adopt react-query for caching, retries and loading/error states. Stop swallowing errors. |
| M3 | Admin has **no 401 → refresh** handling, and `res.json()` throws on non-JSON responses. | Centralize this in `lib/api.ts`. |
| M4 | `packages/shared` isn't imported anywhere. | Use it for the API ↔ admin types, or better, generate a typed client from Swagger (`openapi-typescript`) for both admin and Flutter (`openapi-generator` dart-dio). |
| M5 | `nestjs-pino` / `pino-http` are installed but not wired. | Wire them for structured JSON logs with request ids. |
| M6 | Prisma schema is one 2,100-line file. | Prisma supports multi-file schemas (`prismaSchemaFolder`). Split by domain. |
| M7 | Admin and mobile have almost no tests (mobile has 3 test files, admin has none); the e2e is a dead scaffold. | Add Playwright smoke tests for admin and Flutter widget/integration tests for the quiz and payment flows. Replace the e2e with real login → quiz → submit. |
| M8 | CI doesn't lint, doesn't run Flutter tests, and doesn't run migrations against a real Postgres. | Add a Postgres service container plus `prisma migrate deploy`, `flutter test`, and lint. |
| M9 | `docs/` has a lot of overlap (the audit alone is 1,280 lines, written phase by phase). | Keep `architecture.md` and the domain docs, and turn the audit into a short `PRODUCTION_CHECKLIST.md`. |
| M10 | `apps/mobile/pubspec.yaml` requires Dart SDK `^3.12.2`. | Make sure CI's Flutter `stable` matches, or pin the Flutter version in CI. |

### 3.3 Target architecture (12-month view)

```
Flutter app ──┐                     ┌─> PostgreSQL (primary) ─> read replica (later)
Admin (React) ┼─> CDN/WAF ─> NestJS API (2+ instances) ─┼─> Redis (cache, throttle, BullMQ)
Web (Next.js, SEO) ┘                     └─> Worker (BullMQ: notifications, reports, leaderboards, AI jobs)
                                         └─> S3/R2 + CDN (PDFs, images, video)
External: Razorpay · FCM v1 · MSG91/WhatsApp · Resend/SES · Sentry · PostHog · LLM provider (later)
```

Stay a modular monolith. Before you extract anything into a service, add these in order: Redis-backed throttling, a dedicated worker, CDN media, and a read replica.

**Hosting suggestion (cost-friendly, India region):** API and worker on Railway / Render / Fly.io (Mumbai) or a single AWS Lightsail / DigitalOcean (Bangalore) VM with Docker Compose; Neon or Supabase Postgres, or managed RDS; Upstash Redis; Cloudflare R2 + CDN for media.

---

## 4. New feature suggestions

These are grouped by impact on the Kerala PSC learner (your first market).

### 4.1 Must-have for a competitive PSC app
1. **PSC previous-year question papers (PYQ)** with year, exam and post tags. This is the #1 search intent among Kerala PSC aspirants.
2. **Full-length mock exams in the real PSC pattern** (100 Q / 75 min, −⅓ negative marking), with **rank prediction** against all takers.
3. **Daily current affairs** (Malayalam and English) plus a 10-question daily CA quiz, with a weekly/monthly PDF digest.
4. **Fully Malayalam-first UI.** Translate every string and use Malayalam fonts (Noto Sans Malayalam / Manjari).
5. **Exam calendar and notification tracker:** PSC notifications, last dates, hall ticket and exam dates, with reminders.
6. **Offline mode:** download quizzes and PDFs for low-connectivity areas (Drift/Isar cache plus a sync queue for attempts).
7. **Detailed answer explanations** on every question, and **report question error** (you already have the `Report` model).

### 4.2 Retention and engagement
8. **Streak and XP system with daily goals** (the models exist; it needs a UI and push nudges).
9. **Spaced-repetition revision:** automatically resurface questions the user got wrong (SM-2 style) as a "Revise" tab.
10. **Weak-topic analysis:** a topic mastery heatmap with "practice your weakest 3 topics" (`UserTopicProgress` already exists).
11. **Live quiz battles / weekly contests** with leaderboards and prizes. Very sticky for this audience.
12. **WhatsApp integration:** daily question on WhatsApp, OTP over WhatsApp, share result cards (huge in Kerala).
13. **Shareable result and rank cards** (image) for Instagram and WhatsApp as viral growth.

### 4.3 AI features (after content exists)
14. **AI doubt solver:** ask about any question in Malayalam or English and get an explanation grounded in your own material (RAG over the question bank and notes).
15. **AI question generator for content editors:** draft MCQs from a PDF/topic and put them straight into the existing DRAFT → REVIEW workflow (a human approves everything).
16. **Personalized study plan generator** based on exam date, available hours and weak topics, feeding the existing Planner module.
17. **Auto-translation** en ↔ ml for questions, with reviewer approval.

### 4.4 Monetization
18. **Freemium tiers:** free daily quiz plus limited mocks; premium for unlimited mocks, PYQ explanations and AI doubts.
19. **Exam-specific passes** (e.g. "LDC 2027 Pass") instead of only monthly plans.
20. **Referral program** (you already have coupons and affiliates; add referral codes with rewards).
21. **Institute white-label (B2B phase):** coaching centres get their own branded space on the existing multi-tenant backend, priced per student per month. This is where the institute module pays off.

### 4.5 Web presence
22. **SEO website (Next.js):** public blog, current affairs and PYQ pages. Organic search is the cheapest acquisition channel for exam prep. The blog API already exists.

---

## 5. Roadmap

Estimates assume one developer working with an AI assistant. Each phase ends in something you can ship.

### Phase 0: Stabilize the foundation (week 1)
- [ ] `git init` hygiene: rename `master` → `main`, initial commit, push to a private GitHub repo, protect `main`.
- [ ] Fix `.gitignore` so it stops ignoring `gradlew*` and `gradle-wrapper.jar`.
- [ ] Add the Android `INTERNET` permission, final `applicationId`, app label, release keystore config.
- [ ] Gate demo mode out of release builds (mobile + admin).
- [ ] Replace the dead `test/app.e2e-spec.ts` with a real health + login e2e.
- [ ] CI: Postgres service + `prisma migrate deploy` + `flutter test` + lint.
- **Exit:** a green CI on `main`, and a release APK that talks to a staging API.

### Phase 1: Content engine (weeks 2–3) ← most important
- [ ] **Bulk question import** (CSV/Excel → DRAFT) in admin, with validation and a preview (reuse `questions.validation.ts`).
- [ ] Seed the full Kerala PSC taxonomy: LDC, LGS, VEO, Degree-level prelims, Police Constable, Secretariat Assistant. Subjects: GK, Kerala history, Indian polity, geography, science, maths, English, Malayalam, current affairs, IT.
- [ ] PYQ model/tagging (`sourceExam`, `year`, `paperCode`) and a PYQ browse screen.
- [ ] Explanations required before PUBLISHED.
- [ ] Target: **3,000+ reviewed questions, 20 full mocks, 5 years of PYQs** before public launch.
- **Exit:** a content editor can add 200 questions/day without developer help.

### Phase 2: Finish the learner loop (weeks 3–5)
- [ ] Mobile: remove remaining demo fallbacks from every B2C screen (real loading, empty and error states).
- [ ] Full Malayalam translation, Malayalam font, language switch persisted on the server.
- [ ] Mock exam: PSC pattern, section timer, resume after app kill, result with rank/percentile.
- [ ] Wrong-answer revision, weak-topic dashboard, streak UI.
- [ ] Password reset (email) and OTP login (SMS/WhatsApp provider).
- [ ] Offline download of quizzes/PDFs.
- **Exit:** closed beta with 50–100 real aspirants (Telegram/WhatsApp groups).

### Phase 3: Production launch (weeks 5–7)
- [ ] Hosting: staging and prod environments, HTTPS, Cloudflare in front, R2 storage (`STORAGE_DRIVER=s3`), Redis, worker process.
- [ ] Razorpay live keys, webhook verified end to end, and a decision on Play Billing vs web checkout.
- [ ] FCM HTTP v1 + `firebase_messaging`: daily quiz reminder, streak saver.
- [ ] Sentry (all 3 apps), PostHog/Amplitude product analytics, uptime monitor, daily DB backups with a **restore drill**.
- [ ] Admin security: httpOnly refresh cookie, CSP, Redis throttler.
- [ ] Privacy policy, terms, account deletion (a Play Store requirement), DPDP Act 2023 consent screens.
- [ ] Play Store listing (Malayalam + English), internal → closed → production track.
- **Exit:** public Android launch.

### Phase 4: Growth and retention (weeks 8–12)
- [ ] Daily current affairs pipeline and digest PDFs.
- [ ] Weekly live contest + shareable rank cards.
- [ ] Referral codes, exam passes, WhatsApp daily question.
- [ ] Next.js SEO site (blog, CA, PYQ pages).
- [ ] Exam calendar and notification tracker.

### Phase 5: AI layer (months 4–5)
- [ ] AI-assisted question drafting for editors (human-approved).
- [ ] AI doubt solver (RAG over your own content, Malayalam-capable), rate-limited and premium-gated.
- [ ] Personalized study plan generator → Planner.

### Phase 6: Institute (B2B) relaunch (month 6+)
- [ ] Re-enable the institute modules for 1–3 pilot coaching centres.
- [ ] Polish the admin institute console, a teacher mobile view and parent views.
- [ ] Per-student pricing, white-label branding (logo/colours per `Organization`).
- [ ] Expand exams: SSC, Banking (IBPS/SBI), RRB, Kerala TET/SET, placements.

---

## 6. KPIs to track from day 1
- D1 / D7 / D30 retention (target D7 ≥ 25%)
- Daily quizzes completed per DAU
- Mock tests completed per week
- Free → paid conversion (target 2–4%)
- Content: questions published/week, error-report rate
- Crash-free sessions (≥ 99.5%)

---

## 7. Immediate next 5 actions
1. Commit everything to git (C1).
2. Fix the Android release blockers (C2–C4).
3. Build CSV bulk question import (Phase 1). This unblocks content.
4. Decide B2C-first and feature-flag the institute UI off in the mobile app.
5. Recruit 2–3 content contributors (PSC-qualified teachers/rank holders) to fill the question bank.
