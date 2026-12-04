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
- Publishing validates MCQ structure server-side.
- Important transitions write `AuditLog` entries.
- Re-run `npx prisma db seed` to attach new question permissions to roles.

## Import from CSV

Admin → Question bank → **Import CSV** (`/content/questions/import`). Pick the exam, upload a UTF-8 CSV and every row is checked (dry run). **Import** saves all rows as **DRAFT** in one transaction, or nothing if any row has a problem. Up to 500 rows per file. Template: `apps/admin/public/question-import-template.csv`.

| Column | Required | Notes |
|---|---|---|
| `stem_en` / `stem_ml` | `stem_en` | |
| `option_a_en` … `option_h_en` (+ `_ml`) | A and B | Fill in order, no gaps |
| `correct` | yes | Letter, e.g. `B`; `A;C` for `MULTIPLE_CORRECT` |
| `type` | no | `MCQ` (default), `MULTIPLE_CORRECT`, `TRUE_FALSE` |
| `difficulty` | no | `EASY`, `MEDIUM` (default), `HARD` |
| `subject`, `topic` | no | Names under the chosen exam; case and spaces don't matter |
| `explanation_en` / `explanation_ml` | no | Needed before publishing (see below) |
| `year`, `source`, `tags` (`;`-separated), `is_premium` (yes/no) | no | |

- Unknown columns are an error, so typos are caught.
- Text with `�` means Excel saved in the wrong encoding: use **Save as CSV UTF-8**.
- The same question twice in one file is flagged. Questions already in the bank are not checked.
- API: `POST /admin/questions/import` (`question.create`) with `{ examId, dryRun (default true), rows }`. It returns `{ total, valid, created, errors: [{ row, errors[] }] }`. A refused import returns 200 with `created: 0`, because the error filter only passes `message` through. Code: `questions.import.ts` (row checks), `QuestionsService.importQuestions`.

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
