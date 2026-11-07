# Notifications & announcements (Phase 7)

## Models

- `Announcement` — org-scoped, audience `ALL_MEMBERS|BATCH|COURSE|ROLE`, status lifecycle
- `Notification` — extended with `organizationId`, `kind`, `announcementId`, related entity refs
- `DeviceToken` — FCM/device registration per user

## APIs

| Method | Path | Permission |
|---|---|---|
| POST | `/users/me/device-tokens` | JWT |
| DELETE | `/users/me/device-tokens` | JWT |
| GET | `/users/me/notifications` | JWT |
| GET | `/users/me/notifications/unread-count` | JWT |
| PATCH | `/users/me/notifications/:id/read` | JWT |
| POST | `/users/me/notifications/read-all` | JWT |
| GET | `/organizations/:orgId/announcements` | `announcement.read` |
| POST | `/organizations/:orgId/announcements` | `announcement.create` |
| POST | `/organizations/:orgId/announcements/:id/publish` | `announcement.publish` |
| GET | `/organizations/:orgId/notifications/inbox` | `announcement.read` |
| POST | `/organizations/:orgId/reminders/dispatch` | `notification.send` |
| POST | `/organizations/:orgId/scheduled-assessments/:id/results/notify` | `notification.send` |

## Reminders

Hourly cron (`@nestjs/schedule`) when `REMINDERS_CRON_ENABLED` is not `false`:

- Fee installments due within 3 days / overdue → student + linked parents
- Exams starting within 2 days → batch students
- Scheduled announcements with `publishAt <= now` → publish + deliver

FCM uses `FCM_SERVER_KEY`; without it, push is stubbed and in-app rows are still created.

## Admin

`/notifications` (also `/marketing`) — create/publish announcements, dispatch reminders, view inbox

## Clients

- **Admin** `/notifications` — create/publish announcements, dispatch reminders, inbox preview (presentation mode is explicit toggle only)
- **Flutter** `/notifications` — live inbox + mark read; home badge uses unread-count; device token registered on home/inbox load (install token until FCM SDK is wired)
- **Flutter** `/institute/inbox` — org announcements + org-scoped inbox

## Migration

Announcement / Notification / DeviceToken models ship in the baseline schema (`20261004000000_baseline`).
