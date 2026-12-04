# Report a Wrong Question Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Learners report wrong questions, editors clear the reports from the question bank, and unpublished questions stop reaching new quiz and mock attempts.

**Architecture:** Reuse the existing `Report` table through a new `QuestionReportsService` in `modules/questions`. Each new attempt records which questions it was served, so submit, resume and review use that same set. Admin UI extends the question list and preview; the app adds one shared report sheet.

**Tech Stack:** NestJS 11, Prisma 6, Jest; React 19 + TanStack Query; Flutter + Riverpod + Dio.

**Spec:** `docs/superpowers/specs/2026-12-04-question-report-design.md`

## Global Constraints

- A reported question stays live until an editor acts.
- Reasons: the existing `ReportReason` values. Note: at most 500 characters.
- One open report per learner per question, enforced in the database.
- Seeing reports needs `question.read`; closing needs `question.update`. The reporter's identity is never returned to the panel.
- New attempts include only `PUBLISHED`, non-deleted questions. In-progress and submitted attempts keep their set. No re-scoring.
- App strings in English and Malayalam; no report button in demo mode.
- Do not touch `apps/learner`.
- **The working tree already has uncommitted work** in `schema.prisma`, `privacy.service.ts` (+spec), `quizzes.service.ts`, `quiz_review_screen.dart` and others. Commit only when the user asks, and never sweep those changes into this feature's commits. The "Commit" steps below mean: stop and ask.

## Review Focus

1. Every question in a quiz is unpublished: starting says it is unavailable; no empty attempt is created (Task 1).
2. A question is unpublished mid-attempt: resume and submit still include it and the score is unchanged (Task 1).
3. An attempt started before this change (no recorded set): behaves as before, with all questions (Task 1).
4. Double tap on "Send report": one row, no error shown (Task 2).
5. An editor closes reports someone else already closed: succeeds with 0 closed, no audit entry (Task 3).

---

### Task 1: Attempts keep the question set they were served

**Files:**
- Create: `apps/api/src/modules/quizzes/served-questions.ts`, `served-questions.spec.ts`
- Modify: `quizzes/quizzes.service.ts` (`start`, `submitAttempt`, `saveProgress`, `buildResultPayload`, `loadPlayableQuestions`), `mock-tests/mock-tests.service.ts` (same methods), `institute-exams/scheduled-assessments.service.ts` (its start, near line 395)

**Interfaces (produces):**
- `isServable(q: { status: QuestionStatus; deletedAt: Date | null }): boolean`
- `servedSet<T extends { questionId: string }>(rows: T[], metadata: unknown): T[]`: rows listed in `metadata.questionIds`; all rows when that key is absent.
- New attempts store `metadata.questionIds: string[]`.

- [ ] **Step 1: Write failing tests**

```ts
expect(servedSet([{ questionId: 'a' }, { questionId: 'b' }], { questionIds: ['b'] })).toEqual([{ questionId: 'b' }]);
expect(servedSet([{ questionId: 'a' }], null)).toEqual([{ questionId: 'a' }]);
expect(isServable({ status: 'APPROVED', deletedAt: null })).toBe(false);
```

Service tests for each of the three start paths, named:
- `leaves an unpublished question out of a new attempt`: returned `questions`, stored `questionIds` and `maxScore` exclude it.
- `refuses to start when no question is published`: `ConflictException` with message `This test is not available right now`; `attempt.create` not called.
- `resumes with the set the attempt started with` (question unpublished afterwards: still returned).

And for quiz and mock submit/review:
- `scores and reviews only the served questions`
- `keeps questionIds in metadata after submit`
- `treats an attempt without questionIds as all questions`

- [ ] **Step 2:** `npm run test:api -- served-questions quizzes mock-tests scheduled` and expect the new tests to FAIL.
- [ ] **Step 3: Implement.** `maxScore` is the paper's `totalMarks` when nothing is left out, otherwise the sum of served marks. Look for the in-progress attempt before loading questions, so a resume uses `servedSet`. Submit currently **replaces** `metadata`: carry `questionIds` (and the scheduled path's `organizationId`, `scheduledAssessmentId`) over. A save for a question outside the set is ignored.
- [ ] **Step 4:** Run the same command and expect PASS.
- [ ] **Step 5: Commit** (ask first): `fix: leave unpublished questions out of new attempts`

### Task 2: Learner report API

**Files:**
- Create: `apps/api/prisma/migrations/20261206090000_question_report_open_unique/migration.sql`
- Create: `apps/api/src/modules/questions/question-reports.service.ts`, `question-reports.spec.ts`, `question-reports.controller.ts`, `dto/question-report.dto.ts`
- Modify: `questions/questions.module.ts`

**Interfaces (produces):**
- `QuestionReportsService.create(userId: string, questionId: string, dto: { reason: ReportReason; details?: string }): Promise<{ id: string; alreadyReported: boolean }>`
- `POST /api/v1/questions/:id/reports`, signed in, `@Throttle` 10 per 60 s.

- [ ] **Step 1: Write failing tests:** `saves a report` (`entityType: 'Question'`, `entityId` and `questionId` = the id); `returns the open report on a repeat` (`alreadyReported: true`, no second row); `returns it when two requests race` (create throws `P2002`); `404s for an unpublished or deleted question`; DTO rejects 501 characters and an unknown reason.
- [ ] **Step 2:** `npm run test:api -- question-reports`, expect FAIL.
- [ ] **Step 3: Write the migration** (hand-written; no schema change):

```sql
CREATE UNIQUE INDEX "reports_one_open_per_question"
  ON "reports" ("reporter_id", "question_id")
  WHERE "status" IN ('OPEN', 'IN_REVIEW') AND "question_id" IS NOT NULL;
```

Apply with `cd apps/api && npx prisma migrate deploy` (never reset the dev DB). Run the `migrate diff` command from CLAUDE.md and confirm it does not propose dropping this index.
- [ ] **Step 4:** Implement the service, DTO and controller; trim `details`, store empty as null. Tests PASS and `npm run build:api` succeeds.
- [ ] **Step 5: Commit** (ask first): `feat: let learners report a question`

### Task 3: Editor API

**Files:**
- Modify: `questions/question-reports.service.ts` (+spec), `admin-questions.controller.ts`, `questions.service.ts` (`list`), `dto/question.dto.ts`

**Interfaces (produces):**
- `GET /admin/questions?reported=true`: only questions with open reports, most reported first. Every list item gains `openReportCount: number`.
- `GET /admin/questions/:id/reports` → `{ id, reason, details, createdAt }[]`, open only (`question.read`).
- `POST /admin/questions/:id/reports/close` `{ status: 'RESOLVED' | 'REJECTED' }` → `{ closed: number }` (`question.update`).

- [ ] **Step 1: Write failing tests:** `orders by open report count` and keeps the other list filters and paging totals; `closed reports are not counted`; `never returns reporterId`; `closes every open report and audits once` (action `QUESTION_REPORTS_CLOSED`); `closing nothing returns 0 and writes no audit`; permission metadata on both routes.
- [ ] **Step 2:** `npm run test:api -- question`, expect FAIL.
- [ ] **Step 3: Implement.** Prisma cannot order by a filtered relation count: for `reported=true`, use `report.groupBy` by `questionId` (status open, `question` matching the list filters), order and page on that, then load those questions in the same order.
- [ ] **Step 4:** `npm run test:api` and `npm run build:api` PASS.
- [ ] **Step 5: Commit** (ask first): `feat: show and close question reports`

### Task 4: Admin panel

**Files:**
- Modify: `apps/admin/src/features/questions/` (its api file, `pages/QuestionListPage.tsx`, `pages/QuestionPreviewPage.tsx`)
- Update: `docs/question-bank.md`

- [ ] **Step 1:** Add the three calls and `openReportCount` to the feature's api file.
- [ ] **Step 2:** List page: a "Reported" filter and a count badge when `openReportCount > 0`.
- [ ] **Step 3:** Preview page: an "Open reports" card (reason, note, date) with **Mark resolved** and **Reject**, shown only when reports exist; buttons only with `question.update`. Invalidate list and report queries on success; show an error state on failure.
- [ ] **Step 4:** Document the endpoints and the fix flow (unpublish, edit, approve, publish, mark resolved) and the limit that old reviews show a corrected answer beside the old mark.
- [ ] **Step 5:** `npm run build:admin && npm run test:admin` PASS; check list, filter, close in the browser preview.
- [ ] **Step 6: Commit** (ask first): `feat: reported questions in the admin panel`

### Task 5: App report sheet

**Files:**
- Create: `apps/mobile/lib/features/report/data/report_api.dart`, `presentation/report_sheet.dart`, `apps/mobile/test/features/report/report_sheet_test.dart`
- Modify: `features/quizzes/presentation/quiz_review_screen.dart` (`_ReviewCard`), `features/learn/presentation/chapter_screen.dart` (`_PyqCard`), `core/i18n/app_strings.dart`

**Interfaces (produces):**
- `ReportApi.send(String questionId, String reason, String? details): Future<bool>` returning `alreadyReported`, with a `reportApiProvider` (follow `features/mistakes/data/mistakes_api.dart`).
- `ReportQuestionButton({required String questionId})`: hidden in demo mode; opens the sheet.

- [ ] **Step 1: Write failing widget tests:** `sends the chosen reason and note`; `send stays disabled until a reason is chosen`; `shows already reported`; `keeps the note and shows an error on failure`; `note is limited to 500 characters`; `hidden in demo mode`; `sends once on double tap`.
- [ ] **Step 2:** `cd apps/mobile && flutter test test/features/report`, expect FAIL.
- [ ] **Step 3:** Implement. Success toast (`VmToast`): "Thanks, we'll check it". Repeat: "You've already reported this". Add Malayalam for every new string. Add the button to both cards.
- [ ] **Step 4:** `flutter analyze` clean and `flutter test` all pass.
- [ ] **Step 5: Commit** (ask first): `feat: report a question from the app`

### Task 6: Family export and erase

**Files:**
- Modify: `apps/api/src/modules/privacy/privacy.service.ts`, `privacy.service.spec.ts`

- [ ] **Step 1: Write failing tests:** export includes `questionReports` with `questionId, reason, details, status, createdAt` for the child only; erase calls `report.deleteMany({ where: { reporterId: childId } })`.
- [ ] **Step 2:** `npm run test:api -- privacy`, expect FAIL.
- [ ] **Step 3:** Implement. No account-deletion flow was found in `users.service.ts`; if one exists elsewhere, delete reports there too, otherwise note it in the final report.
- [ ] **Step 4:** `npm run verify` PASS.
- [ ] **Step 5: Commit** (ask first): `feat: include question reports in family data tools`
