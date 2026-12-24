# CLAUDE.md — Sargow

**Brand:** Sargow, tagline "Where Minds Grow Bright" (ml: "മനസ്സുകൾ തെളിയുന്നിടം"; changed from "Learn Today · Lead Tomorrow" on 2026-11-21; strings in `AppStrings.appName`/`tagline`). Formerly Vidhyamithru: the repo folder, local Postgres role/database and Docker container names still use the old name on purpose.
**One** mobile-first learning super-app (KG → PG, competitive exams, skill/language courses, live classes + tutor
marketplace, news/CA/GK/blogs, quizzes + leaderboards, planner/reports, AI tutor) for students, parents and teachers,
plus an **institution CRM that is web-only** (institution admins never log in on mobile).
**Priority: learners first.** The product is the student app (classes → chapters → notes/PYQ/quizzes, practice,
progress, feed, premium). The institute CRM is an add-on feature: build and order student-side work first, keep CRM
screens grouped last in the admin panel, and never let CRM needs reshape the learner flows.
**Specs (read the relevant section, not the whole file):** `docs/product/BRD.md` (scope, BR-xx), `docs/product/SRS.md`
(FR-<MODULE>-NN requirement IDs, NFRs), `docs/architecture/SYSTEM_ARCHITECTURE.md` (modules, flows, ADRs),
`docs/architecture/DATABASE_ARCHITECTURE.md` (target ER model + migration plan §8). Phasing: BRD §13.
Known code issues: `docs/PROJECT_REVIEW_AND_ROADMAP.md` §3. Pitch deck source: `docs/pitch-deck/` (Slides artifact).
**Brand and UI:** colours, type and logo come from `docs/design/brand.md` (v2: navy #071B35, royal blue #1255A5 primary
with white text, sky cyan #16BDE0 highlight with navy text, purple #6A2FB3, ground #F5F7FA; Montserrat + Noto Sans Malayalam;
radius 12 inputs / 16 cards). Layouts still come from `docs/design/project/` (`App-*.dc.html` = mobile screens,
`Admin-*`/`CRM-*` = web, `WF-*` = wireframes); its old navy/marigold tokens are superseded.
Content tree is shared: `ExamCategory`=Board → `Exam`=Track (class/semester/exam/course) → `Subject` → `Topic`=Chapter,
with groups (`education_groups`: KG to PG, COMPETITIVE, SKILL and any added in the admin panel; `Exam.level` is the group code) above it. Don't build a parallel taxonomy. Users under 18 are children under DPDP: parental consent, nickname-only leaderboards, no ad tracking.

## Layout
```
apps/api      NestJS 11 modular monolith, Prisma 6, PostgreSQL, BullMQ/Redis (optional in dev)
  src/modules/<domain>/   controller → service → prisma (no business logic in controllers)
  src/common/             guards (jwt, permissions, tenant), decorators, response interceptor, exception filter
  src/config/production-config.ts   fail-closed prod boot checks: keep them strict
  prisma/schema.prisma    ~100 models; migrations in prisma/migrations; seed.ts
  src/worker.ts           BullMQ worker entry (queues: notifications, reminders, campaigns, reports)
apps/admin    React 19 + Vite + react-router 7 + Tailwind v4/shadcn + TanStack Query/Table. lib/api.ts = fetch wrapper (adds Bearer + X-Organization-Id); console rules: docs/admin-console.md
  src/features/<domain>/{api.ts,pages/}   preferred structure; src/app = shell, src/components/{ui,common} = kit + DataTable
apps/mobile   Flutter: Riverpod, go_router (lib/core/config/app_router.dart), Dio (lib/core/network/api_client.dart); screens, class slugs, live vs demo: docs/mobile-app.md
  lib/features/<feature>/{data,application,presentation}
apps/learner  Learner web app (React 19 + Vite, hash routes, no Tailwind): same API, account and features as the mobile app; keep the two in step. Coverage: apps/learner/README.md
apps/site     Official sargow.in from 1 Jan 2027: static pages rendered by src/render from src/content (en + ml), GSAP only on the home page; replaces apps/website on deploy. docs/official-site.md
apps/website  Public coming-soon site for sargow.in: static Vite + TS, no admin/tenant code, waitlist via VITE_WAITLIST_ENDPOINT; see docs/website.md
packages/shared  TS constants (currently unused)
infra/        docker-compose.yml (postgres, redis, mailpit, api, worker), Dockerfile.api
docs/         domain docs (multi-tenancy, fees, notifications, question-bank, quiz-player, leads, mobile-app, ...)
```

## Commands (run from repo root unless noted)
```
npm install
npm run docker:up            # postgres + redis + mailpit (Docker Desktop must run)
npm run db:setup             # prisma generate + migrate deploy + seed
npm run dev:api              # http://localhost:3000/api/v1  · Swagger http://localhost:3000/docs
npm run dev:admin            # http://localhost:5173
npm run dev:website          # http://localhost:5174 (build:website, test:website: 56 tests)
npm run dev:site             # http://localhost:5176 (build:site, test:site)
npm run dev:learner          # http://localhost:5175 (build:learner; tests: npm test -w @sargow/learner)
npm run test:api             # jest unit specs (*.spec.ts in src/), currently 177 suites / 1259 tests; the queue Redis e2e suite needs Docker running
npm run test:admin           # vitest (apps/admin/src/**/*.test.ts), currently 32 tests; e2e: `npm run e2e -w @sargow/admin` (Playwright, needs API on :3100 + seeded DB)
npm run verify               # test:api + build:api + build:admin + test:admin (run before claiming done)
cd apps/api && npx prisma migrate dev --name <name>   # new migration after schema change (not on the dev DB: see gotchas)
cd apps/mobile && flutter analyze && flutter test   # currently 533 tests
cd apps/mobile && flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1
```
Seeded admin: `admin@sargow.local` / `Admin@12345`, demo institute code `DEMO-INST`.

## API conventions
- Global prefix `api/v1`. Global guards: Throttler + JwtAuthGuard (everything needs auth unless `@Public()`).
- Responses are wrapped by `ResponseInterceptor`: `{ success, data, requestId }`; errors go through `AllExceptionsFilter`.
- Platform authz: `@RequirePermissions('content.publish')`, permission-based, never hardcode role names. SUPER_ADMIN bypasses.
- Online classes and teacher booking: `modules/live-classes` (rules in `live-rules.ts`, overlap blocked by a DB exclusion constraint); see `docs/live-classes.md`.
- Public waitlist (sargow.in early-access form): `modules/waitlist`, `POST /public/waitlist` (public, throttled, no org) + `/admin/waitlist` (`waitlist.read`/`waitlist.manage`); behind a proxy set `TRUST_PROXY` so per-IP throttles see real visitors. See `docs/website.md`.
- Family links, invites and minor/consent rules: `modules/family` (`@RequiresConsent()` / `@AdultOnly()` guards). Daily loop (`/me/roles`, `/me/today`, study log, parent/teacher Today, nudges, nightly jobs, `POST /admin/daily-loop/run`): `modules/daily-loop`. Both in `docs/family-and-daily-loop.md`. Take advisory locks with `$executeRaw`, never `$queryRaw` (returns `void`, which Prisma cannot read).
- Super admin cross-institute reads live in `modules/admin/admin-institutes.*` (`/admin/institutes/*`, permission `organization.read`); the panel's All institutes page is `features/platform`, and one-institute pages sit behind `InstituteRoute`.
- Tenant routes: `@Controller('organizations/:orgId/...')` + `@UseGuards(TenantGuard)` + `@RequireTenant()` +
  `@RequireOrgPermissions(...)`; call `assertPathOrg(orgId, tenant)` in each handler; get context via `@CurrentTenant()`.
  Client sends header `X-Organization-Id`. Branch/batch scope comes from server-side `TenantContext.scope`; filter in the Prisma `where` (helpers in `modules/organizations/tenant-scope.ts`), never in memory.
- Out-of-scope resources return **404** (anti-enumeration), wrong org returns 403, unauthenticated returns 401.
- Refund, role and export routes need `@RequireReauth()`; login lockout, sessions, settings and maintenance mode are in `docs/security.md`.
- DTOs use class-validator; ValidationPipe is `whitelist + forbidNonWhitelisted`, so every accepted field must be in the DTO.
- Localized text is JSON `{ "en": "...", "ml": "..." }`.
- Content lifecycle: `DRAFT → REVIEW → APPROVED → PUBLISHED → ARCHIVED`; learners only ever see PUBLISHED.
- Scoring (`modules/quizzes/scoring.ts`), payment verification, entitlements: **server-side only**.
- External integrations (Razorpay, FCM, S3, OTP) have dev stubs but must **fail closed in production**. Don't add silent fallbacks.
- Any new tenant endpoint needs an IDOR/isolation spec (see `organizations/*.idor*.spec.ts`, `common/testing/tenant-idor.harness.ts`).

## Admin / Mobile conventions
- Demo mode is mobile only (`core/demo`, explicit opt-in); the admin panel has none. Never fall back to mock data when an API call fails; show an error state.
- Mobile release builds require an HTTPS `API_BASE_URL` (enforced in `app_config.dart`).
- Strings: `lib/core/i18n/app_strings.dart` (en + ml). Add both languages for new UI.

## Known gotchas
- The dev DB role cannot create a shadow database, so `prisma migrate dev` fails. Write the SQL with `npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --script > prisma/migrations/<YYYYMMDDHHMMSS>_<name>/migration.sql` (timestamp later than the newest folder), then `npx prisma migrate deploy` and `npx prisma generate`. Never reset the dev DB.
- The branch is `master`; remote `origin` = github.com/sarathsb/sargow (private, pushed as sarathsb; Render deploys from it). Commit and push only when the user asks.
- `apps/mobile/android/.gitignore` ignores `gradlew*` and `gradle-wrapper.jar` on purpose (Flutter's template; the tool regenerates them).
- Android release signing reads `android/key.properties` (see `.example`) and falls back to debug keys, which Play Store rejects.
- If Gradle fails with `Unable to establish loopback connection`, set `JAVA_TOOL_OPTIONS=-Djdk.net.unixdomain.tmpdir=<a short writable folder>` (seen in Claude Code sessions).
- Demo mode is hidden in release builds unless built with `--dart-define=ALLOW_DEMO=true`.
- Admin: pages use TanStack Query and the shared DataTable/kit (see docs/admin-console.md).
- Nest build output is `dist/src/main.js` / `dist/src/worker.js`.
- After changing permissions or roles in seed: `cd apps/api && npx prisma migrate deploy && npx prisma db seed`.

## Working rules for Claude
- Keep changes small and module-local. Don't introduce microservices, Elasticsearch or new infra without a measured need.
- Before finishing API work: `npm run test:api` and `npm run build:api`. For mobile: `flutter analyze`.
- Update the matching `docs/<domain>.md` when behaviour changes. Don't extend `PRODUCTION_READINESS_AUDIT.md` (it's historical).
- Don't read the whole `schema.prisma` or the audit doc. Grep for the model or section you need.
