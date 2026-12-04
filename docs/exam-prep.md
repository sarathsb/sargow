# Exam prep (PSC and SSLC)

App: Home or Me → **Exam prep** (`/exam-prep`). The learner picks a competitive exam or a high school class.
Design: `docs/superpowers/specs/2026-12-04-psc-sslc-design.md`.

## What content staff must add

| Feature | Where in the admin panel |
|---|---|
| SSLC subjects and chapters | Taxonomy (not seeded) |
| Past questions | Questions → import, with `year`, `paper_code`, question number; publish them |
| A previous or model paper | Mock tests → new: set **Exam paper** and year, time and negative mark; Questions → Pick by rules with the paper code (keeps paper order, up to 100 per rule); publish |
| Current affairs quiz | Quizzes → type **Current affairs** with a date; shown from that date for 7 days. Leave the exam empty to show it for every exam |
| Exam dates | Exam dates: type from the official notice, tick **Show to learners** |
| Formula sheets | Study materials → kind **Formula and definition sheet** (PDF) |

Mock tests are **premium by default**: untick *Premium only* for free papers.

## API

| Endpoint | Use |
|---|---|
| `GET /mock-tests?paperType=ANY\|PREVIOUS\|MODEL&examSlug=` | papers, newest year first |
| mock result and review | now include `subjects[]` (right, wrong, skipped, score, max) |
| `GET /questions/pyq/most-asked?trackSlug=` | chapters by number of past questions |
| `GET /quizzes/current-affairs?examId=` | latest quiz of the last 7 days, or null |
| `GET /exam-notices?trackSlug=`, `POST/DELETE /exam-notices/:id/follow` | dates and reminders |
| `/admin/exam-notices` (`content.publish`, audit logged) | manage dates |
| `GET /study-materials?kind=FORMULA_SHEET&examId=` | sheets |
| `POST /me/coach/final-plan {trackSlug}` | 30 planner tasks: weak, then most asked chapters; a full paper every 7th day. Running it again replaces unfinished tasks |

Reminders run at 9:00 IST, 3 days and 1 day before a followed date (off when `DAILY_LOOP_CRON_ENABLED=false`).
The A+ target is kept on the phone and compares with quiz accuracy; it is not a grade prediction.
