# People & Academic Structure (Phase 2)

## Models

- `Course` — institute course catalog
- `Batch` — branch + academic year + course offering
- `StaffProfile` — teacher/staff profile linked to `User` + membership
- `StudentProfile` — student profile linked to `User` + membership
- `BatchTeacher` — teacher ↔ batch assignment
- `BatchEnrollment` — student ↔ batch enrollment
- `ParentStudentLink` — parent user ↔ student profile (scoped)

## APIs (tenant-scoped)

All require `Authorization` + `X-Organization-Id`, and path `:orgId` must match the header (`assertPathOrg`).

| Method | Path | Permission |
|---|---|---|
| GET/POST | `/organizations/:orgId/courses` | `course.read` / `course.create` |
| PATCH | `/organizations/:orgId/courses/:courseId` | `course.update` |
| GET/POST | `/organizations/:orgId/batches` | `batch.read` / `batch.create` |
| GET/PATCH | `/organizations/:orgId/batches/:batchId` | `batch.read` / `batch.update` |
| POST | `/organizations/:orgId/batches/:batchId/teachers` | `batch.assignTeacher` |
| POST | `/organizations/:orgId/batches/:batchId/students` | `student.update` |
| GET/POST | `/organizations/:orgId/students` | `student.read` / `student.create` |
| GET/PATCH | `/organizations/:orgId/students/:studentId` | `student.read` / `student.update` |
| GET/POST | `/organizations/:orgId/staff` | `staff.read` / `staff.create` |
| PATCH | `/organizations/:orgId/staff/:staffId` | `staff.update` |
| GET/POST | `/organizations/:orgId/parents` | `parent.read` / `parent.link` |
| PATCH | `/organizations/:orgId/parents/:linkId/unlink` | `parent.unlink` |

## Isolation rules

- Shared DB + `organizationId` on every entity
- Path/header org mismatch → `403`
- Parent role: student list/get limited to linked students only
- Creating student/staff/parent ensures `OrganizationMembership` with role templates

## Admin

- `/people` — courses, batches, teacher assignment, students, staff, parent links
- Uses active institute from switcher (`vm_organization_id`)

## Seed (DEMO-INST)

- Course `PSC-DEG`, batch `PSC-MORN`
- Teacher `teacher@vidhyamithru.local` / `Teacher@12345`
- Student `student@vidhyamithru.local` / `Student@12345`

## Migration

`apps/api/prisma/migrations/20261004140000_people_academic_structure/`
