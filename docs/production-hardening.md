# Production hardening (Phase 9)

## Completed in this pass

- `@RequireOrgPermissions` always implies `@RequireTenant` (fail closed)
- `TenantGuard` registered in `OrganizationsModule`
- `GET /organizations/:id` returns uniform `404` when unauthorized (no membership oracle)
- Platform org list uses `organization.read`
- Dedicated `POST .../branches/:branchId/archive` with `branch.archive`
- Reminder dispatch is idempotent per day/half-day window
- Payment webhook + FCM operate in stub mode without secrets

## Done in follow-up pass

- CI workflow: `.github/workflows/ci.yml`
- Flutter institute tab: fees, attendance, exams, inbox
- Fee receipts list + manual refund API
- Admin org switcher sync via `vm:org-changed` event
- `GET /organizations/:orgId/students/me`

## Still recommended before production

The go-live gate is now `docs/production-checklist.md` (config, resilience, security, compliance, load/chaos).

1. Start Docker Desktop and run `npm run docker:up` then `npm run db:setup`
2. Configure `RAZORPAY_*`, `FCM_PROJECT_ID` + `FCM_SERVICE_ACCOUNT_JSON`, production JWT secrets
3. Switch storage from local to S3/R2 (`STORAGE_DRIVER=s3` + `S3_*` credentials)
4. Wire Redis/BullMQ for heavy notification fan-out
5. Backups, monitoring/APM, structured log shipping
6. FCM HTTP v1 migration (legacy key API is transitional)

## Ops toggles

| Env | Purpose |
|---|---|
| `REMINDERS_CRON_ENABLED` | Set `false` to disable hourly reminder cron |
| `FCM_PROJECT_ID`, `FCM_SERVICE_ACCOUNT_JSON` | Push delivery via FCM HTTP v1 (stub without them) |
