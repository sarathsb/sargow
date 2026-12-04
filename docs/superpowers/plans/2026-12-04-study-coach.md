# Study coach Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (or subagent-driven-development) to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Turn a student's quiz results, mistakes and study time into focus suggestions, a short plan and a weekly summary.

**Architecture:** Pure rules in `coach.ts`, one service that reads existing tables, two learner endpoints, one optional input to the study plan generator, and cards on Home and Progress.

**Tech Stack:** NestJS, Prisma, PostgreSQL; Flutter, Riverpod, go_router.

**Spec:** `docs/superpowers/specs/2026-12-04-study-coach-design.md`

## Global Constraints

- No database migration, no paid service, no AI.
- A learner reads and changes only their own data (`userId` from the token, never from the request).
- Only PUBLISHED, not deleted topics.
- Days are IST study days (`studyDay` in `learner-tracking.ts`).
- Every new string in English and Malayalam. Demo mode shows no coach cards. Errors show a retry, never mock data.
- No bare spinners. Commit only when the owner asks, with no co-author line.

## Review Focus

1. A new student with no attempts: empty lists and the "take a quiz" message, no errors or zero-division.
2. Tapping "Make my 7-day plan" twice: no duplicate tasks; finished tasks and hand-made items stay.
3. A weak chapter that was later unpublished: not suggested, not planned.
4. Late-night IST study: counted on the right day in "My week".
5. A short study plan (fewer slots than chapters) with weak chapters: no chapter loses its only slot.

---

### Task 1: Coach rules and API

**Files:**
- Create: `apps/api/src/modules/progress/coach.ts`, `coach.spec.ts`, `coach.service.ts`, `coach.service.spec.ts`, `coach.controller.ts`
- Modify: `progress.module.ts`, `docs/study-plan.md`

**Interfaces (produces):**
- `type TopicStat = { topicId, subjectId, name, subjectName, trackSlug, attempted, correct, mistakesDue, lastPractisedAt: Date | null }`
- `focusTopics(stats, today)`: weak means `attempted >= 5` and under 60% correct. Candidates are weak or have `mistakesDue > 0`. Score = `(weak ? 60 - percent : 0) + min(mistakesDue * 5, 50) + min(idleDays, 30)`. Top 3, ties by name. Each: `{topicId, name, subjectName, trackSlug, accuracy (null if attempted is 0), mistakesDue, idleDays}`.
- `forgottenTopics(stats, today)`: `attempted >= 5`, 75% or more, `idleDays >= 14`; oldest first, top 5.
- `subjectStrength(stats, topicTotals)`: `{subjectId, name, accuracy, level: 'STRONG'|'AVERAGE'|'WEAK'|'UNKNOWN', practised, total}`; 75 and over STRONG, 60 to 74 AVERAGE, under 60 WEAK, fewer than 10 answers UNKNOWN.
- `weekCompare(logs, today)`: `{current, previous}`, each `{minutes, questions, accuracy | null}`, for the last 7 IST days including today and the 7 before.
- `GET /api/v1/me/coach` returns `{focus, forgotten, subjects, week}`.
- `POST /api/v1/me/coach/week-plan` returns `{added}`: from tomorrow-inclusive-of-today, 7 days, one `PlannerItem` a day cycling the focus topics (up to 7 candidates), `durationMin 30`, `relatedType 'TOPIC'`, `planId null`, `notes 'COACH'`, `title`/`titleMl` "Fix: <chapter>" / "പരിഹരിക്കുക: <chapter>". First deletes this user's `COACH` items that are PENDING and dated today or later, in one transaction. No candidates: `{added: 0}` and nothing deleted.

- [ ] Failing specs for every rule above, plus Review Focus 1 to 4; service specs assert every query is scoped to `userId` and published topics.
- [ ] `npm run test:api` (expected: fail), implement, `npm run test:api; if ($?) { npm run build:api }; npx eslint apps/api/src/modules/progress` (expected: pass).
- [ ] Check both endpoints' queries against the dev database inside a rolled-back transaction.

### Task 2: Study plan learns from mistakes

**Files:** Modify `planner/plan-generator.ts`, `plan-generator.spec.ts`, `study-plan.service.ts`, `study-plan.service.spec.ts`.

**Interfaces:** `GenSubject.weakTopicIds?: string[]`. In `regenerate`, a topic is weak by the Task 1 definition, or has 3 or more unresolved mistake cards.

**Rules:** study slots: a weak chapter counts twice (adjacent), only when the subject has at least as many study slots as the doubled list; otherwise unchanged. Revision: weak chapters come first, then all chapters in order. No weak chapters: output identical to today's.

- [ ] Failing tests: weak chapter gets more minutes; same total minutes; short plan unchanged coverage; empty `weakTopicIds` equals omitted; done items stay.
- [ ] Run (fail), implement, `npm run test:api` (pass).

### Task 3: Cards in the app

**Files:**
- Create: `apps/mobile/lib/features/progress/data/coach_api.dart`, `presentation/coach_cards.dart`, `test/features/progress/coach_cards_test.dart`
- Modify: `progress_screen.dart` (also Malayalam for existing labels), `home/presentation/home_dashboard_screen.dart`, `auth/application/sign_out.dart` if anything is cached, `docs/mobile-app.md`

**Interfaces:** `coachProvider` (`FutureProvider.autoDispose`, watches the session) with `CoachData {focus, forgotten, subjects, week}`; `CoachApi.fetch()`, `CoachApi.makeWeekPlan() -> int`.

**Screens:** Home: "Focus today" replaces the current Focus areas when the coach has suggestions (tap opens `showFixChapterSheet`), with "Make my 7-day plan". Progress: focus, forgotten, subject strength, my week. After the plan is made: "7 tasks added to Today" and Today reloads.

- [ ] Failing widget tests: reasons shown; tap opens the sheet; plan button calls once while busy and reports the count; zero candidates message; new student message; error retry; demo hides cards; Malayalam labels.
- [ ] Run (fail), implement, `flutter analyze; if ($?) { flutter test }` (pass).
