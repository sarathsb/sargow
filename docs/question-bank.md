# Question Bank CMS

Admin question-bank management for Sargow.

## Lifecycle

`DRAFT → REVIEW → APPROVED → PUBLISHED → RETIRED`

`RETIRED` is the schema archive state (not a separate `ARCHIVED` enum).

## Permissions

Uses existing RBAC (`permissions` table), extended with:

- `question.read`
- `question.create`
- `question.update`
- `question.review`
- `question.approve`
- `question.publish`
- `question.archive`

## Admin APIs

Base: `/api/v1/admin/questions`

- `GET /` list + filters
- `GET /:id` detail/preview
- `POST /` create
- `POST /bulk-publish` `{ ids }` (1–100): takes each question from Draft, Review or Approved to Published, with the same rules and audit entries as the single actions. Needs `question.update`, `question.approve` and `question.publish`. Returns `{ published, failed: [{ id, message }] }`; a refused question keeps its status. In the panel: select rows in the question list, then **Publish**.
- `PATCH /:id` update
- `DELETE /:id` soft delete
- `POST /:id/submit-for-review`
- `POST /:id/approve`
- `POST /:id/publish`
- `POST /:id/unpublish`
- `POST /:id/archive`

Taxonomy helpers:

- `GET /api/v1/admin/taxonomy/exams`
- `GET /api/v1/admin/taxonomy/subjects?examId=`
- `GET /api/v1/admin/taxonomy/topics?subjectId=`

## Learner reports

- Learner: `POST /api/v1/questions/:id/reports` `{ reason, details? }` (signed in, 10 a minute). Published questions only. One open report per learner per question; a repeat returns `alreadyReported: true`.
- Editors: `GET /admin/questions?reported=true` (most reported first; every list item has `openReportCount`), `GET /:id/reports` (`question.read`, never says who reported), `POST /:id/reports/close` `{ status: RESOLVED | REJECTED }` (`question.update`).
- In the panel: **Reported** in the question bank, then open a question to see and close its reports.
- A reported question stays live. To fix it: unpublish, edit, approve, publish, then mark the reports resolved. Past attempts are not re-scored, so an old review can show a corrected answer beside the old mark.

## Unpublished questions in tests

New quiz, mock and scheduled attempts include only published questions, and record the set in `Attempt.metadata.questionIds`. Attempts in progress or submitted keep their set. A paper with no published question cannot be started and is left out of the quiz and mock lists; counts and total marks shown there exclude unpublished questions.

## Admin UI

- `/content/questions` list
- `/content/questions/new` create
- `/content/questions/:id` preview
- `/content/questions/:id/edit` edit
- `/content/questions/:id/review` review checklist

## Notes

- No Prisma schema migration was required; existing `Question` / `QuestionOption` / `Tag` models were reused.
- Publishing validates MCQ structure server-side, and a valid `answerSpec` with no options for NUMERIC / FILL_BLANK (`validateAnswerShape`).
- Important transitions write `AuditLog` entries.
- Re-run `npx prisma db seed` to attach new question permissions to roles.

## Import from CSV

Admin → Question bank → **Import CSV** (`/content/questions/import`). Pick the exam, upload a UTF-8 CSV and every row is checked (dry run). **Import** saves all rows as **DRAFT** in one transaction, or nothing if any row has a problem. Up to 500 rows per file. Template: `apps/admin/public/question-import-template.csv`.

| Column | Required | Notes |
|---|---|---|
| `stem_en` / `stem_ml` | `stem_en` | |
| `option_a_en` … `option_h_en` (+ `_ml`) | A and B | Fill in order, no gaps |
| `correct` | option types | Letter, e.g. `B`; `A;C` for `MULTIPLE_CORRECT` |
| `type` | no | `MCQ` (default), `MULTIPLE_CORRECT`, `TRUE_FALSE`, `NUMERIC`, `FILL_BLANK` |
| `answer` | typed types | `NUMERIC`: the number (`60`, `1,250`, `-3.5`). `FILL_BLANK`: accepted answers separated by `\|` (`Arabian\|അറബിക്കടൽ`) |
| `tolerance`, `unit` | no | `NUMERIC` only: allowed difference either way (default 0) and a unit shown in review |
| `answer_ml`, `points` | written types | `SHORT_ANSWER` / `LONG_ANSWER`: `answer` (+ `answer_ml`) is the model answer, `points` the marking points separated by `\|`. Malayalam points can be added in the editor |
| `difficulty` | no | `EASY`, `MEDIUM` (default), `HARD` |
| `subject`, `topic` | no | Names under the chosen exam; case and spaces don't matter |
| `explanation_en` / `explanation_ml` | no | Needed before publishing (see below) |
| `year`, `source`, `tags` (`;`-separated), `is_premium` (yes/no) | no | |

- Unknown columns are an error, so typos are caught.
- Text with `�` means Excel saved in the wrong encoding: use **Save as CSV UTF-8**.
- The same question twice in one file is flagged. Questions already in the bank are not checked.
- API: `POST /admin/questions/import` (`question.create`) with `{ examId, dryRun (default true), rows }`. It returns `{ total, valid, created, errors: [{ row, errors[] }] }`. A refused import returns 200 with `created: 0`, because the error filter only passes `message` through. Code: `questions.import.ts` (row checks), `QuestionsService.importQuestions`.

## Typed-answer questions (NUMERIC, FILL_BLANK)

The learner types the answer instead of picking an option. These questions have **no options**; the key is `Question.answerSpec` (JSON, server-only, never in any learner response):

- `NUMERIC`: `{ "value": 60, "tolerance": 0, "unit": "km/h" }`. Right when the typed number is within `value ± tolerance`. Commas and a leading `.` are accepted; words or units typed by the learner are not.
- `FILL_BLANK`: `{ "accepted": ["Arabian", "അറബിക്കടൽ"] }` (1–10 answers, each up to 200 characters). Matching ignores case, extra spaces and surrounding punctuation or quotes. Write every spelling you will accept.

The typed text travels in `selectedKeys` as its only element (capped at 200 characters), so save, check, lock and resume work as for option questions. Review and instant check return `correctAnswer` (the number with unit and ±, or the first accepted answer) next to the usual `correctKeys` (empty for typed questions). Scored in `scoring.ts`, helpers in `quizzes/typed-answers.ts`. A key that doesn't parse marks nothing right.

Supported in the quiz player, mock tests, the mistake book and guest play. Past-paper practice (`/questions/pyq/practice`) still lists option questions only. Admin: the question form has **Number answer** and **Fill in the blank** types. Short and long written answers come with descriptive answers (F4).

## Written questions (SHORT_ANSWER, LONG_ANSWER)

Practised with **self-check** (FR-ASM-06): the learner writes an answer, then sees the model answer and the marking points and ticks the ones they covered. `answerSpec` holds `{ model: { en, ml? }, points: [{ en, ml? }, …] }` (1–10 points, each up to 300 characters; the model answer up to 5000). Published written questions need a valid spec and no options.

- **Never in quizzes or tests**, so self-marks can't reach scores, ranks or leaderboards. Every quiz pool and picker filters with `QUIZZABLE` (`modules/written/written-spec.ts`): Daily 10, the assessment builder and generator, institute quick quizzes and scheduled assessments.
- Learner API (`modules/written`, needs parental consent for minors): `GET /written?topicId=` (chapter list with own progress, never the key), `GET /written/:id` (the key only once the learner has written something), `POST /written/:id/answer { text }` (up to 1000 characters for short, 5000 for long; a new try clears the old ticks), `POST /written/:id/check { pointsHit: [indexes] }`. Premium questions need premium.
- Stored in `WrittenAnswer` (one row per learner and question: latest text, ticked points, tries). Deleted with the learner's data; the parent export carries the self-marks but not the text, which stays the child's own like the diary.
- Admin: the question form has **Short written answer** and **Long written answer** types, with a model answer and marking points per language. Teacher marking for institute batches: see "Written homework" in `docs/learning-management.md`.

## Publishing rule

A question can't be published without an English explanation (`assertPublishable`). Learners see it after they answer.

## Starter content

`apps/api/prisma/content/kerala-psc.ts` (loaded by `prisma/seed-content.ts` during `prisma db seed`):
- **Exams:** six Kerala PSC exams. LDC is published; LGS, VEO, Degree prelims, CPO and Secretariat Assistant are drafts with subjects only, waiting for editors.
- **LDC:** 10 subjects, 10 chapters with notes, and 29 original practice questions with explanations (source "Sargow practice set", not previous-year papers).
- **Safe to re-run:** existing exams, subjects and chapters are not overwritten, and questions are matched by exam, chapter and English text.

## Past-paper source and answer key
Optional on every question: `paperCode`, `paperQuestionNo`, `examDate` (YYYY-MM-DD), `keyStatus` (`PROVISIONAL` or `FINAL`), `paperUrl`, `keyUrl` (https only), beside `year` and `source`. CSV columns: `paper_code, question_no, exam_date, key_status, paper_url, key_url`. Learners see them in quiz review and PYQ cards.

Import real papers only after their reuse terms are confirmed and a person has checked the answers.

## Answer-key checks
`GET /admin/questions?reported=true&reportReason=WRONG_ANSWER`, or the Reason filter on the Reported queue. Staff cannot flag a key themselves yet.
