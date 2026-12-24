# Smart Study Plan (build plan)

Status: **Phases 1 to 3 built (2026-12-02); follow-ups, checklist editing and PDF added 2026-12-03.** Source of the idea: a public "Plus Two Study Planner 2027" page by nevin.says
(browser-only, one-time setup, PDF/WhatsApp export). We keep the good parts and make them live: the plan sits on
top of our content tree, our Today list and our study log, and it syncs across devices.

Learner-first: this is student-app work. No CRM changes.

## Goal

A learner picks their track and exam dates, rates each subject, says how many hours they can study, and gets a
day-by-day plan that appears in **Today**, ticks itself off from real activity, and re-plans when they fall behind.

## What we already have (reuse, do not rebuild)

| Need | Existing piece |
|---|---|
| Plan items per learner | `PlannerItem` model + `modules/planner` (`title`, `scheduledAt`, `status`, `relatedType/relatedId`) |
| Show tasks on Today | `modules/daily-loop/today-tasks.ts`, `TodayTask.kind = 'PLANNER'`; `features/today/today_card.dart` |
| Study minutes and streak | `POST /me/study-time`, `study-log.ts`, `StudyTimeTracker`, daily log |
| Chapters per subject | `Exam → Subject → Topic` content tree (`topicId`) |
| Weak topics | `weakTopicIds` in the daily log, mistake book |
| Exam countdown | `features/countdown/exam_countdown.dart` (stored on the phone only, `ExamGoal`) |
| Nightly jobs and nudges | `modules/daily-loop` scheduler, `notifications` queues |
| Parent view | `modules/family` links and consent guards |

## What is new

1. **Study plan** (a plan owns many `PlannerItem`s): track, exam dates, subject confidence, hours, holidays.
2. **Plan generator**: pure function, server-side, unit-tested.
3. **Exam dates on the server** (replace the phone-only `ExamGoal`, migrate it on first sync).
4. **Chapter checklist and focus timer** wired to the study log.
5. **Exam-day checklist, share card, calendar export, parent view.**

## Data model (additive migration)

Follow the repo gotcha: write SQL with `prisma migrate diff`, then `migrate deploy`. Never reset the dev DB.

```
StudyPlan
  id, userId, examId (Track), status ACTIVE | PAUSED | DONE
  weekdayHours, holidayHours, saturdayIsHoliday
  startsOn, endsOn            -- IST dates
  createdAt, updatedAt
StudyPlanSubject
  planId, subjectId, confidence 1..5, examDate (nullable)
StudyPlanBreak                 -- practicals, model exams, study leave, vacation
  planId, kind, fromDate, toDate
PlannerItem (existing)
  + planId (nullable FK), + durationMin (nullable), + kind  -- add columns, no breaking change
```

Items keep `relatedType='TOPIC'` and `relatedId=topicId`, so tapping one opens the chapter. Items created by a
plan are the only ones the generator may rewrite; hand-made `PlannerItem`s (`planId IS NULL`) are never touched.

## Plan generator (`modules/planner/plan-generator.ts`)

Pure, deterministic, no I/O. Input: topics per subject (with weight), confidence, exam dates, breaks, hours,
today. Output: list of `{ date, topicId, durationMin }`.

Rules:
- Spread from `startsOn` to the last exam date, in IST days.
- Time share per subject is proportional to `topicCount x (6 - confidence)`; weaker subjects get more.
- Holiday days use `holidayHours`; break days get nothing (or light revision for study leave).
- Last 10 days before each subject's exam: revision only, plus PYQ/quiz items.
- Keep one rest day a week unless the learner turns it off.
- Never schedule a subject after its own exam date.

Tests (`plan-generator.spec.ts`): totals match hours, no item past an exam, weak subject gets more time, break
days empty, re-plan keeps done items, same input gives same output.

## API (`modules/planner`, permission-free learner routes like the rest of planner)

```
POST   /me/study-plan                 create + generate (body: examId, subjects[], hours, breaks[])
GET    /me/study-plan                 plan, subjects, progress %, days left
PATCH  /me/study-plan                 change hours, confidence, dates -> regenerate future items only
POST   /me/study-plan/replan          move missed items forward (also run nightly)
DELETE /me/study-plan                 pause or delete the plan
GET    /me/study-plan/calendar.ics    calendar export
```

DTOs use class-validator (`whitelist + forbidNonWhitelisted`). Ownership spec like `planner.ownership.spec.ts`.
Dates are IST; use the helpers in `progress/learner-tracking.ts`.

## Phases (build in this order, each shippable alone)

**Phase 1: plan core (MVP).**
- Migration, generator + tests, create/get/patch endpoints.
- Plan items flow into `/me/today` as `PLANNER` tasks (already supported, check ordering and "done" counts).
- Mobile: setup wizard (track, exam dates, subjects, confidence, hours), plan screen (week view), strings en + ml.
- Server-side exam dates; migrate the local `ExamGoal` once.

**Phase 2: stays alive.**
- Auto-complete: when a learner studies a topic (study time or quiz on that `topicId`), mark the matching item
  DONE.
- Nightly re-plan for missed days (hook into `daily-loop` scheduler, advisory lock via `$executeRaw`).
- Confidence nudged by quiz accuracy (suggest a change, never silently overwrite).
- Chapter checklist screen; focus timer (25 min) that posts to `/me/study-time` and feeds the streak.

**Phase 3: reach.**
- Exam-day checklist shown in the last 2 days before an exam (bilingual, admin-editable later).
- Share card image and `.ics` export. Under 18: nickname only, no real name, no photo.
- Parent view: plan and today's completion for linked children (existing family consent rules).
- PDF of the plan (optional).

## Mobile notes

- New folder `lib/features/study_plan/{data,application,presentation}`; Riverpod + go_router + Dio like the rest.
- Strings in `app_strings.dart`, both `en` and `ml`.
- No mock fallback on API failure: show an error state. Demo mode only when explicitly on.
- Release builds already require HTTPS `API_BASE_URL`.

## Privacy and compliance

- Under 18: making and using a study plan does **not** require parental consent (decided 2026-12-03, no `@RequiresConsent()`). Share cards carry no name; no ad tracking.
- Plan data is private to the learner; parents see it only through an accepted family link.
- Out-of-scope reads return 404, like other learner resources.

## Risks and decisions

- **Exam dates change.** Store dates as learner-editable data, never hardcode a year's timetable. Show a
  "confirm with your school / official site" line, as the source page does.
- **Topic data may be thin** for some tracks. Generator must fall back to even spread per subject and say so.
- **Re-plan fatigue.** Cap automatic moves per item and show a "plan updated" note instead of silent shuffles.
- Open question: Kerala Plus Two combinations (Science, Commerce, Humanities) need seed data. Check what the
  tester content (`docs/tester-content`) already covers before adding anything.

## Done means

- `npm run test:api` and `npm run build:api` pass; new specs for generator, ownership and today integration.
- `flutter analyze` and `flutter test` pass.
- `docs/mobile-app.md` and this file updated in the same change.

## Phase 1: what was built

API (`apps/api/src/modules/planner`):
- Migration `20261202090000_study_plan`: `StudyPlan` (one per user), `StudyPlanSubject`, `StudyPlanBreak`, and `PlannerItem.planId` / `durationMin`.
- `plan-generator.ts` (pure, 13 tests): 30-minute slots, weight = chapters x (6 - confidence), revision in the last 10 days before each subject's exam (at most a third of the run-up for short plans), no study on or after a subject's exam day.
- `study-plan.service.ts` + `study-plan.controller.ts`: `GET/POST/PATCH/DELETE /me/study-plan`.
  - `POST` returns 409 when a plan exists (use `PATCH`). `endsOn` defaults to the day before the last exam date.
  - `PATCH` replaces subjects/breaks when sent, then deletes **unfinished** plan items from today (IST) on and regenerates. Done items, past days and hand-made planner items are kept.
  - Items are `PlannerItem`s with `relatedType='TOPIC'`, laid out from 06:00 IST; titles are English ("Study: Physics · Kinematics"). They already show in `/me/today` as `PLANNER` tasks (route `/planner`).
  - Responses carry `warnings` (`subjectsWithoutTopics`, `uncoveredTopics`).
- Not in Phase 1 (moved to Phase 2): `POST /me/study-plan/replan`, `.ics` export, the weekly rest day rule, server-side exam-goal migration (the phone-only countdown card is unchanged).

Mobile (`apps/mobile/lib/features/study_plan`): setup/edit wizard (class, subjects with confidence and exam date, hours, days off), plan screen (progress, days to next exam, subjects, delete), a home card, routes `/study-plan`, `/study-plan/new`, `/study-plan/edit`. Hidden in demo mode. Strings are inline `s.t(en, ml)`.

Known limits at Phase 1 (the first two were fixed later, see Follow-up): Today opened `/planner` for plan tasks; plan item titles were English only; confidence is not yet adjusted from quiz results.

## Phase 2: what was built

API:
- Migration `20261203090000_study_plan_revision`: `PlannerItem.revision` (old plan items titled "Revise: ..." are backfilled).
- **Auto-complete** (`plan-sync.ts`): a chapter in today's `DailyStudyLog.topicIds` (reading, quiz, practice) ticks the earliest unfinished plan study item for it that is due today or earlier. It runs when `/me/today` builds its list and in `GET /me/study-plan`, `/chapters` and `/replan`. Revision items and hand-made planner items are never auto-ticked.
- **Re-plan** (`POST /me/study-plan/replan`, same as the nightly job): ticks from activity, deletes all unfinished plan items (missed days too), and plans again from today. Chapters already done are revised, not studied again (`doneTopicIds` in the generator). Items that were missed vanish, so the percent is over the work that remains.
- **Nightly job** (`study-plan.scheduler.ts`, 03:30 IST, off with `DAILY_LOOP_CRON_ENABLED=false`): re-plans each learner who has unfinished plan items on past days. Rebuilds take a per-plan advisory lock.
- **Confidence suggestions** (`confidence.ts`): `GET /me/study-plan` returns `suggestions` when a subject has at least 15 quiz attempts and the accuracy bucket (under 20% is 1 ... 80% and over is 5) differs from the learner's rating. Suggestions only; the learner applies them.
- `GET /me/study-plan/chapters`: every published chapter of the plan's subjects with `done`, the `itemId` to tick (`PATCH /planner/:id/done`) and the planned day.

Mobile: focus timer (25 min, each full minute posts to `/me/study-time`), confidence suggestion cards with "Change it", chapter checklist at `/study-plan/chapters`, "Re-plan from today" in the plan menu.

Known limits: a chapter counts once it is in the day's study log, with no per-chapter target time; a manual tick only works for chapters that have a planned item; the focus timer stops if the app is closed and is not tied to a chapter.

## Phase 3: what was built

API:
- `GET /me/study-plan/calendar` returns `{ filename, ics }`: unfinished plan items from today plus an all-day event per subject exam (`plan-calendar.ts`, RFC 5545, lines folded at 75 octets, up to 1500 events). Sent as JSON so the normal response wrapper applies; the app writes the file and opens the share sheet.
- `GET /family/children/:studentUserId/study-plan` (`parent-study-plan.controller.ts`): for an ACTIVE parent link only (anything else, or a non-UUID id, is a 404). Returns progress, days left, next exam date, subject names with exam dates and today's tasks. No hours, confidence ratings or suggestions. It is a pure read: it does not tick the child's items (`get(..., sync=false)`).

Mobile:
- Exam-day checklist at `/study-plan/exam-day` (night before, morning, in the hall; en + ml; ticks last only while the screen is open). A banner on the plan screen shows it when the next exam is within 2 days.
- Share card (percent, tasks, days left, Sargow mark) as an image through the share sheet, and "Add to calendar" for the .ics file. The card and text carry **numbers only: no name, school or subject**, so they are the same for adults and children (DPDP).
- Parent home shows a `ChildPlanCard` under the child's day card. It shows nothing while loading, on error, or when the child has no plan.

Not built in Phase 3 (added later, see below): PDF export and admin-editable checklist text.

## Follow-up (2026-12-03)

Migration `20261204090000_study_plan_rest_pause`.

- **Weekly rest day** (`restDay` 0-6, 0 = Sunday, null = none): no tasks on that day. It is off unless the learner picks one.
- **Pause / resume** (`PATCH { paused }`): pausing removes the unfinished plan items, so Today and the nightly job leave the learner alone; resuming plans again from today. `replan` answers 400 while paused, and activity does not tick a paused plan. The parent card says the plan is paused.
- **"Plan updated" note**: after a nightly re-plan, `autoReplan { at, missed }` is returned for 3 days and shown on the plan screen. There is no cap on moves, because missed items are rebuilt, not shifted one by one.
- **Today**: plan tasks carry `titleMl` and open `/chapter/<track>/<topic>`.
- **Exam countdown**: with a plan, the home countdown shows the plan's next exam date and opens the plan; without one it keeps the date stored on the phone.

Correction to the Phase 2 limits: reading a chapter counts only after a full minute on the chapter screen (the study-time tracker).

Content needed: the dev database has no Plus Two track yet (checked 2026-12-03), so a Plus Two plan cannot be tried there until its subjects and chapters are published.

## Parent privacy (DPDP)

The parent privacy dashboard (`modules/privacy`) covers the plan: the summary says whether one exists, the export
includes it (class, hours, subject ratings and exam dates, days off; plan tasks are under `plannerItems`), and
"Erase learning history" deletes it (subjects and days off cascade).


## Checklist editing and PDF (2026-12-03)

- Migration `20261205090000_exam_day_checklist` (one row, `sections` JSON). `GET /me/exam-checklist` returns `sections: null` until staff save one, and the app then shows its built-in list. `GET/PUT/DELETE /admin/exam-checklist` need `content.publish`; every line needs en and ml. Admin page: `/exam-checklist` (Engagement). One list for all exams.
- **Save as PDF** (`plan_pdf.dart`): progress, exam dates and chapters with planned day. No name or school. Pages are drawn by Flutter and embedded as pictures (package `pdf` cannot shape Malayalam), so the text is not selectable. Hidden while the plan is paused, like the share card.

## Week view, revision quizzes, saved exam date (2026-12-03)

- **Week view** at `/study-plan/week` (tile on the plan screen, hidden while paused): `GET /me/study-plan/week` returns today and the next six days with each task's route.
- **Revision quizzes**: the first revision slot of a chapter with a published, free, always-open platform quiz includes one 30-minute `Quiz:` task (`relatedType='QUIZ'`), without adding study time. Submitting that quiz on or after its day ticks it. There is no past-year-question tag in the question bank, so there are no PYQ-specific tasks. Plans made earlier get quiz tasks at their next re-plan or change.
- **Saved exam date**: a new plan prefills every subject's exam date from the countdown date on the phone, if it is still ahead. The phone value is kept.

## Exam reminders (2026-12-03)

`planner/exam-reminder.scheduler.ts` runs at 08:00, 13:00 and 18:00 IST and reminds a learner whose study plan has a subject exam two days later (in-app notification plus push, once per learner, day and slot). The countdown date kept only on the phone is not covered. Off when `DAILY_LOOP_CRON_ENABLED=false`. Push needs FCM, and the API must be awake at those hours.

## Study coach

`modules/progress/coach.ts` (pure rules) and `coach.service.ts`; spec `docs/superpowers/specs/2026-12-04-study-coach-design.md`.

- `GET /me/coach`: `focus` (weak = under 60% after 5+ questions, or mistakes due; top 3), `forgotten` (75%+ and idle 14+ days), `subjects` (strength and coverage), `week` (last 7 IST days against the 7 before).
- `POST /me/coach/week-plan`: one 30-minute `PlannerItem` a day for 7 days (`planId` null, `relatedType` TOPIC, `notes` "Study coach"). A repeat replaces only its own unfinished items.
- Coach tasks tick themselves (`plan-sync.ts`) when the chapter is studied; a task made today needs a quiz taken after it was made.
- The plan generator gives weak chapters (as above, or 3+ unresolved mistakes) double study slots when they fit, and revises them first.

## Learner web panel

From Study planner, open **Exam study plan** to create a schedule or change a saved plan. The web view shows the next seven days, chapter completion, exam dates and the exam-day checklist. It uses the same server-side replan, pause, resume and calendar export as the app. The focus timer logs time while its tab is visible. Linked parents can view a child's plan progress, exam dates and today's tasks in Parent overview.
