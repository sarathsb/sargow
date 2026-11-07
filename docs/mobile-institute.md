# Flutter institute surfaces

Bottom-nav **Institute** tab (`/institute`) for student/parent institute workflows.

## Screens

| Route | Purpose |
|---|---|
| `/institute` | Pick active org + hub |
| `/institute/fees` | Assignments, installment checkout, receipts |
| `/institute/attendance` | Student attendance summary (`students/me`) |
| `/institute/exams` | List/start scheduled assessments |
| `/institute/inbox` | Announcements + org inbox |

## API dependencies

- `X-Organization-Id` header from secure storage
- `GET /organizations/mine`
- `GET /organizations/:orgId/students/me`
- Fees / attendance / announcements / scheduled-assessments endpoints from Phases 4–7

Login as `student@vidhyamithru.local` / `Student@12345` after seed for demos.
