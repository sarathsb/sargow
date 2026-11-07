# Multi-tenancy

Vidhyamithru uses a **shared PostgreSQL database** with tenant isolation via `organizationId`.

## Concepts

- `Organization` — institute tenant
- `OrganizationMembership` — user ↔ org with role (`OWNER|ADMIN|TEACHER|STUDENT|PARENT|STAFF`)
- `OrganizationMembershipPermission` — optional explicit tenant permissions
- `Branch` — institute branch
- `AcademicYear` — academic year (one `isCurrent` at a time per org)

## Request contract

Tenant-scoped routes require:

```
Authorization: Bearer <accessToken>
X-Organization-Id: <organizationUuid>
```

`TenantGuard` + `@RequireTenant()` + `@RequireOrgPermissions(...)` enforce:

1. authenticated user
2. active membership (or platform SUPER_ADMIN/ADMIN)
3. required tenant permissions
4. path org id matches header

## Platform vs tenant

- Platform permissions (global RBAC): e.g. `organization.create`
- Tenant permissions: `branch.*`, `academicYear.*`, `membership.*`, `organization.update`

Direct consumer learning (quizzes, question bank) remains available without an organization header.

## People & academic (Phase 2)

Tenant entities: `Course`, `Batch`, `StaffProfile`, `StudentProfile`, `BatchTeacher`, `BatchEnrollment`, `ParentStudentLink`.

See `docs/people-academic.md`.

## Learning management (Phase 3)

Tenant LMS entities: `LearningMaterial`, `LearningMaterialTarget`, `Assignment`, `AssignmentSubmission`, tenant `MediaAsset`.

See `docs/learning-management.md`.

## Institute exams (Phase 4)

Classroom/institute exams use **`ScheduledAssessment`** wrapping `Quiz`/`Attempt` (not the competitive `Exam` taxonomy).

See `docs/institute-exams.md`.

## Attendance (Phase 5)

See `docs/attendance.md`.

## Fees & payments (Phase 6)

See `docs/fees.md`.

## Notifications (Phase 7)

See `docs/notifications.md`.

## Reporting (Phase 8)

See `docs/reports.md`.

## Production hardening (Phase 9)

See `docs/production-hardening.md`.

## Flutter institute

See `docs/mobile-institute.md`.
