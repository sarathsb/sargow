# Question Bank CMS

Admin question-bank management for Vidhyamithru.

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
