# Learning Management (Phase 3)

Institute LMS is **tenant-scoped** and separate from the global exam-prep `StudyMaterial` catalog.

## Capabilities

- Notes / materials with content types: TEXT, PDF, DOCUMENT, IMAGE, VIDEO_URL, EXTERNAL_LINK
- Content targeting: ORGANIZATION | BRANCH | COURSE | BATCH | STUDENT
- Workflow statuses reuse `ContentStatus` (DRAFT → … → PUBLISHED → ARCHIVED)
- Assignments (DRAFT / PUBLISHED / CLOSED)
- Submissions (NOT_STARTED / SUBMITTED / LATE / GRADED / RETURNED)
- Teacher grading with marks + remarks
- File storage abstraction (`STORAGE_DRIVER=local` today; S3-ready interface)

## Models

- `LearningMaterial` + `LearningMaterialTarget`
- `Assignment` + `AssignmentSubmission`
- `MediaAsset` extended with optional `organizationId`, `url`, `originalName`

## APIs

All require auth + `X-Organization-Id` and path/header org equality.

| Area | Paths |
|---|---|
| Media | `POST/GET /organizations/:orgId/media` |
| Materials | `GET/POST /organizations/:orgId/learning-materials` |
| | `GET/PATCH /organizations/:orgId/learning-materials/:id` |
| Assignments | `GET/POST /organizations/:orgId/assignments` |
| | `PATCH .../assignments/:id` |
| | `POST .../assignments/:id/submissions` |
| | `GET .../assignments/:id/submissions/mine` |
| | `PATCH .../assignments/:id/submissions/:sid/grade` |
| | `GET .../assignments/written-questions?topicId=&search=` (`assignment.create`) |

## Written homework (teacher marking, FR-ASM-06)

An assignment may carry one published `SHORT_ANSWER` / `LONG_ANSWER` question (`Assignment.questionId`; see "Written questions" in `docs/question-bank.md`). Helpers in `modules/lms/assignment-written.ts`.

- **Setting it:** `questionId` on create or update. Only published written questions with a usable model answer can be attached; teachers find them with `GET .../assignments/written-questions` (by chapter or stem search, 50 at most). The question cannot change once a student has handed in.
- **Students** see only the stem, `maxLength` and `pointCount` until their submission is `GRADED` or `RETURNED`; then `GET .../assignments/:id` adds the model answer, the points and `mySubmission.pointsHit`. A text answer is required and capped at 1000 characters (short) or 5000 (long).
- **Marking:** `PATCH .../grade` takes `pointsHit` (ticked point indexes). When `marksAwarded` is left out it is `round(maxMarks × ticked / points)`. A teacher may still type marks, and assignments without a question are graded by marks as before. Nothing can be marked before it is handed in. A resubmission clears the ticks and marks.
- **Teacher scope:** a batch teacher lists, opens and grades only their own batches' assignments; branch staff only their branch's (filtered in the Prisma `where`; out of scope is 404 on detail, 403 on grade).
- These marks are teacher marks for the institute only. They never reach quiz scores, ranks or leaderboards.
- **Mobile:** students use Institute → Homework (`/institute/homework`, detail `/institute/homework/:orgId/:id`); homework on the Today card opens its own page. Teachers open Mark answers on a homework task in the batch page (`/teach-today/:orgId/homework/:id`), tick points in a sheet and save.
- **Admin `/lms`:** the assignment form has a written question picker; the submissions panel shows the model answer and point checkboxes with the marks worked out.

## Permissions

- Teachers: `material.*`, `assignment.*`, `submission.read`
- Students: `material.read`, `assignment.read`, `submission.read/create`
- Owners/Admins: full tenant LMS set

## Admin

- `/lms` — publish batch notes, create/publish assignments, grade submissions

## Storage

```
STORAGE_DRIVER=local
STORAGE_BUCKET=sargow-dev
STORAGE_LOCAL_ROOT=./storage
```

Files are **not** stored in PostgreSQL; only metadata (`MediaAsset`) is.

## Migration

`apps/api/prisma/migrations/20261004160000_learning_management/`

## Seed

DEMO-INST includes a published batch note and a published assignment for `PSC-MORN`.
It also has **Fundamental Rights: written answer**, written homework (10 marks) with a published short answer question (5 marking points, en + ml). The demo student's answer is already handed in, so `teacher@sargow.local` can mark it straight away (Teach today → batch → Mark answers, or `/lms` in the admin panel). Re-seeding never overwrites marks already given. Marking locks the answer, so to try again, reset that submission row to `SUBMITTED` in the dev database.
