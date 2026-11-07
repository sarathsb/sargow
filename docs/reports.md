# Reporting & dashboards (Phase 8)

## APIs

`/organizations/:orgId/reports`

| Method | Path | Permission |
|---|---|---|
| GET | `/dashboard` | `report.dashboard` |
| GET | `/students/:studentProfileId` | `report.student` |
| GET | `/batches/:batchId` | `report.batch` |
| GET | `/exams` | `report.exam` |
| GET | `/memberships` | `report.dashboard` |

Dashboard aggregates students/staff/batches, fee pending/overdue/today, upcoming exams, open attendance sessions, low-attendance preview, and recent assessments.

## Admin

`/institute-dashboard` — institute ops snapshot + exam analytics
