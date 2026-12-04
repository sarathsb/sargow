# Production completion, phase 3: security and settings

**Goal:** Close admin plan P6 (§4.14). Branch `feature/production-p3`, built test-first, inline.

**Spec:** `docs/superpowers/specs/2026-12-04-production-completion-design.md` (phase 3), `docs/admin-redesign-plan.md` §4.14.

Not in scope: TOTP (backlog, D7). Audit log filters already exist.

## Tasks

1. **Lockout and new-device alert** (`auth`): `User.failedLoginCount`, `lockedUntil`. Every 5th failure locks for 15 min, doubling, capped at 24 h; success, password reset and `POST admin/users/:id/unlock` clear it. Session stores a user-agent fingerprint; a sign-in from an unseen one emails the user.
2. **Password re-entry**: `POST auth/reauth` gives a 5-minute token bound to the session, signed with a separate key, sent as `X-Reauth-Token`. `@RequireReauth()` on refunds, role changes, staff invites and exports (403 `REAUTH_REQUIRED`).
3. **Roles**: `roles.code` becomes text; role create, edit, delete; permission matrix; staff invite (account without a password, sets it with "Forgot password"). Nobody grants a permission or role they do not hold; only a super admin touches `SUPER_ADMIN`. The seed no longer restores permissions staff removed.
4. **Sessions**: own list and revoke; staff list and revoke (`session.manage`).
5. **Settings and maintenance**: `system_settings`; `admin/settings` (`settings.manage`); maintenance mode returns 503 `MAINTENANCE` to learners. Staff, sign-in, health and payment webhooks keep working. `GET public/maintenance` gives the message.
6. **Admin UI**: password dialog on `REAUTH_REQUIRED`, Staff and roles page, Sessions, Settings, unlock button.
7. **App**: maintenance screen with retry, en and ml.
8. **Docs and full check.**

## Review focus

1. A re-auth token used as an access token: rejected.
2. A staff member with `user.roles` makes themselves super admin: refused.
3. Settings read fails: learners are not locked out.
4. Maintenance on: a Razorpay webhook still lands.
5. Parallel wrong passwords: the counter is incremented in the database, not in memory.

## Calls

- Device fingerprint is the user agent, so two phones running the app look the same. A per-install device id is the upgrade.
- A locked account says so, which reveals it exists; registration already does.
