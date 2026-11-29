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

### Quick quiz

`POST /organizations/:orgId/scheduled-assessments/quick` (permission `assessment.create`) lets a teacher assign a short quiz to a batch in one step: `{ batchId, topicId, questionCount (5-20, default 10), dueAt }`. `dueAt` must be in the future and within 14 days (400 otherwise). The server picks published questions from the chapter (`topicId` must be a PUBLISHED topic; avoids questions the batch recently had) and creates the institute quiz and a scheduled assessment, returning `{ scheduledAssessmentId, quizId, questionCount }`. Errors: 404 batch outside the caller's scope or unknown chapter, 422 when the chapter has fewer than 5 published questions. Students see it in Today (`/me/today`); batch students get a push except in quiet hours (22:00-07:00 IST).

### Course syllabus

`Course.examId` optionally links a course to a platform exam. `GET /organizations/:orgId/batches/:batchId/syllabus` returns that exam's PUBLISHED subjects and chapters (`{ examId: null, subjects: [] }` without a link); the admin course form has an exam select, and Teacher Today's quick-quiz sheet uses the syllabus (falling back to the Learn content tree). See `docs/family-and-daily-loop.md`.

Creating an assessment builds an institute-scoped `Quiz` (`quizType=INSTITUTE`, `organizationId` set) from published Question Bank IDs.

## Migration

`apps/api/prisma/migrations/20261004180000_exams_attendance/`
