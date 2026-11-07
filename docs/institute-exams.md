# Institute Exams (Phase 4)

Classroom/institute exams use **`ScheduledAssessment`**, wrapping the existing `Quiz` / `Attempt` / `Question` engine.

The competitive taxonomy model `Exam` (PSC/SSC/…) is unchanged.

## Lifecycle

`DRAFT → SCHEDULED → LIVE → COMPLETED → ARCHIVED`

`effectiveStatus` is computed from schedule window on read (`SCHEDULED` before start, `LIVE` during window, `COMPLETED` after end).

## Features

- Batch eligibility via `BatchEnrollment`
- Duration + max attempts (server authoritative)
- Negative marking via `Quiz.negativeMark` (applied in `QuizzesService.submit`)
- Start / submit / review payloads compatible with Flutter quiz player shape
- Teacher results with rank + percentage

## APIs

`/organizations/:orgId/scheduled-assessments`

| Method | Path | Permission |
|---|---|---|
| GET/POST | `/` | `assessment.read` / `assessment.create` |
| GET/PATCH | `/:id` | `assessment.read` / `assessment.update` |
| POST | `/:id/start` | `assessment.attempt` |
| POST | `/:id/submit` | `assessment.attempt` |
| GET | `/:id/attempts/:attemptId/review` | `assessment.read` |
| GET | `/:id/results` | `assessment.results` |

Creating an assessment builds an institute-scoped `Quiz` (`quizType=INSTITUTE`, `organizationId` set) from published Question Bank IDs.

## Migration

`apps/api/prisma/migrations/20261004180000_exams_attendance/`
