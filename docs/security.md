# Security and settings (admin plan P6)

**Lockout.** Every 5th wrong password locks sign-in: 15 minutes, doubling, capped at 24 h (429). A correct sign-in, a password
reset or `POST /admin/users/:id/unlock` (`user.suspend`) clears it. Per-IP throttles stay as before. A locked account says so.

**New-device alert.** Sessions store a user-agent fingerprint; a sign-in from an unseen one emails the user (never the first one).
Phones running the app share a user agent, so they are not told apart; a per-install device id would fix that.

**Password re-entry.** `POST /auth/reauth { password }` returns a 5-minute token bound to the session, sent as `X-Reauth-Token`.
Add `@RequireReauth()` to any new refund, role or export route (403 `REAUTH_REQUIRED`) and list it in `reauth.routes.spec.ts`.
The console's `api()` and `downloadFile()` ask for the password and repeat the call; do not use raw `fetch` for these.

**Roles.** `roles.code` is text. `GET/POST/PATCH/DELETE /admin/roles`, `GET /admin/permissions` (`role.manage`), `POST /admin/staff/invite`
(`user.roles`; the person sets a password with "Forgot password"). Nobody grants or removes a permission they do not hold; only a
super admin touches `SUPER_ADMIN`. The seed gives existing roles only permissions that are new in that run, so console edits survive.

**Sessions.** Own: `GET /auth/sessions`, `DELETE /auth/sessions/:id`. Staff: `GET /admin/sessions`, `DELETE /admin/sessions/:id` (`session.manage`).

**Maintenance mode.** `GET/PATCH /admin/settings` (`settings.manage`, table `system_settings`). While on, `MaintenanceGuard` answers
503 `MAINTENANCE` to everyone without a staff role; sign-in, health, payment webhooks, feature flags, the deletion page and
`GET /public/maintenance` stay open. Instances pick up a change within 10 s. Institute admins with no platform staff role are locked out too.
The app shows `MaintenanceGate` (`features/maintenance`).

**Institute admin is web-only (FR-AUTH-08).** The app sends `X-Client: mobile`; sign-in stores `client: "mobile"` in the
session's `deviceInfo` and the JWT strategy exposes it as `user.client`. `TenantGuard` answers 403 to a mobile session on any route
whose `@RequireOrgPermissions` includes a permission outside the teacher, student and parent templates
(`isWebOnlyPermission` in `organizations/org-permissions.ts`), before resolving the tenant. Sessions created before this change
count as web until the person signs in again. The header can be left out by a non-app client; it keeps the app honest, it is not a
security boundary.

**Deploy.** Run `prisma migrate deploy` then the seed (new permissions `role.manage`, `session.manage`, `settings.manage`).

## Request logs

The API and worker log JSON through `nestjs-pino` (`common/logging/logger-options.ts`). Every request gets an id, returned in `x-request-id` and the response body, including errors raised by guards. A caller's id is kept only if it is 8 to 64 letters, digits, `-` or `_`. Request logs hold method, path and status: no headers, bodies, query strings or addresses. Unhandled errors are logged with their message and stack, which can contain values from the failing operation. Health checks are not logged. `LOG_LEVEL` sets the level (default `info`).
