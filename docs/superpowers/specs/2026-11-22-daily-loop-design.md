# Daily loop: family link, daily study log, teacher Today (design)

Date: 2026-11-22. Step 1 of 6 in the launch build order agreed from the *Sargow – Product & Business Plan* doc
(daily loop → study partner & habits → Sargow Care → Live & Squads → Arcade → Season 2 behind flags).

## Intent and why

The plan's core promise is "your teacher, your parents and you, on the same page". Everything hangs on one daily loop:

1. The teacher assigns today's work (or Sargow's plan does it for self-learners).
2. The student studies and practises.
3. The parent sees what was done, what's pending and where help is needed.
4. The teacher sees who's stuck and adjusts tomorrow's work.

Each role makes the others open the app. The north-star metric is students who study on 3+ days a week, so the loop
must also produce that number cheaply. Beta starts 1 Dec 2026 with real centres; launch is 1 Jan 2027; anything not
ready by 20 Dec waits for the next season. Quality bar: works on a 2 GB RAM Android phone, opens in under 3 s.

## Goals

- **Family link:** a parent links to a child from anywhere (including the Gulf), with or without a centre. The parent's
  confirmation is the DPDP verifiable parental consent for an under-18 child.
- **Daily study log:** one row per student per day that every finish event writes to; it feeds the student Today
  screen, the parent card, the teacher view and the 3-days-a-week metric.
- **Student Today screen:** today's tasks (centre tests/homework + planner + a Sargow suggestion), progress, streak.
- **Parent home:** a daily card per linked child, a 7-day summary, and a push every evening.
- **Teacher Today (mobile):** pick batch + chapter → auto-built 10-question quiz from the published question bank →
  assigned to the batch; see who finished, who's stuck, batch scores; nudge students who haven't started.
- **Working push:** FCM HTTP v1 on the API, `firebase_messaging` in the app.

## Non-goals (later steps or Season 2)

- Doubt solver, AI answers, teacher voice notes (Season 2).
- Sunday Care Report, Focus Session alerts, Parent's Cheer (step 3 / step 2).
- Streak Shields, Memory Garden, study partner (step 2). The log is shaped so they can read from it.
- WhatsApp Business API messages. WhatsApp is only used to share the invite link via the phone's share sheet.
- Parent–teacher chat. Institute admin screens on mobile (the CRM stays web-only).
- Changes to the web teacher test builder beyond what the new endpoint needs.

## Anti-goals (failure even if it "works")

- A parent seeing a child they aren't confirmed for, or a teacher seeing students outside their batches.
- A parent card that shows invented or inflated numbers (the plan's "Honest Progress Promise"): show zeros honestly.
- Pushes after 10 PM IST (Night Quiet is a launch promise) or more than one nudge per task per student per day.
- Falling back to mock data when an API call fails (project rule): show an error state.

## Constraints

- NestJS modular monolith, Prisma, Postgres; controller → service → prisma; tenant rules from CLAUDE.md
  (`TenantGuard`, `assertPathOrg`, scope filtered in Prisma `where`, 404 for out-of-scope, IDOR spec per tenant endpoint).
- Scoring stays server-side (`modules/quizzes/scoring.ts`). Learners only see PUBLISHED content.
- External integrations fail closed in production (FCM). Dev keeps a stub.
- Strings in en + ml (`app_strings.dart`). Children: nickname-only public surfaces, no ad tracking.
- Day boundary is **Asia/Kolkata** (IST) for every student, including parents abroad (v1).

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| 1 | Compute Today / parent card / teacher view live from attempts, submissions, planner on every request | Least code, no sync; queries grow heavy, metric and Care Report each need their own slow query, parent card slow on weak data |
| **2 (picked)** | **`DailyStudyLog` row per student per day, written on every finish event, read by all views; nightly job closes the day and sends the parent push** | One table plus write hooks to keep correct (covered by tests); fast reads, 3-days metric is a count, steps 2–3 reuse it |

Parent linking: **family link at platform level (picked)** over centre-only links, because self-learners and Pravasi
parents of children without a centre would otherwise be excluded, breaking the Family Plan.
Teacher surface: **phone app (picked)** over web-only, because Kerala tuition teachers mostly work from phones and the
loop stalls if assigning needs a computer.

## Design

### Data (new Prisma models; migration `daily_loop`)

```
enum FamilyLinkStatus { PENDING ACTIVE REVOKED }
enum FamilyLinkSource { INVITE CENTRE }

model FamilyLink {
  id, parentUserId, studentUserId, relationship String?,
  status FamilyLinkStatus, source FamilyLinkSource, sourceOrganizationId String?,
  consentAt DateTime?, consentVersion String?,   // set only when the parent confirms in the app
  createdAt, updatedAt, revokedAt DateTime?
  @@unique([parentUserId, studentUserId]); @@index([studentUserId, status])
}

model FamilyInvite {
  id, code String @unique (8 chars, no ambiguous letters), studentUserId,
  expiresAt (7 days), usedAt DateTime?, usedByUserId String?, createdAt
}

model DailyStudyLog {
  id, userId, date @db.Date (IST day),
  activeSeconds Int, quizzesDone Int, questionsAnswered Int, correctCount Int,
  tasksDue Int, tasksDone Int, topicIds String[] (chapters touched),
  weakTopicIds String[] (accuracy < 50% today), lastActivityAt DateTime?, closedAt DateTime?
  @@unique([userId, date]); @@index([date])
}
```

`User` gets `parentalConsentAt DateTime?` and `parentalConsentByUserId String?` (denormalised from the first confirmed link).
Under-18 is decided by the existing `birthYear` rule (unknown = under 18).

`ParentStudentLink` (centre-scoped) stays for the CRM. Backfill: each existing row → `FamilyLink` with
`source = CENTRE`, `status = ACTIVE`, **no consent**. From now on, `ParentsService.link` also upserts the `FamilyLink`.
Centre links let a parent see the child; consent still needs the parent's in-app confirmation.

### Family flow

1. Student (Me → Family) creates an invite → gets code + deep link `https://sargow.in/join/<code>`; share sheet opens
   (WhatsApp first). Max 3 open invites; max 4 active parents per student (builder's call, adjustable).
2. Parent installs, signs up (picks "I'm a parent" in onboarding), enters/opens the code → sees the child's display
   name + class → confirms the consent text (versioned, en + ml) → link `ACTIVE`, `consentAt` set; child's
   `parentalConsentAt` set if empty. Child gets a push "Amma joined".
3. Either side can revoke; revoking the last consenting link does **not** delete data automatically (privacy dashboard
   in step 3 handles delete/export).
4. **Limited mode** for under-18 without `parentalConsentAt`: learning content, quizzes and Today work; leaderboards,
   squads, Sargow Live, purchases and any public display are blocked (enforced server-side by a guard/helper).
   Exact limits get lawyer review (already on the plan's checklist); keep them in one helper so they're easy to change.

Endpoints (`modules/family`, platform-level, not tenant routes):
`POST /family/invites`, `GET /family/invites`, `DELETE /family/invites/:id`, `POST /family/invites/:code/preview`
(child name/class only, rate-limited), `POST /family/invites/:code/accept` (with `consentVersion`),
`GET /family/links`, `DELETE /family/links/:id`, `POST /family/links/:id/confirm` (centre-created links).
Access rule for any parent read: an `ACTIVE` link between caller and child, else **404**.

### Daily study log

`StudyLogService.record(userId, event)` in a new `modules/daily-loop`, called (inside or right after the same
transaction) from: `QuizzesService.submit`/`submitAttempt`, `MockTestsService.submit`/`submitAttempt`,
`ScheduledAssessmentsService.submit`, `AssignmentsService.submit`. Events carry seconds, question/correct counts,
topic id, and whether it completed a due task. It upserts today's IST row with increments.

Reading time: `POST /me/study-time { seconds, topicId? }` heartbeat from the chapter/notes screens, max 60 s per call,
capped at 6 h/day per user. It only adds `activeSeconds`.

The same service owns the streak update (`UserStreak`): any log write on a new IST day advances it. Existing streak
writes elsewhere (`auth`, `home`, `users`) move to it so there's one writer.

`tasksDue` / `tasksDone` for today: scheduled assessments live today for the student's batches + assignments due today
+ planner items scheduled today. Computed when the Today endpoint is read and stored on the row; finalised at day close.

### Background jobs (BullMQ `reports` / `reminders` queues)

- **21:00 IST — parent card push** to every parent with an `ACTIVE` link, one push per parent (summarising all children),
  in the parent's language. Skipped for days where nothing is due and nothing was done? **No**: send "No study today"
  honestly, but only if the child had something due or studied in the last 7 days (avoid spamming dormant families).
- **00:10 IST — close yesterday:** finalise tasksDue/Done, set `closedAt`.
- Nothing is pushed between 22:00 and 07:00 IST (queue-level guard, reused by Night Quiet later).
- Dev without Redis: an admin-only endpoint runs each job once.

### API: Today views (`modules/daily-loop`)

- `GET /me/today` (student): tasks (each with type, title, due, status, deep link), today's log, streak, and one
  "Sargow suggests" item when no tasks are due (10 questions from the last chapter touched, else the student's track).
- `GET /me/roles`: `{ student: bool, parentOf: [childSummary], teacherIn: [{orgId, orgName, batches}] }` so the app
  picks the home screen and shows a role switcher when there's more than one.
- `GET /family/children/:studentUserId/today` and `/week` (parent): the child's log + tasks with status + weak topics
  + pending homework, for today and the last 7 days.
- Teacher (tenant routes, `organizations/:orgId/teacher-today`, `TenantGuard`, scope = teacher's batches):
  `GET /` batches with today's tasks and finished/not-started/stuck counts;
  `GET /batches/:batchId` student list with status per task (stuck = scored < 40% or started but not submitted);
  `POST /nudges { taskId, studentProfileIds? }` push to not-finished students, once per task per student per day.
- `POST organizations/:orgId/scheduled-assessments/quick { batchId, topicId, questionCount = 10, dueAt }`:
  builds an org-owned `Quiz` from PUBLISHED questions in that topic (random, avoiding questions this batch saw in the
  last 7 days when enough exist), creates a `ScheduledAssessment` starting now, pushes the batch. Fewer than 5
  published questions → 422 with a clear message. Permission `assessment.create`.

### Push

Replace the legacy `fcm.googleapis.com/fcm/send` call in `fcm.client.ts` with FCM HTTP v1 (service-account JSON from
env, OAuth token cached). Production boot fails if push config is missing (`production-config.ts`). Mobile: add
`firebase_core` + `firebase_messaging`, register the token into the existing `DeviceToken` model on login, handle
notification taps as deep links. **Needs the user's Firebase project** (Android app id + service account).

### Mobile (Flutter)

- Onboarding asks "I'm a student / parent / teacher" (teacher only works if they are a `TEACHER` member of an org).
- Home shell picks the home by `GET /me/roles`; a role switcher in the header when more than one.
- **Student:** Today card at the top of the home dashboard; Me → Family (create/share invite, see linked parents,
  revoke); limited-mode banner with "Ask a parent to join".
- **Parent:** home = child cards (switch child), daily card, 7-day strip, pending homework, weak chapters; join-by-code
  screen with consent text; deep link `/join/:code`.
- **Teacher:** Today screen (batches → batch detail → students), "Assign quick quiz" sheet (batch, chapter, due time),
  Nudge button. Existing `/teach` live studio stays reachable.
- All new strings en + ml. Error states, no mock fallback; demo mode gets explicit fixtures only.

### Testing and docs

- Unit specs: invite accept/expiry/reuse, consent rules, limited-mode helper, log increments from each submit path,
  IST day boundary (23:59 vs 00:01), streak single-writer, quick-quiz builder (repeat avoidance, < 5 questions),
  nudge rate limit, job quiet hours.
- Authorization specs: parent without active link → 404; IDOR specs for every `teacher-today` and `quick` endpoint
  using `common/testing/tenant-idor.harness.ts`.
- `flutter analyze` + widget tests for the three home screens.
- New `docs/family-and-daily-loop.md`; update `docs/notifications.md`, `docs/mobile-app.md`, `docs/institute-exams.md`.

## Settled after builder review

- **Timeline (from the plan's checklist):** everything in this step must be beta quality by **15 Dec** ("finish the
  parent progress card, teacher homework assignment and the Pravasi parent invite"). Build order inside the step:
  push → family link + consent → study log → student Today → parent home → teacher Today + quick quiz.
- **Android only** for launch (plan: "Android first"). iOS, APNs and universal links are out of scope.
- **Existing parent pieces (architect's call):** the tenant `PARENT` membership with CHILDREN scope stays for the CRM
  (fees, attendance inside a centre). `FamilyLink` is the only gate for the new parent home. `UserProfile.parentShareEnabled`
  is deprecated: not read by the new endpoints, removed in a later cleanup.
- **Streak (architect's call):** only finished quizzes, mock tests, centre tests and submitted homework count. Reading-time
  heartbeats add `activeSeconds` but never move the streak (honest numbers). The single streak writer stays
  `progress/learner-tracking.ts`; `StudyLogService` calls it instead of duplicating it.
- **Stuck (architect's call):** uses the latest submitted attempt. Homework (not auto-scored) is never "stuck", only
  "not submitted" or "overdue".

### Decided by the user (2026-11-22)

- **Course → syllabus:** add optional `Course.examId` (a Track in the shared content tree) plus a "Syllabus" picker on
  the web course form. The teacher's chapter picker shows that Track's subjects/topics; when unset, the teacher browses
  the full tree (level → track → subject → chapter). "Sargow suggests" uses the batch Track, else the student's own track.
  Beta centres set this once during onboarding.
- **Birth year and limited mode:** any account without `birthYear` is asked for it once, on the next app open (a
  blocking but one-field sheet). Adults (18+) are never in limited mode. Under-18 accounts cannot buy anything in their
  own app; a linked, consenting parent buys from their own account for the child (the purchase grants the child's
  entitlement). The payments wiring itself stays in its own step; this step only enforces the block and the rule.
- **Invite landing:** the website gets a `/join/<code>` page (static; shows the code, a Play Store button and how to
  enter the code) plus Android App Links (`/.well-known/assetlinks.json`) so the link opens the app when installed.
  Beta families install through Play internal testing. Needs the user's Play Console account and the release signing
  key fingerprint for `assetlinks.json`.

## Left to the builder

Exact invite code alphabet, caps (open invites, parents per student), card copy and layout within brand rules,
heartbeat interval, whether `topicIds` is an array or a join table, how the role switcher looks, task ordering on Today.

## Depends on the user

- Firebase project (Android app registered, service-account JSON) before push can be tested end to end.
- Consent text (en + ml) and lawyer review of limited mode; a placeholder version `2026-11-draft` is used until then.
- Play Console account (internal testing track) and the release signing key, for beta installs and `assetlinks.json`.
