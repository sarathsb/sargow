# Architecture

## Shape

Sargow starts as a **modular monolith**:

```
Flutter / Admin
      ↓
NestJS API (/api/v1)
      ↓
PostgreSQL (source of truth)
Redis / BullMQ (optional cache + jobs)
Object storage + CDN (media)
```

**Note:** The product database is **PostgreSQL via Prisma**. MongoDB is not used. Firebase is optional for push (FCM) only — authentication is Nest JWT sessions, not Firebase Auth.

Domain modules live under `apps/api/src/modules/*` with clear boundaries so any module can later become a service.

## Layering (API)

Controller → Service → Prisma repository access → PostgreSQL

Business rules stay out of controllers. Scoring, payments, and subscription activation are server-side only.

## Content lifecycle

`DRAFT → REVIEW → APPROVED → PUBLISHED → ARCHIVED`

Educational content and questions must not skip review in production workflows.

## AuthZ

JWT access + rotating refresh sessions.

Authorization is permission-based (`content.publish`, `analytics.read`, …), not role-name hardcoding. `SUPER_ADMIN` bypasses permission checks.

## Multi-exam / multi-language

Exams are data, not separate apps. Localized fields use JSON maps (`{ "en": "...", "ml": "..." }`).

## Scaling path

1. Single NestJS + Postgres  
2. Multiple API instances + PgBouncer + Redis  
3. Read replicas, BullMQ workers, analytics offload  
4. Extract hot modules only when measured need exists  

Do not introduce microservices, Elasticsearch, or AI infra until product metrics justify them.

## Multi-tenancy

Institutes are modeled as `Organization` tenants in the same PostgreSQL database.

See `docs/multi-tenancy.md`, `docs/organization-management.md`, and `docs/people-academic.md`.

Phase 2 adds courses, batches, students, staff/teachers, and parent links under each organization.

Phase 3 adds institute learning materials/notes (with targeting), assignments, submissions, grading, and a local object-storage abstraction. See `docs/learning-management.md`. Global exam-prep `StudyMaterial` remains separate.

Institute classroom assessments use `ScheduledAssessment` and reuse the existing Question/Quiz/Attempt engine (including negative marking). The existing `Exam` model remains the competitive-exam taxonomy (PSC/SSC/etc.). See `docs/institute-exams.md` and `docs/attendance.md`.

Phase 6 institute fees reuse the shared `Payment` model (`INSTITUTE_FEE` purpose) with Razorpay order/verify/webhook plus manual collection and receipts. See `docs/fees.md`.

Phase 7 adds institute announcements, in-app notifications, device tokens, and scheduled fee/exam reminders (FCM stub-capable). See `docs/notifications.md`.

Phase 8 adds tenant reporting/dashboard APIs. See `docs/reports.md`.

Phase 9 hardening notes live in `docs/production-hardening.md`.

## Password reset and emailed codes

`POST /auth/password/forgot` and `/auth/password/reset` (FR-AUTH-03). Codes live in `otp_challenges` with a `purpose`
(`LOGIN`, `RESET`, `DELETE`) so one never works for another: 6 digits, single use, 15 minutes, 5 tries
(`modules/auth/email-codes.service.ts`). Replies are the same whether or not the account exists. Needs SMTP; production
without it answers 503. Phone-only accounts cannot reset until an SMS provider exists.
