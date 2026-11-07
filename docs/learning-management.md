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

## Permissions

- Teachers: `material.*`, `assignment.*`, `submission.read`
- Students: `material.read`, `assignment.read`, `submission.read/create`
- Owners/Admins: full tenant LMS set

## Admin

- `/lms` — publish batch notes, create/publish assignments, grade submissions

## Storage

```
STORAGE_DRIVER=local
STORAGE_BUCKET=vidhyamithru-dev
STORAGE_LOCAL_ROOT=./storage
```

Files are **not** stored in PostgreSQL; only metadata (`MediaAsset`) is.

## Migration

`apps/api/prisma/migrations/20261004160000_learning_management/`

## Seed

DEMO-INST includes a published batch note and a published assignment for `PSC-MORN`.
