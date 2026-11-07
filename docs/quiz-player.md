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
- Only MCQ interaction is implemented in the player UI
