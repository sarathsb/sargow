# Quiz Player (Phase 2)

## Endpoints consumed

- `GET /api/v1/quizzes/daily`
- `GET /api/v1/quizzes/:id`
- `POST /api/v1/quizzes/:id/start` (auth)
- `POST /api/v1/quizzes/:id/submit` (auth)
- `GET /api/v1/quizzes/:id/attempts/:attemptId/review` (auth)

## Backend adjustments (minimal)

Existing quiz module extended (not replaced):

- `start` always returns `{ attempt, questions, resumed, serverNow }`
- Expired in-progress attempts auto-submit on start
- Parallel starts (double tap, retry) share one attempt: quiz, mock and scheduled-assessment start take an advisory lock; the later request gets `resumed: true`
- A submit updates only that learner's leaderboard rows, shortly after the response; rank is computed on read. The hourly job rebuilds overall and recently attempted exam boards
- `submit` is idempotent for already-submitted attempts
- `submit` accepts `markedForReview`
- Server duration expiry → `AUTO_SUBMITTED`
- Review payload with correct answers only after submission
- New review route for reloading results

## Flutter routes

- `/quiz` list/daily entry
- `/quiz/:quizId` intro + confirmation
- `/quiz/:quizId/play` player
- `/quiz/:quizId/result` server result
- `/quiz/:quizId/review` answer review

## Known limitations

- Mid-attempt answers are kept in Flutter memory (not autosaved to API yet)
- Refresh-token retry is not implemented; expired sessions prompt re-login
- Option questions (MCQ, multiple correct, true/false) and typed answers (NUMERIC, FILL_BLANK: a text field, saved 0.7 s after typing stops; see `docs/question-bank.md`). Short and long written answers are not supported yet

## Offline quizzes (BR-19)

- `POST /quizzes/:id/offline` makes an `OfflinePack` (`offline_packs`): the served question ids for this learner, valid 30 days. It returns `{ packId, expiresAt, quiz, questions }`, with questions in the same playable shape as `start` (no keys). Refused (403): institute papers, the daily quiz, quizzes with a closing time, quizzes not open yet. Premium (403) and `maxAttempts` are also checked here and again at sync. At most 30 unused packs per learner (409); expired unused packs are deleted first.
- `POST /quizzes/offline/:packId/submit` with `{ answers, startedAt?, finishedAt?, timeTakenSec? }` creates the attempt (metadata `offline: true`, `offlinePackId`) and scores it through the normal `submitAttempt`, so scoring, XP and leaderboards are the same as online. It is idempotent: a retry of a synced pack returns the same result (pack `attemptId`, advisory lock `offline:<packId>`). Someone else's pack is 404; an expired, never-synced pack is 410.
- The phone's times are not trusted: start and finish are clamped between the pack's creation and now, and time taken can't exceed that span (`offline-pack.ts`).
- Deleting a learner's data removes their packs (`privacy/learner-data.ts`).

Rules and tests: `quizzes/offline-pack.ts`, `offline-pack.spec.ts`. App side: `docs/mobile-app.md` → Offline downloads.

In the learner web panel, open an eligible quiz and choose **Save quiz offline**. **Downloads** keeps the served questions and answers in the current browser. Reopen the panel in the same signed-in browser session to continue, then use **Sync and view results** when connected. Web quizzes and mock tests accept typed answers. When a quiz supports instant feedback, **Check answer** locks that answer and reveals the server's verdict.

The chapter's **Written practice** tab lets learners write an answer, compare it with the published model answer, and save a self-check against its marking points. The **Mistake book** in Practice shows due questions and a daily set of up to five. Learners can report a question during practice or review.

## Daily 10, guest play, standing and district board
- **Daily 10:** hourly job (India time) creates one quiz per published exam that has at least 10 published free questions, unless a daily quiz already exists. Questions used in the last 14 days are avoided. Turn off with `DAILY_QUIZ_CRON_ENABLED` (see `.env.example`).
- **Guest play:** `GET /public/daily` and `POST /public/daily/:id/check`, no sign-in, throttled, nothing stored. It serves the latest *past* daily quiz, so it cannot leak today's answers.
- **Mock standing:** the mock result carries `standing {rank, total, percentile}` from each learner's best score; null with fewer than two learners.
- **District board:** `GET /leaderboard?district=<name>`. Learners opt in with `PATCH /users/me/preferences {district}` (null leaves). Minors appear as "Learner".
- **Score sharing:** the result screen shares a picture of the score card, which names nobody.

## Institute quizzes
Quizzes with an `organizationId` start only on `POST /organizations/:orgId/scheduled-assessments/:id/start`, which checks the batch, the window and the attempt limit. `POST /quizzes/:id/start` only resumes the attempt that route opened (404 otherwise), `GET /quizzes/:id` returns nothing unless the quiz was set for the caller's batch, and search and the Today suggestion list platform quizzes only. Spec: `modules/quizzes/quizzes.idor.spec.ts`.
