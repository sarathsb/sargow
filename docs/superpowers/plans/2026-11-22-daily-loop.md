# Daily Loop Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the teacher → student → parent daily loop: family link with parental consent, a per-day study log, student Today, parent home with an evening push, and a mobile teacher Today with quick quizzes.

**Architecture:** Two new API modules: `modules/family` (platform-level links, invites, consent, minor rules) and `modules/daily-loop` (study log, Today views, teacher views, jobs). Every finish event writes one `DailyStudyLog` row per student per IST day, inside the same transaction that already updates streak and topic progress (`progress/learner-tracking.ts`). Flutter gets role-aware homes driven by `GET /me/roles`.

**Tech Stack:** NestJS 11, Prisma 6, PostgreSQL, `@nestjs/schedule`, BullMQ (optional in dev), FCM HTTP v1 (`google-auth-library`), Flutter + Riverpod + go_router + Dio, `firebase_core` + `firebase_messaging`, static Vite website on Cloudflare Workers.

**Spec:** `docs/superpowers/specs/2026-11-22-daily-loop-design.md`

## Global Constraints

- Study day = IST calendar day; always use `studyDay()` from `apps/api/src/modules/progress/learner-tracking.ts`. Never compute day boundaries elsewhere.
- One streak writer: `recordAttemptTracking` / a new `recordStudyEvent` in `learner-tracking.ts`. Reading-time heartbeats never move the streak.
- Parent read without an `ACTIVE` `FamilyLink` → **404**. Out-of-scope tenant resource → 404, wrong org → 403.
- Every new tenant endpoint gets an IDOR spec using `common/testing/tenant-idor.harness.ts`.
- No push between 22:00 and 07:00 IST. At most one nudge per task per student per IST day.
- Under-18 = `birthYear` unknown or `currentYear - birthYear < 18`. Under-18 without `parentalConsentAt` is in **limited mode**: no leaderboards, no purchases, no public display. Under-18 never buys in their own app.
- Consent version placeholder: `2026-11-draft`. Invite: 8 chars from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`, expires in 7 days, max 3 open per student, max 4 active parents per student.
- Quick quiz: default 10 questions, PUBLISHED only, fewer than 5 available → 422 `Not enough published questions in this chapter`.
- Stuck = latest submitted attempt score < 40%, or started and not submitted. Homework is never "stuck".
- FCM fails closed in production (`production-config.ts`); dev stub stays.
- Mobile: en + ml strings in `lib/core/i18n/app_strings.dart` for all new UI; error states, never mock fallback.
- Android only. Day boundary IST for parents abroad too.
- Commit only when the user says so (CLAUDE.md). "Commit" steps below mean: stage and leave a ready message; ask the user before running `git commit`.

## Review Focus

1. **A retried or double-tapped submit** must not double-count `DailyStudyLog` (same transaction as the attempt claim) — test in Task 6.
2. **Submits at 23:59 vs 00:01 IST** land on different days, and a UTC-midnight server does not shift them — test in Task 6.
3. **An invite code used twice, expired, or used by the student themself** is refused — test in Task 4.
4. **A teacher of batch A asking for batch B in the same org** gets 404, not data — test in Task 9.
5. **A parent with two children, one link revoked,** sees only the remaining child in `/me/roles`, the evening push and child endpoints — test in Tasks 4 and 10.

---

### Task 1: FCM HTTP v1 on the API

**Files:**
- Modify: `apps/api/src/modules/notifications/fcm.client.ts`
- Modify: `apps/api/src/config/production-config.ts:70-85`
- Modify: `apps/api/.env.example` (add `FCM_PROJECT_ID`, `FCM_SERVICE_ACCOUNT_JSON`; remove `FCM_SERVER_KEY`)
- Test: `apps/api/src/modules/notifications/fcm.client.spec.ts`

**Interfaces:**
- Produces: `FcmClient.sendToTokens({ tokens, title, body, data? }): Promise<FcmSendResult>` (unchanged shape); `FcmClient.isConfigured(): boolean` now true when both `FCM_PROJECT_ID` and `FCM_SERVICE_ACCOUNT_JSON` are set.

- [ ] **Step 1: Write failing tests** in `fcm.client.spec.ts`: `posts to https://fcm.googleapis.com/v1/projects/<id>/messages:send with Bearer token` (mock `fetch` and the token getter; assert URL, `Authorization: Bearer test-token`, body `{ message: { token, notification: { title, body }, data } }`); `marks token inactive candidates on 404 UNREGISTERED` (result `failureCount: 1`, returns `invalidTokens: ['t1']`); `stays stub when unconfigured and ALLOW_FCM_STUB != false`.
- [ ] **Step 2: Run** `npm run test:api -- fcm.client` → FAIL.
- [ ] **Step 3: Implement.** Add `google-auth-library` to `apps/api`. Token from `GoogleAuth({ credentials: JSON.parse(FCM_SERVICE_ACCOUNT_JSON), scopes: ['https://www.googleapis.com/auth/firebase.messaging'] })`, cached until 60 s before expiry. Add `invalidTokens: string[]` to `FcmSendResult`; `NotificationsService` sets `DeviceToken.isActive = false` for them. In `production-config.ts`, missing FCM config in production with `ALLOW_FCM_STUB=false` fails boot.
- [ ] **Step 4: Run** `npm run test:api -- fcm.client notifications` → PASS.
- [ ] **Step 5: Commit** `feat(push): move FCM to HTTP v1`.

### Task 2: Firebase messaging in the app

**Files:**
- Modify: `apps/mobile/pubspec.yaml` (`firebase_core`, `firebase_messaging`)
- Modify: `apps/mobile/lib/core/push/push_token.dart`, `apps/mobile/lib/main.dart`
- Create: `apps/mobile/lib/core/push/push_router.dart`
- Modify: `apps/mobile/android/app/build.gradle*`, `android/settings.gradle*` (google-services plugin); `android/app/google-services.json` is **user-supplied** and git-ignored
- Test: `apps/mobile/test/core/push_router_test.dart`

**Interfaces:**
- Produces: `PushToken.resolveFcmToken(): Future<String?>` returns `FirebaseMessaging.instance.getToken()` when Firebase initialised, else the `FCM_TOKEN` define, else null. `String? pushRouteFor(Map<String, dynamic> data)` maps `data.route` (allowed prefixes: `/home`, `/today`, `/family`, `/parent`, `/teach-today`, `/quiz/`) to a go_router location; anything else → null.

- [ ] **Step 1: Write failing test** `pushRouteFor returns route for allowed prefixes and null for others` (`{'route': '/parent/child/abc'}` → `/parent/child/abc`; `{'route': 'https://evil'}` → null; `{}` → null).
- [ ] **Step 2: Run** `cd apps/mobile && flutter test test/core/push_router_test.dart` → FAIL.
- [ ] **Step 3: Implement** `pushRouteFor`; in `main.dart` call `Firebase.initializeApp()` inside try/catch (missing `google-services.json` in dev must not crash), request notification permission after login, register token through the existing device-token call, and route on `onMessageOpenedApp` / `getInitialMessage` via `pushRouteFor`.
- [ ] **Step 4: Run** `flutter analyze && flutter test` → PASS.
- [ ] **Step 5: Commit** `feat(mobile): firebase messaging and push deep links`.

### Task 3: Schema — family, consent, study log, course syllabus

**Files:**
- Modify: `apps/api/prisma/schema.prisma` (User, Course, new models/enums)
- Create: `apps/api/prisma/migrations/<ts>_daily_loop/migration.sql` (via `npx prisma migrate dev --name daily_loop`, then append backfill SQL)
- Modify: `apps/api/prisma/seed.ts` (a parent user `parent@sargow.local` / `Parent@12345` actively linked with consent to the seeded student; seeded course gets `examId`)

**Interfaces:**
- Produces (Prisma): `FamilyLink`, `FamilyInvite`, `DailyStudyLog` exactly as in the spec's Data section; enums `FamilyLinkStatus { PENDING ACTIVE REVOKED }`, `FamilyLinkSource { INVITE CENTRE }`; `User.parentalConsentAt DateTime?`, `User.parentalConsentByUserId String? @db.Uuid`; `Course.examId String? @db.Uuid` with relation to `Exam` (onDelete SetNull); `DailyStudyLog.topicIds String[]`, `weakTopicIds String[]`.

- [ ] **Step 1: Edit schema** with the models above; `@@unique([userId, date])` on `DailyStudyLog`, `@@unique([parentUserId, studentUserId])` on `FamilyLink`.
- [ ] **Step 2: Generate migration** `cd apps/api && npx prisma migrate dev --name daily_loop`. Append backfill: insert one `family_links` row per distinct `(parent_user_id, student_profiles.user_id)` from `parent_student_links` where status ACTIVE, `source='CENTRE'`, `status='ACTIVE'`, `source_organization_id` = link org, `consent_at` NULL, `ON CONFLICT DO NOTHING`.
- [ ] **Step 3: Verify** `npx prisma migrate reset --force` (dev DB) runs migrations + seed cleanly; `psql` count of `family_links` ≥ 1.
- [ ] **Step 4: Run** `npm run build:api` → PASS.
- [ ] **Step 5: Commit** `feat(db): family links, study log, course syllabus`.

### Task 4: Family module — invites, links, consent

**Files:**
- Create: `apps/api/src/modules/family/{family.module.ts,family.controller.ts,family.service.ts,family-access.ts,dto.ts,invite-code.ts}`
- Modify: `apps/api/src/app.module.ts`; `apps/api/src/modules/people/parents.service.ts:64-110` (upsert `FamilyLink` source CENTRE inside the same transaction)
- Test: `apps/api/src/modules/family/family.service.spec.ts`, `family-access.spec.ts`

**Interfaces:**
- Consumes: Task 3 models.
- Produces:
  - `generateInviteCode(): string` (8 chars, alphabet in Global Constraints, `crypto.randomInt`).
  - `FamilyService.createInvite(studentUserId): Promise<{ id, code, url, expiresAt }>` with `url = https://sargow.in/join/<code>`.
  - `FamilyService.previewInvite(code): Promise<{ childDisplayName, className | null }>`.
  - `FamilyService.acceptInvite(parentUserId, code, consentVersion): Promise<FamilyLink>`.
  - `FamilyService.confirmLink(parentUserId, linkId, consentVersion)`, `revokeLink(userId, linkId)`, `listLinks(userId)`, `listInvites(studentUserId)`, `deleteInvite(studentUserId, id)`.
  - `assertActiveParentOf(prisma, parentUserId, studentUserId): Promise<void>` in `family-access.ts` — throws `NotFoundException` unless an `ACTIVE` link exists.
  - Routes (all authenticated, platform-level): `POST /family/invites`, `GET /family/invites`, `DELETE /family/invites/:id`, `POST /family/invites/:code/preview` (throttle 10/min), `POST /family/invites/:code/accept`, `GET /family/links`, `DELETE /family/links/:id`, `POST /family/links/:id/confirm`.

- [ ] **Step 1: Write failing tests:** `acceptInvite creates ACTIVE link with consentAt and sets child parentalConsentAt when empty`; `acceptInvite rejects expired code` (410 Gone); `rejects already used code` (410); `rejects student accepting own code` (400); `rejects 5th active parent` (409); `createInvite rejects 4th open invite` (409); `confirmLink sets consent on CENTRE link only for that parent` (other parent → 404); `revokeLink by either side sets REVOKED and revokedAt`; `assertActiveParentOf throws 404 for REVOKED and for PENDING`; `ParentsService.link upserts FamilyLink source CENTRE without consent`.
- [ ] **Step 2: Run** `npm run test:api -- family parents` → FAIL.
- [ ] **Step 3: Implement** service + controller (controller thin; DTOs with class-validator, `consentVersion` `@IsString() @MaxLength(40)`). Accept runs in one transaction with `SELECT ... FOR UPDATE` on the invite row. Notify the student "<parent name> joined" via `NotificationsService`.
- [ ] **Step 4: Run** `npm run test:api -- family parents` → PASS.
- [ ] **Step 5: Commit** `feat(family): invite, accept and consent`.

### Task 5: Minor rules, limited mode, roles

**Files:**
- Create: `apps/api/src/modules/family/minor-rules.ts`, `apps/api/src/common/guards/consented-or-adult.guard.ts`, `apps/api/src/common/decorators/requires-consent.decorator.ts`
- Create: `apps/api/src/modules/daily-loop/roles.controller.ts` (or in `users` if `/me` lives there — follow existing `/me` routing)
- Modify: leaderboard controllers (`modules/leaderboards/*.controller.ts`), purchase/checkout endpoints in `modules/payments` and `modules/subscriptions`
- Test: `minor-rules.spec.ts`, `consented-or-adult.guard.spec.ts`, `roles.spec.ts`

**Interfaces:**
- Produces:
  - `isMinor(birthYear: number | null, now?: Date): boolean`; `isLimited(user: { birthYear, parentalConsentAt }, now?): boolean`; `canPurchase(user, now?): boolean` (false for any minor).
  - `@RequiresConsent()` decorator + `ConsentedOrAdultGuard` → 403 `{ code: 'PARENTAL_CONSENT_REQUIRED' }` when limited; purchase endpoints use `@AdultOnly()` → 403 `{ code: 'MINOR_PURCHASE_BLOCKED' }`.
  - `GET /me/roles` → `{ student: boolean, needsBirthYear: boolean, limited: boolean, parentOf: { studentUserId, displayName, className | null }[], teacherIn: { orgId, orgName, batches: { id, name }[] }[] }`.

- [ ] **Step 1: Write failing tests:** `isMinor true for null birthYear`; `isMinor false at exactly 18 by year`; `isLimited false once parentalConsentAt set`; `guard blocks limited user on leaderboard route with PARENTAL_CONSENT_REQUIRED`; `adult with null consent passes`; `purchase blocked for consented minor`; `roles lists only ACTIVE links and TEACHER memberships with their batches`; `needsBirthYear true when birthYear null`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement**; teacher batches come from the staff profile's batch assignments (`BatchAssignmentStatus.ACTIVE`).
- [ ] **Step 4: Run** `npm run test:api` → PASS.
- [ ] **Step 5: Commit** `feat(family): limited mode and /me/roles`.

### Task 6: Daily study log writes

**Files:**
- Modify: `apps/api/src/modules/progress/learner-tracking.ts` (call log write inside `recordAttemptTracking`; add `recordStudyEvent`)
- Create: `apps/api/src/modules/daily-loop/study-log.ts` (pure tx helpers), `daily-loop.module.ts`, `study-time.controller.ts`
- Modify: `apps/api/src/modules/lms/assignments.service.ts:225+` (call `recordStudyEvent` in the submit transaction), `apps/api/src/app.module.ts`
- Test: `apps/api/src/modules/daily-loop/study-log.spec.ts`, extend `progress/learner-tracking.spec.ts`

**Interfaces:**
- Produces:
  - `upsertDailyLog(tx, { userId, at: Date, activeSeconds?, quizzesDone?, questionsAnswered?, correctCount?, topicIds?, weakTopicIds?, tasksDone? }): Promise<void>` — increments counters, unions arrays, sets `lastActivityAt`.
  - `recordStudyEvent(tx, { userId, submittedAt, kind: 'HOMEWORK' })` — advances streak via `nextStreak` and calls `upsertDailyLog` with `tasksDone: 1`.
  - `recordAttemptTracking` additionally writes `quizzesDone: 1`, answered/correct counts, `topicIds`, `weakTopicIds` (topics with accuracy < 50% in this attempt), `activeSeconds: timeTakenSec`, and `tasksDone: 1` when the attempt has a `scheduledAssessmentId` (add optional `scheduledAssessmentId?: string` to its input; callers pass it).
  - `POST /me/study-time { seconds: 1..60, topicId?: uuid }` → `{ activeSecondsToday }`; capped so the day's `activeSeconds` never exceeds 21600; never touches the streak.

- [ ] **Step 1: Write failing tests:** `quiz submit increments quizzesDone and counts once on retried submit` (call submit twice with same attempt → `quizzesDone === 1`); `submit at 2026-12-01T18:29:00Z and 18:31:00Z land on IST days 12-01 and 12-02`; `weakTopicIds includes topic with 1/3 correct`; `homework submit advances streak and tasksDone`; `heartbeat caps at 21600 and leaves streak unchanged`; `heartbeat rejects seconds 61` (400).
- [ ] **Step 2: Run** `npm run test:api -- study-log learner-tracking` → FAIL.
- [ ] **Step 3: Implement.** The daily-log upsert uses `INSERT ... ON CONFLICT (user_id, date) DO UPDATE` via `$executeRaw` so concurrent submits don't race; arrays merged with `array(SELECT DISTINCT unnest(a || b))`.
- [ ] **Step 4: Run** `npm run test:api` → PASS.
- [ ] **Step 5: Commit** `feat(daily-loop): write daily study log on every finish`.

### Task 7: Student Today and parent child views

**Files:**
- Create: `apps/api/src/modules/daily-loop/{today.service.ts,today.controller.ts,parent-view.controller.ts,today-tasks.ts}`
- Test: `today.service.spec.ts`, `parent-view.spec.ts`

**Interfaces:**
- Consumes: `assertActiveParentOf` (Task 4), `studyDay`, `displayStreak`.
- Produces:
  - `type TodayTask = { id, kind: 'TEST' | 'HOMEWORK' | 'PLANNER' | 'SUGGESTED', title, dueAt: string | null, status: 'TODO' | 'IN_PROGRESS' | 'DONE' | 'OVERDUE', route: string, orgId?: string }`.
  - `TodayService.forStudent(userId, now?): Promise<{ date, tasks: TodayTask[], log: DailyLogView, streak: number }>`; writes `tasksDue` onto today's row.
  - `TodayService.weekFor(userId, now?): Promise<DailyLogView[]>` (7 IST days, zero rows for missing days — never invented numbers).
  - Routes: `GET /me/today`; `GET /family/children/:studentUserId/today`; `GET /family/children/:studentUserId/week` (both guarded by `assertActiveParentOf`). Parent today also returns `pendingHomework` and `weakTopics: { id, name }[]`.
  - Tasks = scheduled assessments live today for the student's ACTIVE batch enrollments + PUBLISHED assignments due today or overdue-unsubmitted + planner items scheduled today. When none: one `SUGGESTED` task (10 questions from the last touched topic; else the first topic of an enrolled batch course's `examId` Track; else the first topic of the student's own track) with `route: /quiz/quick?topicId=<id>`.

- [ ] **Step 1: Write failing tests:** `lists live scheduled assessment for enrolled batch only`; `homework due yesterday unsubmitted is OVERDUE`; `suggested task appears only when no other tasks`; `week returns 7 entries with zeros for empty days`; `parent without active link gets 404`; `parent with revoked link to child B but active to child A sees A, 404 for B`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm run test:api` → PASS.
- [ ] **Step 5: Commit** `feat(daily-loop): student today and parent child views`.

### Task 8: Course syllabus and quick quiz

**Files:**
- Modify: `apps/api/src/modules/academic/dto/academic.dto.ts:13` (`examId?: string` on create/update course), academic service validation (exam must exist and be PUBLISHED)
- Modify: `apps/admin/src/features/organizations/pages/PeopleAcademicPage.tsx` + `people-academic-api.ts` (Syllabus select on the course form, options from the content tree API)
- Create: `apps/api/src/modules/institute-exams/quick-quiz.ts`, route in `scheduled-assessments.controller.ts`, DTO
- Create: `GET organizations/:orgId/batches/:batchId/syllabus` (subjects → topics of the batch course's `examId`, or `{ examId: null }`)
- Test: `quick-quiz.spec.ts`, `quick-quiz.idor.spec.ts`, admin vitest for the form field

**Interfaces:**
- Produces: `POST organizations/:orgId/scheduled-assessments/quick { batchId, topicId, questionCount?: 5..20 = 10, dueAt }` → `{ scheduledAssessmentId, quizId, questionCount }`, permission `assessment.create`, scoped to the teacher's batches. `pickQuestions(candidates: string[], recentlySeen: Set<string>, n: number, rng?): string[]` prefers unseen, tops up with seen.

- [ ] **Step 1: Write failing tests:** `pickQuestions prefers unseen then tops up`; `quick quiz uses only PUBLISHED questions of the topic`; `fewer than 5 → 422 with exact message`; `creates ScheduledAssessment starting now ending dueAt for that batch`; `pushes enrolled students`; IDOR: `teacher of org A cannot create for org B batch (403)`, `branch-scoped teacher cannot target other-branch batch (404)`; `course create rejects unknown examId`.
- [ ] **Step 2: Run** `npm run test:api -- quick-quiz academic` and `npm run test:admin` → FAIL.
- [ ] **Step 3: Implement**; recently seen = questions in quizzes of this batch's scheduled assessments created in the last 7 days.
- [ ] **Step 4: Run** `npm run test:api && npm run test:admin` → PASS.
- [ ] **Step 5: Commit** `feat(exams): course syllabus and teacher quick quiz`.

### Task 9: Teacher Today and nudges

**Files:**
- Create: `apps/api/src/modules/daily-loop/{teacher-today.controller.ts,teacher-today.service.ts,nudge.ts}`
- Test: `teacher-today.service.spec.ts`, `teacher-today.idor.spec.ts`

**Interfaces:**
- Produces (tenant routes, `TenantGuard`, `@RequireTenant()`, `assertPathOrg`):
  - `GET organizations/:orgId/teacher-today` → `{ batches: { id, name, tasks: { id, kind, title, dueAt, finished, notStarted, stuck }[] }[] }`, permission `assessment.read`.
  - `GET organizations/:orgId/teacher-today/batches/:batchId` → `{ students: { studentProfileId, name, tasks: { taskId, status: 'DONE'|'NOT_STARTED'|'IN_PROGRESS'|'STUCK'|'OVERDUE', scorePct: number | null }[] }[] }`.
  - `POST organizations/:orgId/teacher-today/nudges { taskId, studentProfileIds?: uuid[] }` → `{ sent, skipped }`; default target = everyone not DONE; dedupe key `nudge:<taskId>:<studentProfileId>:<ISTdate>` (store in `Notification` metadata or a unique row — builder's call, must survive restarts); blocked in quiet hours (409 `QUIET_HOURS`).

- [ ] **Step 1: Write failing tests:** `stuck uses latest submitted attempt < 40%`; `homework never STUCK`; `second nudge same day skipped`; `nudge at 22:30 IST → 409`; IDOR: `batch outside teacher scope → 404`, `other org → 403`, `no auth → 401`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** with scope from `TenantContext.scope` via `modules/organizations/tenant-scope.ts` in the Prisma `where`.
- [ ] **Step 4: Run** `npm run test:api` → PASS.
- [ ] **Step 5: Commit** `feat(daily-loop): teacher today and nudges`.

### Task 10: Evening parent card and day close jobs

**Files:**
- Create: `apps/api/src/modules/daily-loop/{daily-loop.scheduler.ts,parent-card.ts,quiet-hours.ts,daily-loop-admin.controller.ts}`
- Modify: `apps/api/src/worker.ts` comment + `.env.example` (`DAILY_LOOP_CRON_ENABLED`)
- Test: `parent-card.spec.ts`, `quiet-hours.spec.ts`

**Interfaces:**
- Produces:
  - `isQuietHour(now: Date): boolean` (22:00–06:59 IST); reused by Task 9 and `NotificationsService` for non-transactional pushes.
  - `buildParentCard(children: ChildDay[], lang: 'en'|'ml'): { title, body, route }` — exact copy en: title `Today at Sargow`, body per child `"<name>: <minutes> min, <done>/<due> tasks"` or `"<name>: no study today"`, joined with ` · `; ml equivalents added to the same file.
  - `@Cron('0 21 * * *', { timeZone: 'Asia/Kolkata' }) sendParentCards()` — one push per parent with ≥1 ACTIVE link whose child had a task due today or activity in the last 7 days; route `/parent`.
  - `@Cron('10 0 * * *', { timeZone: 'Asia/Kolkata' }) closeYesterday()` — recompute `tasksDue/tasksDone`, set `closedAt`.
  - Both no-op when `DAILY_LOOP_CRON_ENABLED === 'false'`.
  - `POST /admin/daily-loop/run { job: 'parent-cards' | 'close-day' }` with `@RequirePermissions('notification.send')` for dev without Redis.

- [ ] **Step 1: Write failing tests:** `isQuietHour true at 16:30Z (22:00 IST), false at 01:30Z (07:00 IST)`; `card shows honest zero day`; `dormant child (no due, no activity 7 days) excluded`; `parent with one revoked and one active child gets card for active only`; `ml copy used when parent language ml`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm run test:api` → PASS.
- [ ] **Step 5: Commit** `feat(daily-loop): evening parent card and day close`.

### Task 11: Mobile roles, birth year, family invite and join

**Files:**
- Create: `apps/mobile/lib/features/family/{data/family_api.dart,application/roles_provider.dart,presentation/family_screen.dart,presentation/join_family_screen.dart,presentation/birth_year_sheet.dart}`
- Modify: `apps/mobile/lib/core/config/app_router.dart` (`/family`, `/join/:code`, role redirect), `lib/features/home/presentation/home_shell.dart` (role switcher), `lib/features/onboarding/presentation/onboarding_screen.dart` (student/parent/teacher choice), `android/app/src/main/AndroidManifest.xml` (App Links intent filter for `https://sargow.in/join`), `app_strings.dart`
- Test: `apps/mobile/test/features/family/roles_provider_test.dart`, `join_family_screen_test.dart`

**Interfaces:**
- Consumes: `/me/roles`, family routes (Tasks 4–5).
- Produces: `rolesProvider` (`FutureProvider<MyRoles>`), `enum AppRole { student, parent, teacher }`, `activeRoleProvider` (persisted in secure storage); `MyRoles.homeRouteFor(AppRole)` → `/home` | `/parent` | `/teach-today`.

- [ ] **Step 1: Write failing tests:** `homeRouteFor parent → /parent`; `switcher hidden with one role`; `join screen shows child name from preview and posts accept with consentVersion 2026-11-draft`; `birth year sheet shown when needsBirthYear`.
- [ ] **Step 2: Run** `flutter test test/features/family` → FAIL.
- [ ] **Step 3: Implement**; share uses `share_plus` with the invite URL and a Malayalam/English message; limited-mode banner on home with "Ask a parent to join" → `/family`.
- [ ] **Step 4: Run** `flutter analyze && flutter test` → PASS.
- [ ] **Step 5: Commit** `feat(mobile): roles, family invite and join`.

### Task 12: Mobile student Today

**Files:**
- Create: `apps/mobile/lib/features/today/{data/today_api.dart,application/today_provider.dart,presentation/today_card.dart,application/study_time_tracker.dart}`
- Modify: `lib/features/home/presentation/home_dashboard_screen.dart` (Today card first), `lib/features/learn/presentation/chapter_screen.dart` (heartbeat)
- Test: `apps/mobile/test/features/today/today_card_test.dart`, `study_time_tracker_test.dart`

**Interfaces:**
- Produces: `StudyTimeTracker` posting `/me/study-time` every 60 s while a chapter screen is foreground and visible; paused on app background.

- [ ] **Step 1: Write failing tests:** `today card renders tasks with status chips and streak`; `error state with retry on API failure (no mock)`; `tracker posts 60s ticks only while resumed`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `flutter analyze && flutter test` → PASS.
- [ ] **Step 5: Commit** `feat(mobile): student today card`.

### Task 13: Mobile parent home

**Files:**
- Create: `apps/mobile/lib/features/parent/{data/parent_api.dart,application/parent_providers.dart,presentation/parent_home_screen.dart,presentation/child_day_card.dart,presentation/week_strip.dart}`
- Modify: `app_router.dart` (`/parent`, `/parent/child/:id`), `app_strings.dart`
- Test: `apps/mobile/test/features/parent/parent_home_test.dart`

- [ ] **Step 1: Write failing tests:** `shows one card per child and switches child`; `zero day shows "No study today" not blank`; `week strip has 7 cells`; `404 for child shows "link removed" state`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `flutter analyze && flutter test` → PASS.
- [ ] **Step 5: Commit** `feat(mobile): parent home`.

### Task 14: Mobile teacher Today and quick quiz

**Files:**
- Create: `apps/mobile/lib/features/teach_today/{data/teach_today_api.dart,application/teach_today_providers.dart,presentation/teach_today_screen.dart,presentation/batch_detail_screen.dart,presentation/quick_quiz_sheet.dart}`
- Modify: `app_router.dart` (`/teach-today`, `/teach-today/:orgId/batch/:batchId`), `app_strings.dart`
- Test: `apps/mobile/test/features/teach_today/quick_quiz_sheet_test.dart`, `batch_detail_test.dart`

- [ ] **Step 1: Write failing tests:** `quick quiz sheet lists syllabus chapters, falls back to full tree when examId null`; `422 shows the server message`; `nudge button disabled after success and shows skipped count`; `batch detail groups students by status`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `flutter analyze && flutter test` → PASS.
- [ ] **Step 5: Commit** `feat(mobile): teacher today and quick quiz`.

### Task 15: Website join page and App Links

**Files:**
- Create: `apps/website/join/index.html`, `apps/website/src/join.ts`, `apps/website/src/join.test.ts`, `apps/website/public/_redirects` (`/join/*  /join/  200`), `apps/website/public/.well-known/assetlinks.json` (package name from `android/app/build.gradle*`, SHA-256 placeholder `REPLACE_WITH_RELEASE_SHA256` + comment in docs)
- Modify: `apps/website/vite.config.ts` (add join page input; exclude from sitemap), `public/_headers` (`/.well-known/assetlinks.json` → `Content-Type: application/json`)

**Interfaces:**
- Produces: `codeFromPath(pathname: string): string | null` — accepts `/join/<8 valid chars>` (case-insensitive, normalised to upper), else null.

- [ ] **Step 1: Write failing tests:** `codeFromPath('/join/abcd2345') === 'ABCD2345'`; `rejects '/join/ABC'` and `'/join/ABCD234O'` (O not in alphabet).
- [ ] **Step 2: Run** `npm run test:website` → FAIL.
- [ ] **Step 3: Implement**: page shows the code large, a Play Store button, and "Open Sargow → Join family → enter this code"; en + ml; `noindex`.
- [ ] **Step 4: Run** `npm run build:website && npm run test:website`; then `npx wrangler dev` from `apps/website` and confirm `/join/ABCD2345` serves the join page (if `_redirects` rewrites are unsupported, fall back to a Worker-free approach: `not_found_handling` stays and `404.html` script redirects `/join/*` to `/join/?c=<code>`, and `codeFromPath` also reads `?c=`).
- [ ] **Step 5: Commit** `feat(website): family join page and app links`.

### Task 16: Docs and full verification

**Files:**
- Create: `docs/family-and-daily-loop.md`
- Modify: `docs/notifications.md` (FCM v1, quiet hours, parent card), `docs/mobile-app.md` (roles, new routes), `docs/institute-exams.md` (quick quiz, course syllabus), `docs/website.md` (join page, assetlinks), `CLAUDE.md` test counts

- [ ] **Step 1: Write docs** covering routes, rules (Global Constraints), env vars, and what the user must supply (Firebase, Play Console, signing SHA-256, consent text).
- [ ] **Step 2: Run** `npm run verify` → all pass; `cd apps/mobile && flutter analyze && flutter test` → pass.
- [ ] **Step 3: Manual check** with seeded users: student creates invite → parent accepts on a second emulator → teacher assigns quick quiz → student completes → parent home shows it → `POST /admin/daily-loop/run {job:'parent-cards'}` produces a notification row.
- [ ] **Step 4: Commit** `docs: family link and daily loop`.
