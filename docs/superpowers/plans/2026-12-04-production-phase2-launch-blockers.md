# Production completion, phase 2: learner launch blockers

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Children are never named on leaderboards, learners can reset a password, and anyone can delete their account.

**Architecture:** Server rules first, then the app, admin sign-in and website. Reset and deletion share one emailed-code service built on `OtpChallenge`. A removed account keeps its `users` row, anonymised, because payments cascade from it.

**Tech Stack:** NestJS 11, Prisma 6, Jest; Flutter + Riverpod + Dio; React 19 admin; static Vite website.

**Spec:** `docs/superpowers/specs/2026-12-04-production-completion-design.md` (phase 2)

## Global Constraints

- Codes: 6 digits, stored hashed, single use, valid 15 minutes, 5 wrong tries, 60 s between sends, 5 sends per 10 minutes.
- Forgot password and web deletion reply the same whether or not the account exists, including during cooldown.
- Deletion grace period: 30 days.
- Never log codes. `debugCode` only when `allowOtpDebug` allows it. Production without SMTP fails closed (503).
- App and website strings in English and Malayalam.
- Migrations: hand-written with `migrate diff`, then `migrate deploy`. Never reset the dev DB.
- Do not touch `apps/learner`. Commit and push only when the owner asks; "Commit" steps below mean stop and ask.

## Review Focus

1. A reset code used to sign in through `otp/verify` (or a login code used to reset): rejected.
2. Learner with payments reaches day 30: payment rows survive, with nothing that names them.
3. The purge job runs twice, or two instances run it: one removal, no error.
4. Cancelling auto-pay fails at Razorpay during a deletion request: nothing is marked for deletion and the learner sees an error.
5. A child registers a parent's or classmate's name as a nickname: the existing nickname rules apply; staff can hide the user as today.

---

### Task 1: Children are never named on leaderboards

**Files:**
- Modify: `apps/api/src/modules/leaderboards/leaderboards.service.ts` (+`leaderboards.service.spec.ts`)
- Modify: `apps/api/prisma/schema.prisma` (`UserPreference.leaderboardNickname String? @map("leaderboard_nickname")`) + migration
- Modify: `apps/api/src/modules/users/users.service.ts` and its preferences DTO (+`users.service.spec.ts`)
- Modify: `apps/mobile/lib/features/leaderboard/presentation/leaderboard_screen.dart`, `core/i18n/app_strings.dart`

**Interfaces (produces):** `publicName(user): string` in `leaderboards.service.ts`: adult → `displayName ?? 'Learner'`; under 18 or unknown → `leaderboardNickname ?? 'Learner'`. Adult test is `isMinor` from `family/minor-rules.ts`.

- [ ] **Step 1: Failing tests:** `shows a consented child by nickname, never display name`; `shows "Learner" for a child with no nickname`; `shows an adult's display name`; both for the main and district lists; `rejects a nickname that checkNickname refuses` (400); unconsented minors stay left out of the main list.
- [ ] **Step 2:** `npm run test:api -- leaderboards users`, expect FAIL.
- [ ] **Step 3: Implement.** Validate with `checkNickname` from `partner/nickname.ts`; empty string clears. Add the field to the family export. Check `mock-tests`, `quizzes` and `guest-quiz` leaderboard outputs for names and use `publicName` wherever one is returned.
- [ ] **Step 4:** Tests PASS. In the app, a "Leaderboard nickname" row on the leaderboard screen edits it.
- [ ] **Step 5:** Commit (ask): `fix: never name children on leaderboards`

### Task 2: Emailed codes and password reset API

**Files:**
- Create: `apps/api/src/modules/auth/email-codes.service.ts` (+spec), `password-reset.spec.ts`
- Modify: `auth.service.ts`, `auth.controller.ts`, `auth.module.ts` (provide `MailService`), `dto/auth.dto.ts`
- Modify: `schema.prisma` (`OtpChallenge.purpose String @default("LOGIN")`) + migration

**Interfaces (produces):**
- `EmailCodesService.send(email: string, purpose: 'LOGIN' | 'RESET' | 'DELETE', userId?: string): Promise<{ debugCode?: string }>`
- `EmailCodesService.consume(email: string, purpose, code: string): Promise<void>`, throws `UnauthorizedException`
- `POST /auth/password/forgot { email }` → `{ sent: true }`; `POST /auth/password/reset { email, code, password }` (password ≥ 8, bcrypt 12) → `{ reset: true }`. Both public and throttled.

- [ ] **Step 1: Failing tests:** `does not accept a RESET code for login, or the reverse`; `code works once`; `code expires after 15 minutes`; `locks after 5 wrong tries`; `unknown email gets the same reply and no mail`; `reset revokes every session`; `suspended or banned account cannot reset`; `503 when mail is not configured`.
- [ ] **Step 2:** `npm run test:api -- auth email-codes password`, expect FAIL.
- [ ] **Step 3: Implement.** `requestOtp` and `verifyOtp` filter `purpose: 'LOGIN'`. Emails are matched lower-case and trimmed. A reset also sets `emailVerified`. Unknown address: return before creating a challenge. Subject "Your Sargow code".
- [ ] **Step 4:** Tests PASS; one real send seen in Mailpit if Docker is running, otherwise say so.
- [ ] **Step 5:** Commit (ask): `feat: password reset by emailed code`

### Task 3: Forgot password in the app and admin

**Files:**
- Create: `apps/mobile/lib/features/auth/presentation/forgot_password_screen.dart`, `apps/mobile/test/features/auth/forgot_password_test.dart`
- Modify: `login_screen.dart`, `core/config/app_router.dart` (route `/forgot-password`, reachable signed out), `app_strings.dart`
- Create: `apps/admin/src/features/auth/pages/ForgotPasswordPage.tsx`
- Modify: `LoginPage.tsx`, `App.tsx` (route `/forgot-password`)

- [ ] **Step 1: Failing widget tests:** `asks for email, then code and new password`; `shows the server error and keeps the email`; `send is disabled while a request runs`.
- [ ] **Step 2:** `cd apps/mobile && flutter test test/features/auth`, expect FAIL.
- [ ] **Step 3: Implement** both screens: two steps (email; code + new password), then back to sign-in with a success message.
- [ ] **Step 4:** `flutter analyze && flutter test`, `npm run build:admin && npm run test:admin` PASS; try the admin page in the browser, light and dark.
- [ ] **Step 5:** Commit (ask): `feat: forgot password screens`

### Task 4: Account deletion API and removal job

**Files:**
- Create: `apps/api/src/modules/privacy/account-deletion.service.ts`, `account-deletion.controller.ts`, `account-deletion.scheduler.ts` (+spec), `learner-data.ts`
- Modify: `privacy.service.ts` (use `learner-data.ts`), `privacy.module.ts`, `auth.service.ts` (`issueTokens`), `leaderboards.service.ts`
- Modify: `schema.prisma` (`User.deletionRequestedAt DateTime? @map("deletion_requested_at")`, `anonymisedAt DateTime? @map("anonymised_at")`) + migration

**Interfaces (produces):**
- `learnerDataDeletes(prisma, userId): PrismaPromise[]`: the family-erase list, shared.
- `POST /users/me/deletion/code` (emails a code, for accounts without a password)
- `POST /users/me/deletion { password? , code? }` → `{ deleteAfter: string }`
- `DELETE /users/me/deletion` → `{ cancelled: true }`
- `POST /public/account-deletion/code { email }`, `POST /public/account-deletion { email, code }` (public, throttled)
- Sign-in responses add `deletionPendingAt?: string` (the date it will be removed).
- `AccountDeletionService.purgeDue(now: Date): Promise<{ removed: number }>`, cron daily 02:00 Asia/Kolkata.

**Removal rules**
- Delete: everything in `learnerDataDeletes`, plus preference, XP, sessions, device tokens, notifications, campaign deliveries, OTP challenges, leaderboard entries, bookmarks, downloads, comments, likes, content reviews, family links and invites, admin notes about the user.
- Unlink (set userId null): analytics events, affiliate clicks, support tickets.
- Anonymise the user: email, phone, passwordHash null; displayName "Deleted user"; `isActive` false; `deletedAt`, `anonymisedAt` set.
- Keep: payments, subscriptions, live bookings, coupon redemptions, audit logs, institute academic and fee records. On student and staff profiles null phone, address, photo and date of birth; set memberships inactive.
- Teacher profile: status suspended, headline and bio cleared.

- [ ] **Step 1: Failing tests:** `wrong password does not schedule`; `request revokes sessions and removes device tokens`; `cancels auto-pay first, and schedules nothing if that fails`; `no auto-pay is not an error`; `signing in during grace returns deletionPendingAt`; `cancel clears the request`; `purge ignores requests younger than 30 days`; `purge keeps payments and anonymises the user`; `second purge removes nothing`; `staff accounts with admin roles cannot delete themselves` (403); `under-18 request notifies the linked parent`; `pending accounts are left off leaderboards`; public routes reply the same for unknown email.
- [ ] **Step 2:** `npm run test:api -- account-deletion privacy`, expect FAIL.
- [ ] **Step 3: Implement.** Claim each account in the purge with `updateMany where anonymisedAt: null` inside the transaction. One failed account is logged and skipped, not fatal. Audit `ACCOUNT_DELETION_REQUESTED`, `_CANCELLED`, `ACCOUNT_REMOVED` with no personal fields. `cancelAutopay` throwing `NotFoundException` means there is nothing to cancel.
- [ ] **Step 4:** `npm run test:api && npm run build:api` PASS.
- [ ] **Step 5:** Commit (ask): `feat: account deletion with 30-day grace`

### Task 5: Delete account in the app

**Files:**
- Create: `apps/mobile/lib/features/account_deletion/{data,presentation}/`, `apps/mobile/test/features/account_deletion/delete_account_test.dart`
- Modify: `features/more/presentation/more_screens.dart` (`SettingsScreen`), `core/config/app_router.dart`, `app_strings.dart`, the sign-in flow

- [ ] **Step 1: Failing widget tests:** `needs the password or code before the button enables`; `signs out after success and shows the removal date`; `shows keep-my-account after sign-in when deletion is pending`; `hidden in demo mode`.
- [ ] **Step 2:** `flutter test test/features/account_deletion`, expect FAIL.
- [ ] **Step 3: Implement.** Screen says what is removed, what is kept (payment records) and the 30 days. Pending sign-in shows a dialog: "Keep my account" (cancels) or "Sign out".
- [ ] **Step 4:** `flutter analyze && flutter test` PASS.
- [ ] **Step 5:** Commit (ask): `feat: delete account from the app`

### Task 6: Deletion page on sargow.in

**Files:**
- Create: `apps/website/delete-account/index.html`, `src/delete-account.ts`, `delete-account.test.ts`
- Modify: `vite.config.ts` (input, like `join`), `public/_headers` (`no-store`, `no-referrer`), `docs/website.md`, `docs/production-checklist.md`

- [ ] **Step 1: Failing tests:** `sends the email then the code to the two public routes`; `shows the same message for any email`; `says it is unavailable when VITE_API_BASE_URL is missing`; `shows an error when the request fails`.
- [ ] **Step 2:** `npm run test:website`, expect FAIL.
- [ ] **Step 3: Implement**, bilingual client-side and `noindex` like `join`. New env `VITE_API_BASE_URL`. Checklist: add `https://sargow.in` to the API's `CORS_ORIGINS`, set SMTP, give Play Console the page URL.
- [ ] **Step 4:** `npm run test:website && npm run build:website` PASS; full flow tried against the local API.
- [ ] **Step 5:** Commit (ask): `feat: account deletion page`

### Task 7: Docs and full check

- [ ] **Step 1:** Update `docs/family-and-daily-loop.md` (deletion, nickname) and add reset and deletion to `docs/architecture.md` auth notes.
- [ ] **Step 2:** `npm run verify`, `npm run test:website`, `flutter analyze`, `flutter test`. Expected: all PASS.
