# Attendance (Phase 5)

## Models

- `AttendanceSession` — unique per org + batch + date + title
- `AttendanceRecord` — unique per session + student (`PRESENT|ABSENT|LATE|EXCUSED`)

## APIs

`/organizations/:orgId/attendance`

| Method | Path | Permission |
|---|---|---|
| POST | `/sessions` | `attendance.mark` |
| GET | `/sessions` | `attendance.read` |
| GET | `/sessions/:id` | `attendance.read` |
| PUT | `/sessions/:id/records` | `attendance.mark` |
| PATCH | `/sessions/:id/close` | `attendance.close` |
| GET | `/students/:studentProfileId/summary` | `attendance.read` |
| GET | `/batches/:batchId/report` | `attendance.read` |

## Visibility

- Teachers/admins: full batch access
- Students: own records only
- Parents: linked students only
- Percentage treats PRESENT + LATE + EXCUSED as present-like; low attendance threshold 75%

## Admin

`/exams-attendance` — schedule exams + take attendance + batch report
