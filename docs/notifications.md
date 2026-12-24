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

FCM uses HTTP v1 (`FCM_PROJECT_ID` + `FCM_SERVICE_ACCOUNT_JSON`, client in `fcm.client.ts`); tokens FCM reports as UNREGISTERED are set `isActive=false`. Without config, push is stubbed in dev and in-app rows are still created. Production boot fails without both settings (or with a service account that does not parse) unless `ALLOW_FCM_STUB=true` is set explicitly; then nothing is pushed and boot logs a warning. Sends go per token with at most 10 requests in flight. The old `FCM_SERVER_KEY` is no longer used.

## Daily loop notifications

See `docs/family-and-daily-loop.md` for the rules. In short:

- `NotificationsService.createNotificationRows(tx, params)` inserts the in-app rows inside a caller's transaction and returns them; `pushForRows(rows)` sends the pushes afterwards, only for rows actually inserted. `notifyUsers` is the two steps together. Callers that need dedupe (nudges, parent cards) take an advisory lock with `tx.$executeRaw` (not `$queryRaw`: the lock returns `void`), check, insert, and push after commit.
- **Quiet hours** (`daily-loop/quiet-hours.ts`, `isQuietHour(now)`): no learner pushes 22:00-06:59 IST. Nudges return 409 `QUIET_HOURS`; the quick-quiz push is skipped; the parent card job stops. In-app rows are still written where the flow allows.
- **Parent card:** one `ParentCard` notification per parent per IST day at 21:00 IST (`data.cardKey` = `card:<parentId>:<date>`, route `/parent`), summarising each ACTIVE-linked child (minutes, tasks done/due). Run on demand with `POST /admin/daily-loop/run {job:'parent-cards'}`.
- **Nudges:** `POST /organizations/:orgId/teacher-today/nudges` writes a `DailyNudge` row per student (`data.nudgeKey` = `nudge:<taskId>:<studentProfileId>:<date>`), at most one per task, student and IST day.
- Push taps are routed by `data.route` (`pushRouteFor` in the mobile app accepts known app routes only).

## Admin

`/notifications` (also `/marketing`) — create/publish announcements, dispatch reminders, view inbox

## Clients

- **Admin** `/notifications` — create/publish announcements, dispatch reminders, inbox preview (presentation mode is explicit toggle only)
- **Flutter** `/notifications` — live inbox + mark read; home badge uses unread-count; device token registered on home/inbox load (install token until FCM SDK is wired)
- **Flutter** `/institute/inbox` — org announcements + org-scoped inbox
- **Learner web** `/notifications` — all/unread inbox filters, live updates through the notification socket, supported in-app links and mark read. `/notification-preferences` edits phone push categories and quiet hours for the same account. Vite's local API proxy forwards WebSocket upgrades.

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

## Learner push preferences (FR-NTF-01)

- `PATCH /users/me/preferences` takes `mutedPushKinds` (any of GENERAL, ANNOUNCEMENT, EXAM_REMINDER, FEE_REMINDER, RESULT, ATTENDANCE, LIVE_CLASS; SYSTEM can't be muted) and `quietFromHour` / `quietUntilHour` (IST 0-23, may wrap midnight; both null turns them off).
- `pushForRows` drops recipients who muted the row's `kind` or are inside their own quiet hours (`notifications/push-preferences.ts`). The inbox row is still written. Rows without a kind are never muted. The platform-wide 22:00-07:00 quiet hours still apply on top.
- App: Settings, **Notification settings** (`features/notification_prefs`).

## Push settings and live socket (2026-12-03)

- Panel: Engagement, **Push settings** (`GET/PUT /admin/notification-settings`, `campaign.manage`). Stored in the `feature_flags` row `notifications.settings`; cached 30 s.
- Switches: phone push (everything sent through `pushForRows`; campaigns are not affected), instant in-app alerts, exam reminders (up to 3 hours), parent daily card, weekly parent report, institute fee/exam reminders. Hours are IST, 7 to 21.
- Socket: `ws(s)://<api>/api/v1/realtime`. The client sends `{token}` first and gets `{type:"ready"}`, then `{type:"notification"}` (no content). Closed after 15 minutes so the app signs in again. Held in memory per API process: with several instances or a separate worker, apps fall back to loading on open. Campaign in-app messages do not ping it yet.
