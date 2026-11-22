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

FCM uses HTTP v1 (`FCM_PROJECT_ID` + `FCM_SERVICE_ACCOUNT_JSON`); tokens FCM reports as UNREGISTERED are set `isActive=false`. Without config, push is stubbed and in-app rows are still created.

## Admin

`/notifications` (also `/marketing`) — create/publish announcements, dispatch reminders, view inbox

## Clients

- **Admin** `/notifications` — create/publish announcements, dispatch reminders, inbox preview (presentation mode is explicit toggle only)
- **Flutter** `/notifications` — live inbox + mark read; home badge uses unread-count; device token registered on home/inbox load (install token until FCM SDK is wired)
- **Flutter** `/institute/inbox` — org announcements + org-scoped inbox

## Migration

Announcement / Notification / DeviceToken models ship in the baseline schema (`20261004000000_baseline`).

## Platform campaigns (admin P5)
Module `apps/api/src/modules/engage`. Panel pages: Engagement → Campaigns, Segments, Templates, Banners, Ads, Affiliates.

- **Segments** (`AudienceSegment`, `admin/segments`, `POST admin/segments/preview` for a live count): rules are ANDed: class level (via the exams of that level), chosen exams (`UserPreference.preferredExamIds`), plan (free/premium), language, active within / inactive for N days, age group (from `UserPreference.birthYear`; unknown age matches neither). Banned, suspended and deleted users are never included.
- **Templates** (`NotificationTemplate`, `admin/notification-templates`): title/body in en/ml/hi; `{{name}}` becomes the learner's name.
- **Campaigns** (`MarketingCampaign` + `CampaignDelivery`, `admin/campaigns`): channels PUSH, IN_APP, EMAIL. `POST :id/schedule` with `{scheduledAt}` schedules, an empty body sends now. `CampaignScheduler` runs every minute (`CAMPAIGN_CRON_ENABLED=false` turns it off). Each learner gets one delivery row per channel (unique), so sending resumes after a restart and email stops at `MAIL_DAILY_CAP` (default 300, Brevo free tier) and continues the next day. Stats: `GET :id/stats` (sent, failed, skipped, opened, clicked per channel, top failure reasons).
- **Opens and clicks:** reading an in-app campaign notification counts as opened; the app posts `POST campaigns/:id/events {type: opened|clicked}` when a learner taps a campaign link; email links go through `GET c/:deliveryId` (public, redirects) when `PUBLIC_API_URL` is set.
- **Email** (`MailService`, nodemailer): Brevo SMTP via `SMTP_*`; Mailpit in dev; production without `SMTP_HOST` fails closed (deliveries recorded as failed).
- **Ads** (`AdPlacement`, `admin/ad-placements`, permission `ads.manage`): learner `GET ads/config` returns nothing for premium learners; under-18s or learners with no birth year get `childDirected`, non-personalised, G-rated config (DPDP). Placements start switched off.
- **Banners** `admin/banners` (full CRUD; the old `GET banners` is the learner list). **Affiliates** `admin/affiliates` (+ `partner`), clicks per India day: `GET admin/affiliates/:id/clicks?from&to` (each public click also writes an `AffiliateClick` row).
