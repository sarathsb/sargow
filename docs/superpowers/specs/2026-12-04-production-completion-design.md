# Production completion: design

4 Dec 2026. Status: **waiting for approval**.

## Why

The owner wants Sargow finished to production quality: an admin console that feels enterprise-grade, working dark mode, and no half-built features. Launch is 1 January 2027, and learners come first.

## What is wrong today (checked 4 Dec)

- `/system` crashes: `audit.map is not a function`.
- 20 routes still render in the old design: analytics, comments, question import, question preview, question review, live classes, teachers, all institutes, roles, system, and 10 institute CRM pages. They stay light in dark mode.
- `docs/admin-redesign-plan.md`: P0–P5 done; P6 (security and settings) and P7 (reports, support, partners, CRM restyle) not done.
- No account deletion (FR-AUTH-09), no password reset (FR-AUTH-03), no login lockout.
- The main leaderboard shows the real display name of minors who have parental consent (FR-LDR-03 says nickname only).

Not audited yet: learner features in the mobile app against the SRS. Phase 4 starts with that audit.

## Goals

1. Nothing crashes and the whole console is usable in dark mode.
2. Launch blockers for learners are closed.
3. The existing admin plan (P6, P7) is finished and `legacy.css` is deleted.

## Non-goals

- BRD releases R3 and R4 (KG–UP and UG–PG content, live contests, doubt forum, snap and solve, WhatsApp, iOS, white-label).
- Importing past papers or writing content.
- Anything in `apps/learner`.
- New infrastructure or services.

## Approaches

| Option | Order | Trade-off |
|---|---|---|
| **A. Launch first (chosen by owner)** | Quick fixes, learner blockers, security, admin rebuild | Safe for 1 January; the console looks finished later |
| B. Admin first | Admin rebuild, security, learner blockers | Console looks finished soonest; launch blockers wait |
| C. Whole BRD | R1–R4 | Cannot be finished before launch |

## Phases

Each phase gets its own plan, is built test-first, and ships on its own. Work happens on a branch from `master`. Nothing is committed or pushed until the owner asks.

### Phase 1: Quick fixes

- Fix the System page: read the audit log's `{ items, meta }` shape.
- Add dark values for the `.legacy` colour variables and replace hard-coded light colours there. This is temporary and goes away in phase 5.

**Done when:** every route in the navigation loads without error, and in dark mode no old page has a light panel or unreadable text (checked page by page in the browser).

### Phase 2: Learner launch blockers

**Account deletion (FR-AUTH-09)**

- In the app: Settings → Delete account. Confirm with the password, or an emailed code for accounts without one.
- The account is signed out everywhere and marked for deletion. It is removed 30 days later by a nightly job. Signing in during those 30 days offers to cancel.
- Removal erases learning data (the same set as the family erase, plus everything else personal) and strips name, email, phone, password and device tokens. Payment and audit records stay, with no personal details.
- A page on sargow.in lets someone request deletion without the app (Play Store requirement), using an emailed code.
- An active auto-pay subscription is cancelled at the time of the request.

**Password reset (FR-AUTH-03)**

- "Forgot password" in the app and the admin console: a 6-digit code by email, single use, valid 15 minutes.
- Same reply whether or not the account exists. A successful reset signs out every session.
- Phone-only accounts cannot reset until an SMS provider exists.

**Leaderboard names (FR-LDR-03)**

- Under-18s (and unknown age) never appear by display name. They appear by a leaderboard nickname, or "Learner" if they have none. Nicknames use the existing nickname rules.
- Applies to every leaderboard, including district.

**Done when:** API specs cover each rule above, app strings exist in English and Malayalam, and the flows are tried against the local API.

### Phase 3: Security and settings (admin plan P6, §4.14)

Login lockout (5 failures, 15 minutes, doubling; staff can unlock), password re-entry before refunds, role changes and exports, new-device email alert, role and permission editing, staff invite and session management, audit log filters, system settings, maintenance mode (with the app screen).

**Done when:** the P6 acceptance criteria in the admin plan pass. TOTP two-factor stays on the backlog, as that plan decided.

### Phase 4: Learner feature audit

Compare the mobile app with the SRS "must" requirements for release R1 and give the owner a gap list. Gaps are fixed only after the owner picks them.

### Phase 5: Console rebuild (admin plan P7)

In this order: platform pages (system, roles, analytics, comments, question import/preview/review, live classes, teachers, institutes), then reports and exports, support inbox, parent links, institute seats, and the 10 CRM pages last. CRM pages get the new shell, theme and DataTable only, with no new features.

Every page: DataTable for lists, loading, empty and error states, permission gate, light and dark checked.

**Done when:** the P7 acceptance criteria pass, `legacy.css` and `FeaturePages.tsx` are deleted, and `npm run verify` and the end-to-end tests pass.

## What only the owner can supply

Code can be complete without these, but the product cannot go live: Razorpay live keys, SMTP login (needed for reset and deletion codes), SMS provider, production hosting and settings (`docs/production-checklist.md`), real exam content with reuse rights.

## Calls made here (change any)

- Reset by emailed code rather than a link: no web reset page needed.
- Under-18s may delete their own account; a linked parent is notified.
- Leaderboard nickname is optional and separate from the study-partner nickname.
- Phase order within the rebuild: platform before CRM.
