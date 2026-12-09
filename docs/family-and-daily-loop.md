# Family link and the daily loop

Spec: `docs/superpowers/specs/2026-11-22-daily-loop-design.md`. Modules: `apps/api/src/modules/family` (links, invites, minor rules) and `apps/api/src/modules/daily-loop` (roles, Today, study log, parent/teacher views, nudges, nightly jobs).

## Purpose and the loop

A learner opens the app to a short **Today** list, does it, and the people around them see the same facts:

1. **Student** opens Today (`/me/today`): live tests, homework, planner items and one suggested chapter. Study time is counted while a chapter is open; quizzes and homework update the day's log.
2. **Teacher** opens Teacher Today: per batch, who is done, stuck or not started; can assign a 5-20 question quick quiz on any published chapter and nudge students.
3. **Parent** sees the child's day and week and gets one evening card (9 pm IST push).
4. At 00:10 IST the day is closed with final counts.

Parents join by a code the student shares (`https://sargow.in/join/<code>`), so a family can use the app with no institute involved.

## Data model

| Model / field | Notes |
|---|---|
| `FamilyLink` | `parentUserId` + `studentUserId` (unique pair), `status` PENDING / ACTIVE / REVOKED, `source` INVITE or CENTRE, `consentAt`, `consentVersion`, `revokedAt`. Max 4 ACTIVE parents per child. |
| `FamilyInvite` | `code` (8 chars from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`), `expiresAt` (7 days), `usedAt`, `usedByUserId`. Max 3 open invites per student. |
| `DailyStudyLog` | One row per `(userId, IST date)`: `activeSeconds`, `quizzesDone`, `questionsAnswered`, `correctCount`, `tasksDue`, `tasksDone`, `topicIds`, `weakTopicIds`, `lastActivityAt`, `closedAt`. Written with one atomic upsert, so concurrent finishes add up. |
| `User.parentalConsentAt` / `parentalConsentByUserId` | Set when a parent confirms consent; cleared when the last consenting link is revoked. |
| `UserPreference.birthYear` | Write-once for the user (see rules). |
| `Course.examId` | Optional link from an institute course to a platform exam; drives the batch syllabus and the quick-quiz chapter picker. |

Migration: `20261122090000_*` (applied with `prisma migrate deploy`; see the migrations gotcha in `CLAUDE.md`).

## Routes

All routes need a JWT unless stated. Responses use the usual `{ success, data, requestId }` wrapper; error codes below are in `error.code`.

### Family (`/family`)

| Method | Path | Notes |
|---|---|---|
| POST | `/family/invites` | Student creates an invite; returns `{ id, code, url, expiresAt }`. 409 when 3 are open. |
| GET | `/family/invites` | The student's open invites. |
| DELETE | `/family/invites/:id` | Withdraw an unused invite. |
| POST | `/family/invites/:code/preview` | Child's first name and class for the consent screen. Throttled 10/min. 404 unknown, 410 used or expired. |
| POST | `/family/invites/:code/accept` | Body `{ consentVersion }`. Adults only (403 `PARENT_MUST_BE_ADULT`; the code is not used up, so the parent can set a birth year and retry). Creates an ACTIVE link with consent and sets the child's `parentalConsentAt`. Throttled 10/min. 410 already used or expired, 404 unknown, 400 accepting your own invite, 409 child already has 4 parents. |
| GET | `/family/links` | Links where the caller is parent or student. |
| DELETE | `/family/links/:id` | Either side may revoke. Clears the link's consent. If it was the child's consenting link, the child's consent moves to the earliest remaining consenting ACTIVE link (its `consentAt` and parent), or is cleared so the child is back in limited mode. |
| POST | `/family/links/:id/confirm` | Parent confirms a PENDING link (centre-created, or re-created after a revoke) with `{ consentVersion }`. Adults only (403 `PARENT_MUST_BE_ADULT`). 404 when the link was revoked meanwhile, 409 when the child already has 4 other ACTIVE parents. |

### Daily loop

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/me/roles` | JWT | `{ student, needsBirthYear, limited, parentOf[], pendingConfirmations[], teacherIn[] }`; drives the role switcher and home route. |
| GET | `/me/today` | JWT | `{ date, tasks[], log, streak }`. Task kinds TEST, HOMEWORK, PLANNER, SUGGESTED; status TODO / IN_PROGRESS / DONE / STUCK. |
| POST | `/me/study-time` | JWT | `{ seconds (1-60), topicId? }`. Throttled 4/min; returns `{ activeSecondsToday }`. Daily credit is capped (6 h). 400 for `seconds` above 60. |
| GET | `/family/children/:studentUserId/today` | active link | Same shape as `/me/today` for the child. A non-UUID id is a 404. |
| GET | `/family/children/:studentUserId/week` | active link | Last 7 IST days of log rows. |
| GET | `/organizations/:orgId/teacher-today` | `assessment.read` | Per batch (within the caller's scope): tasks with finished / not started / stuck counts. |
| GET | `/organizations/:orgId/teacher-today/batches/:batchId` | `assessment.read` | Students and their status per task. |
| POST | `/organizations/:orgId/teacher-today/nudges` | `assessment.update` | `{ taskId: "TEST:<id>" or "HOMEWORK:<id>", studentProfileIds? }`; returns `{ sent, skipped }`. |
| POST | `/organizations/:orgId/scheduled-assessments/quick` | `assessment.create` | `{ batchId, topicId, questionCount (5-20, default 10), dueAt }`. Builds an institute quiz from published questions of the chapter, avoiding recent repeats. |
| GET | `/organizations/:orgId/batches/:batchId/syllabus` | batch read | Subjects and chapters of the batch course's `examId` (PUBLISHED only; `examId: null` when the course has none). |
| POST | `/admin/daily-loop/run` | `notification.send` | `{ job: 'parent-cards' \| 'close-day' }`; returns `{ job, processed, sent? }`. |

`PATCH /users/me/preferences` accepts `birthYear` (write-once). `GET /leaderboard` now requires consent and omits limited users. Also consent-gated (`@RequiresConsent`): `POST /blogs/:id/comments`, `POST /reviews`, `POST /bookings`, `POST /bookings/:id/review`, `POST /live-classes/:id/enroll`, `POST /live-sessions/:id/join`. Read routes stay open.

### Error codes

| Code | HTTP | When |
|---|---|---|
| `PARENTAL_CONSENT_REQUIRED` | 403 | A limited user (minor, no parental consent) calls a consent-gated route (`@RequiresConsent`: leaderboard, blog comments, reviews, live-class booking, enrolment, review and join). |
| `PARENT_MUST_BE_ADULT` | 403 | Accepting an invite or confirming a link without an adult birth year (unknown counts as a minor). |
| `MINOR_PURCHASE_BLOCKED` | 403 | A minor, with or without consent, starts a platform purchase (`@AdultOnly`: subscriptions, paid live-class booking and enrolment). Institute fee checkout is exempt. |
| `BIRTH_YEAR_LOCKED` | 409 | `birthYear` already set and the new value differs (same value is accepted). |
| `QUIET_HOURS` | 409 | Nudge between 22:00 and 07:00 IST. |
| `TOO_EARLY` | 409 | `parent-cards` run on demand before 21:00 IST. Production only; dev and test allow it. |
| 410 | Gone | Invite already used or expired. |
| 409 | Conflict | Too many open invites, child already has 4 parents. |
| 404 | Not Found | Unknown code or link; any child, batch or task outside the caller's relationship or scope (anti-enumeration, never 403). |
| 422 | Unprocessable | Quick quiz chapter has fewer than 5 published questions. |

## Rules

- **IST day.** Every "today" is the India calendar day (`studyDayBounds` / `istDay`); never the server or device zone. Day numbers in `DailyStudyLog.date` are IST dates.
- **Minors.** Birth year unknown counts as a minor (fail closed); minor means `currentYear - birthYear < 18`. A minor without `parentalConsentAt` is in **limited mode**: no leaderboard, banner on the student home, consent-gated routes return `PARENTAL_CONSENT_REQUIRED`. Consent never unlocks platform purchases for minors.
- **Birth year is write-once.** Otherwise a child could declare themselves an adult and skip every guard. Corrections go through an admin.
- **Consent.** Only an adult parent's own action records consent (accept or confirm, with the consent checkbox and `consentVersion`); a minor or unknown-age caller gets `PARENT_MUST_BE_ADULT`. Revoking clears it and recomputes the child's consent from the remaining consenting links (limited mode returns when none is left); a revoked link that is re-linked by a centre returns to PENDING and the parent must confirm again.
- **Centre unlink.** When a centre removes a parent link (`ParentStudentLink` set INACTIVE) and that parent has no other ACTIVE centre link to the child in any institute, the CENTRE family link the parent never confirmed (`consentAt` null) is revoked, so the parent loses the child view. A link the parent confirmed stays.
- **Per-student lock.** `createInvite`, `acceptInvite`, `confirmLink` and `revokeLink` start their transaction with `pg_advisory_xact_lock(hashtext('family:' || studentUserId))` (always before the invite row lock), so the 3-open-invite and 4-parent caps hold under concurrency. `deleteInvite` is one guarded `deleteMany` (404 once used).
- **Quiet hours.** No learner pushes from 22:00 to 06:59 IST (`isQuietHour`): nudges are refused with `QUIET_HOURS`, the quick-quiz push is skipped (the quiz still shows in Today), the family-joined notice is written in-app only, parent cards stop mid-run if the window starts. In-app rows are unaffected. The family-joined notice is only sent when the link actually changed.
- **Notification language.** Family joined, nudges and the parent card store `{ en, ml }` in the row; the push goes out in the recipient's language (`UserPreference.preferMalayalam`). Nudge and quick-quiz pushes carry `route: /home`.
- **Nudges.** At most once per task, student and IST day. Concurrent calls are serialised with `pg_advisory_xact_lock(hashtext(taskId))` and the dedupe key `data.nudgeKey` on the `Notification` row (related entity `DailyNudge`); pushes go out after commit, only for rows actually inserted.
- **Honest numbers.** "Done" and "due" are always derived from one task list per IST day: due = tests live that day, homework due that day, homework in the overdue window not submitted before the day began, planner items; done = the tasks of that list finished within the day. The parent card, the parent and student cards on mobile (computed from the same list) and the nightly close use this; they never mix two sources. The server's incremental `tasksDone` counter can differ and is not shown.
- **Parent card.** One in-app row and push per parent per IST day (`cardKey` check under an advisory lock), only for ACTIVE-linked children who had something due or recent activity; stored in English and Malayalam, pushed in the parent's language. Safe to re-run.
- **Teacher scope.** Teacher Today and the quick quiz filter by the caller's branch/batch scope in the Prisma `where`; out-of-scope batches are 404.

## Jobs and environment

| Job | Schedule | What it does |
|---|---|---|
| Parent cards | 21:00 IST daily | `DailyLoopScheduler.sendParentCards` |
| Close day | 00:10 IST daily | `closeYesterday`: for every unclosed log up to yesterday, recompute `tasksDue`/`tasksDone` as of that row's day and set `closedAt` |

Both are `@nestjs/schedule` crons inside the API process.

| Variable | Meaning |
|---|---|
| `DAILY_LOOP_CRON_ENABLED` | `false` turns both crons off (for example on every API instance except one, or in tests). Default on. |
| `FCM_PROJECT_ID`, `FCM_SERVICE_ACCOUNT_JSON` | FCM HTTP v1 credentials (service-account JSON on one line). |
| `ALLOW_FCM_STUB` | Dev: push is stubbed without credentials. Production: boot fails when either credential is missing unless `ALLOW_FCM_STUB=true` is set explicitly (no push, warning at boot); a service account that does not parse also fails boot (its content is never printed). |

**Run a job by hand** (dev, no Redis or waiting for the cron):

```
POST /api/v1/admin/daily-loop/run   Authorization: Bearer <admin token>
{ "job": "parent-cards" }           -> { "job": "parent-cards", "processed": 1, "sent": 1 }
{ "job": "close-day" }              -> { "job": "close-day", "processed": 0 }
```

A second `parent-cards` run the same day reports `sent: 0`. Inside quiet hours it sends nothing. In production it returns 409 `TOO_EARLY` before 21:00 IST.

## Mobile

Routes and screens are listed in `docs/mobile-app.md` ("Roles, family invite and join" and "Today, parent home and study time"). In short: `/home` (student Today card), `/parent` and `/parent/child/:id`, `/teach-today` and `/teach-today/:orgId/batch/:batchId`, `/family`, `/join/:code`, `/onboarding`, `/splash`.

## Owner actions still needed

- **Firebase.** Create the Firebase project, download `google-services.json` into `apps/mobile/android/app/` (never commit it), and set `FCM_PROJECT_ID` and `FCM_SERVICE_ACCOUNT_JSON` on the API (production refuses to boot without them unless `ALLOW_FCM_STUB=true`). Until then device push paths are untested on a real handset.
- **Play Console and App Links.** Create the app (`com.sargow.app`), set up the release signing key (`android/key.properties`), then follow "App Links" in `docs/website.md`: add `assetlinks.json` with the release SHA-256 and point the join page button at the Play Store URL. Until then the join page links to https://sargow.in and invite links open the website.
- **Consent text.** The wording is a placeholder (`familyConsentBody`, `familyConsentCheckbox` in `app_strings.dart`, English and Malayalam). Replace it with the approved text and bump `familyConsentVersion` (currently `2026-11-draft`); the server stores whichever version the parent accepted.
- **Legal review.** Have a lawyer review the scope of limited mode (what a minor without parental consent can and cannot do) under DPDP.
- **Seed.** The demo parent (`parent@sargow.local`), its family link and the demo student's consent are seeded only when `NODE_ENV` is not `production`.
- **Secrets.** Remove the old `FCM_SERVER_KEY` from local `.env` files; it is no longer used.

## Known limitations

Deferred during review, none blocking:

- Family: invite preview answers 410 for a used or expired code and 404 for an unknown one, so it tells a guesser that a code once existed (an enumeration oracle, throttled 10/min).
- Study time: the heartbeat throttle (4/min) allows more credit than a 60 s ticker earns; the mobile ticker is the real limit. Topic ids are not checked to be published.
- Today: homework in the overdue window is capped at 20; SUGGESTED picks the last touched chapter arbitrarily and its title is an English server string; the parent week view can show `tasksDue` 0 until the child opens Today.
- Nudges and cards: a failed push still blocks a same-day retry (the row exists); per-student loops are sequential (large batches may hit the 5 s transaction timeout). The parent-card job is N+1 (task counts per child, one push language lookup per parent) and stops at the 22:00 quiet-hours cutoff, so parents late in a large run get no card that day.
- Teacher Today: the overview is unbounded for ORG-scope callers (every batch of the institute in one response).
- Quick quiz: not checked against the batch syllabus on the server; premium questions can land in a free institute quiz; the quick-quiz push text is English only; the admin exam select shows the first 100 exams.
- Mobile: no re-registration on FCM token refresh; the demo mode hides teacher screens; the nudge button stays disabled for a task after one successful nudge in the session.
- Existing endpoint, not part of this work: `POST /organizations/:orgId/scheduled-assessments/:id/submit` cannot find an attempt started through `/start` (it looks for attempts with no assessment id). The app submits through `POST /quizzes/:quizId/submit` with `attemptId`, which works.

## Parent privacy dashboard (DPDP)
- `GET /family/children/:id/privacy` (what is held: counts, consent date and version, diary only as a count), `GET .../export` (everything except the diary and the text of written answers, which only appear as self-marks; JSON, audited as `CHILD_DATA_EXPORTED`) and `DELETE .../data { confirm: "DELETE" }` (erases attempts, daily logs, topic progress, planner items, bookmarks, partner, promise, diary and streak; keeps the account, the family link and the consent record; audited as `CHILD_DATA_ERASED`). Every route needs an ACTIVE family link: anything else is 404.
- App: `/parent/privacy/:childId`, from "Privacy and data" on the parent home. Erase asks the parent to type DELETE. Withdrawing consent is the existing family-link revoke; it is not on this screen yet.

## Managed child profiles (FR-AUTH-06)

A parent can run a profile for a child aged 2 to 10 (KG to LP) who has no account of their own. Code: `family/managed-children.ts` (rules), `managed-children.service.ts`; the routes sit in `FamilyController`.

- A profile is a `users` row with `managedByUserId` set and no email, phone or password, so nobody can sign in as it. Creating one (`POST /family/managed-children { name, birthYear, consentVersion }`) records the parent's consent at that moment: an ACTIVE `FamilyLink` with source `MANAGED`, plus `parentalConsentAt`. Up to 5 per parent; the parent must be an adult; the birth year is write-once like any other.
- The parent PIN (`PUT /family/pin`, `GET /family/pin`) is 4 to 6 digits, not all the same and not a straight run, stored as a bcrypt hash on the parent's user row. Changing it needs the current one. Five wrong PINs lock it for 15 minutes (counted atomically); a right PIN resets the count.
- `POST /family/managed-children/:id/switch` (parent session) ends the parent's session and returns a new session for the child. It needs a PIN to be set, so there is always a way back. `POST /family/managed/leave { pin }` (child session) checks the parent's PIN, deletes the child's sessions and returns a new session for the parent. A child profile of anyone else, a removed one, or a non-profile all answer 404 or 403 the same way.
- `GET /me/roles` has `managed: true` for a profile. A child profile cannot set a PIN (it is a minor), change its birth year or create profiles.
- `DELETE /family/managed-children/:id` hides the profile, ends its sessions, revokes the link and sets an old `deletionRequestedAt`, so the nightly removal job erases and anonymises it. Removing a parent's own account does the same to every profile they run.
- Sessions of child profiles are mobile sessions like any other; the app also hides sign-out, the account tools and the birth-year setting while a profile is open.

App: Me → Child profiles (`/family/children`, `features/family/presentation/managed_children_screen.dart`). Open asks for a PIN first if none exists, syncs waiting offline answers, then swaps the stored tokens, forgets the phone-local data of the profile left behind (as sign-out does) and restarts the app's providers (`AppRestart`). In a profile, Me shows **Back to parent**, which asks for the PIN. A forgotten PIN is replaced by sending the account password instead of the current PIN (`PUT /family/pin { pin, password }`; the app's "Forgot the PIN?" link). Limits: forgetting local data drops unsent offline answers that could not be sent within 3 seconds; a parent who signed up with Google or a phone code has no password, so they cannot reset a forgotten PIN yet (needs an email or SMS code flow, which waits on SMTP and an SMS provider).

## Account deletion and leaderboard names

**Deletion (FR-AUTH-09).** `POST /users/me/deletion { password | code }` (code from `POST /users/me/deletion/code`), cancel with
`DELETE /users/me/deletion`; without the app, `POST /public/account-deletion/code` then `POST /public/account-deletion` (sargow.in/delete-account/).
A request cancels auto-pay first, signs out every device, removes push tokens and notifies an ACTIVE-linked parent. Sign-in during the
30 days returns `deletionPendingAt` and the app offers to keep the account. `AccountDeletionScheduler` (02:00 IST,
`ACCOUNT_DELETION_CRON_ENABLED=false` to stop) then removes learning data, family links, devices, comments and contact details and
anonymises the `users` row. Payments, bookings, audit logs and institute academic and fee records stay; on student and staff profiles
phone, address, photo and birth date are cleared. Staff accounts cannot delete themselves. Add new personal tables to
`modules/privacy/account-deletion.service.ts` (and learning history to `learner-data.ts`).

**Leaderboard names (FR-LDR-03).** Under-18s and unknown ages appear as `leaderboardNickname` (set with `PATCH /users/me/preferences`,
same rules as partner nicknames) or "Learner", never by display name. Use `publicName` in `leaderboards.service.ts`.
