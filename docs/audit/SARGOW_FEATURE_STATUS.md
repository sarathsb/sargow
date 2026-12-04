# Sargow feature status

Audit date: 2026-12-04. Branch `master`, commit `76ce190` (same as `origin/master`).

Status: Complete, Partial, Broken, Mock or placeholder, Missing, Out of scope, Unknown. Verification is tracked separately; "Complete" does not mean exercised end to end. API calls made directly count as Component verified, not E2E. "Flutter web" results are from a browser run and do not prove Android behaviour.

Requirement sources: [BRD](../product/BRD.md), [SRS](../product/SRS.md). The inventory is feature-level, not a line-by-line check of every SRS requirement.

## Totals (104 rows)

| Status | E2E verified | Component verified | Code inspected | Blocked | Not run | Total |
|---|---|---|---|---|---|---|
| Complete | 12 | 44 | 4 | 1 | 0 | 61 |
| Partial | 4 | 4 | 4 | 5 | 0 | 17 |
| Broken | 2 | 3 | 0 | 0 | 0 | 5 |
| Mock or placeholder | 1 | 1 | 1 | 0 | 0 | 3 |
| Missing | 0 | 3 | 12 | 0 | 0 | 15 |
| Out of scope | 0 | 0 | 0 | 0 | 1 | 1 |
| Unknown | 0 | 0 | 1 | 1 | 0 | 2 |
| Total | 19 | 55 | 22 | 7 | 1 | 104 |

After the patch (rows below are updated): Complete 62, Partial 19, Broken 3, Mock or placeholder 2, Missing 15, Out of scope 1, Unknown 2. Total 104. Patch state: uncommitted worktree on `master` `76ce190`; not deployed.
The totals table above is the baseline audit.

## Account

| ID | Feature | Role and platform | Entry point | Expected (source) | Status | Verification | Evidence | Findings |
|---|---|---|---|---|---|---|---|---|
| F-001 | Public website and waitlist | Visitor, web | sargow.in | Landing pages load; waitlist stores signups (BRD M1, docs/website.md) | Complete | Component verified | website tests 62/62 and build pass; public /, /psc/, /sslc/ returned 200. Waitlist submit not sent to production | - |
| F-002 | Guest 10-question quiz | Visitor, mobile | /try | Play without account (practice plan) | Complete | Component verified | GET /public/daily 200 locally; mobile screen not played | - |
| F-003 | Email sign-up | Learner, mobile | /register | Account created (FR-AUTH) | Complete | Component verified | API 201 (J1); app form not driven | - |
| F-004 | Email sign-in | Learner, Flutter web | /login | Signed in, onboarding shown | Complete | E2E verified | Flutter web run on local API reached /onboarding | - |
| F-005 | Session restore after restart | Learner, Flutter web | app start | Stays signed in (FR-AUTH) | Complete | E2E verified | Full page reload went splash to /home; refresh rotation 201, reused token 401 | - |
| F-006 | Logout and token revocation | Learner, API | /auth/logout | Refresh token dies | Complete | Component verified | Refresh after logout 401 | - |
| F-007 | Login lockout | All, API | /auth/login | Throttle repeated failures (docs/security.md) | Complete | Component verified | Attempts 6 and 7 and the correct password returned 429 | - |
| F-008 | Password reset | Learner, mobile/web | /forgot-password | Code by email, new password works | Partial | Component verified | Patch: mailed code reset works locally (Mailpit), old session rejected; real email untested | SG-001 |
| F-009 | Phone OTP sign-in | Learner | /auth/otp/request | OTP by SMS/WhatsApp (FR-AUTH) | Partial | Code inspected | API only, debug code only; no provider and no app screen | SG-015 |
| F-010 | Google sign-in | Learner, mobile | login screen | Sign in with Google | Partial | Blocked | Code present; needs configured client IDs and a device | - |
| F-011 | Signed-in devices | Learner, mobile | /devices | List and sign out sessions (FR-AUTH-02) | Complete | Component verified | Flutter widget test passes; not opened in a running app | - |
| F-012 | Account deletion | Learner, mobile/API | /delete-account | 30-day grace deletion (FR-AUTH-09) | Complete | Component verified | Local: request 201, old token 401, sign-in during grace allowed by design. Nightly purge not run | - |
| F-013 | Account deletion web page | Visitor, web | sargow.in/delete-account/ | Page reachable (Play policy) | Broken | E2E verified | Patch: works locally by link and URL; public URL still 404 until website deploy | SG-004 |
| F-014 | Privacy policy and terms | All | none found | Published policy (DPDP, Play) | Missing | Code inspected | No page or link found in website or app | SG-005 |
| F-015 | Onboarding | Learner, Flutter web | /onboarding | Preferences saved; home opens | Partial | E2E verified | Patch: Malayalam applies at once (Flutter web); no school-class choice | SG-022 |
| F-016 | Profile avatar | Learner | none | Avatar (FR-PRF-01) | Missing | Code inspected | No avatar field found | SG-017 |
| F-017 | Child profiles and PIN | Parent, mobile | none | Managed child profiles (FR-AUTH-06) | Missing | Code inspected | Prior audit and search | SG-017 |
| F-018 | Family invite, link and consent | Parent/learner, mobile | /family, /join/:code | Linked after consent (DPDP) | Complete | Component verified | API and Flutter unit tests pass; flow not driven end to end | - |
| F-019 | Under-18 purchase block | Minor, API | /subscription/create | Refused | Complete | Component verified | 403 MINOR_PURCHASE_BLOCKED for a child and for an account with no birth year | - |
| F-020 | Invite deep link opens app | Parent, Android | sargow.in/join/* | Link opens the app | Partial | Component verified | assetlinks.json returns 404 (documented as not yet published) | SG-023 |

## Learning

| ID | Feature | Role and platform | Entry point | Expected (source) | Status | Verification | Evidence | Findings |
|---|---|---|---|---|---|---|---|---|
| F-021 | Home dashboard | Learner, Flutter web | /home | Today card and shortcuts load | Complete | E2E verified | Rendered from local API; error and Retry shown when API stopped | - |
| F-022 | Education levels and class browsing | Learner, Flutter web | /learn | Level, class, subject, chapter (BRD M2) | Complete | E2E verified | Learn tab listed two published levels; deeper levels checked by tests only | - |
| F-023 | Search | Learner | /search | Results across content | Complete | Component verified | API 200 with and without matches; teachers and news not among result types | - |
| F-024 | Notes and study materials viewer | Learner, mobile | /materials/:id | Open published material | Complete | Component verified | Access API and Flutter tests; PDF/video viewers not opened | - |
| F-025 | Video playback and resume | Learner, mobile | /materials/:id | Resume position | Complete | Code inspected | No device available | - |
| F-026 | Premium PDF watermark | Premium learner | material | Watermark (FR-CNT-02) | Missing | Code inspected | No watermark code | SG-017 |
| F-027 | Offline saved notes and downloads | Learner, mobile | /saved-notes | Read offline (BRD M9) | Partial | Code inspected | Saved notes only; no media downloads or download settings | - |
| F-028 | Bookmarks | Learner | /bookmarks | Save and list | Complete | Component verified | List API 200 | - |
| F-029 | Past-year questions | Learner | chapter screen | PYQ with source | Complete | Code inspected | Endpoint /questions/pyq present | - |
| F-030 | Skill and language courses | Learner | none | Browse and enrol (BRD M4) | Missing | Component verified | GET /courses 404; admin can build courses | SG-017 |
| F-031 | Certificates | Learner | none | Completion certificate (BRD M4) | Missing | Component verified | No endpoint or screen | SG-017 |
| F-032 | Competitive exam checklist and reminders | Learner | study plan | Dates and reminders (BRD M3) | Partial | Code inspected | Checklist endpoint; reminder delivery not run | - |

## Practice

| ID | Feature | Role and platform | Entry point | Expected (source) | Status | Verification | Evidence | Findings |
|---|---|---|---|---|---|---|---|---|
| F-033 | Quiz start, answer, submit | Learner, API | /quiz/:id | Scored on server, answers hidden | Complete | Component verified | J2: 10 questions, no answers in start payload; player UI not driven | SG-019 |
| F-034 | Resume unfinished attempt | Learner, API | start again | Same attempt returned | Complete | Component verified | resumed=true, same id | - |
| F-035 | Safe repeated submit | Learner, API | submit | One result, XP once | Complete | Component verified | 5 concurrent submits: one attempt row, XP unchanged | - |
| F-036 | Attempt review | Learner, API | review | Own attempt only | Complete | Component verified | Own 200, other learner 404 | - |
| F-037 | Progress, XP, streak | Learner | /progress | Persist after finish | Complete | Component verified | GET /progress showed streak 1 and XP after submit | - |
| F-038 | Mock tests | Learner | /mock | Timed mock with scoring | Complete | Component verified | 6 listed; submit covered by unit tests | - |
| F-039 | Daily quiz | Learner | /quiz | Today's quiz | Complete | Component verified | Endpoint and tests; local data had none for today | SG-021 |
| F-040 | Mistake book and Daily 5/10 | Learner | /mistakes, /daily-five | Revise wrong answers | Complete | Component verified | Flutter and API tests | - |
| F-041 | Question types beyond choice | Learner | player | Numeric, fill-in, descriptive (FR-ASM-01/06) | Missing | Code inspected | Prior audit | SG-017 |
| F-042 | Leaderboard | Learner | /leaderboard | Ranked, nickname only for children | Complete | Component verified | daily period 200, no email in payload | - |
| F-043 | Badges | Learner | none | Badges (FR-LDR-04) | Missing | Code inspected | No badge model use for awards | SG-017 |
| F-044 | Live contests and quiz battles | Learner | none | BRD M8 (release R3) | Missing | Code inspected | No code; planned later | - |

## Planner

| ID | Feature | Role and platform | Entry point | Expected (source) | Status | Verification | Evidence | Findings |
|---|---|---|---|---|---|---|---|---|
| F-045 | Study plan and calendar | Learner | /study-plan | Plan to exam date (BRD M9) | Complete | Component verified | API and Flutter tests | - |
| F-046 | Care, partner, garden, diary, promise | Learner | /partner, /diary, /garden, /room | Habit features (beyond BRD) | Complete | Component verified | Unit tests only | - |

## Premium

| ID | Feature | Role and platform | Entry point | Expected (source) | Status | Verification | Evidence | Findings |
|---|---|---|---|---|---|---|---|---|
| F-047 | Plans and pricing display | Learner, Flutter web | /premium | Plans with prices | Complete | E2E verified | Two plans rendered from local API | - |
| F-048 | In-app payment | Learner, mobile | Pay once / Auto-pay | Real Razorpay payment (FR-SUB-02) | Mock or placeholder | Code inspected | Test-signature path only; otherwise tells user it is coming or opens autopay link | SG-006 |
| F-049 | Checkout order creation | Learner, API | /subscription/create | Pending payment created | Complete | Component verified | 201; two calls create two pending payments | - |
| F-050 | Payment confirmation | Learner, API | /payments/verify | Only valid signature accepted | Partial | Component verified | Patch: stub only on isolated local; otherwise 503 and no entitlement; real provider untested | SG-002 |
| F-051 | Entitlement granting | Learner, API | after verify | Premium unlocks; duplicate harmless | Complete | Component verified | ACTIVE once; duplicate verify 201; premium note 200 and premium quiz start 201 | - |
| F-052 | Protected note access | Free learner, API | /study-materials/:id/access | 403; body not leaked | Complete | Component verified | 403 free, 200 paid, body absent from list and search | - |
| F-053 | Protected quiz and mock access | Free learner, API | start | 403; questions not leaked | Complete | Component verified | Quiz start 403, detail carries no questions; mock gate inspected only | - |
| F-054 | Expiry | Learner, API | after endsAt | Access removed | Complete | Component verified | endsAt moved to the past on a local test row: start 403 | - |
| F-055 | Auto-renew, cancel, webhooks | Learner, API | webhook | Lifecycle events applied once | Partial | Blocked | Unit tests pass; unsigned webhook 400. No provider sandbox account | SG-006 |
| F-056 | Refunds | Admin, web | Transactions | Partial refund with password re-entry | Complete | E2E verified | Playwright revenue test (stub provider) | - |
| F-057 | Billing history and receipts | Learner, API | /premium/payments | Own history and PDF only | Complete | Component verified | Own receipt 200, other user 404 | - |
| F-058 | Coupons | Admin and learner | Coupons page / checkout | Create and apply | Complete | Component verified | Playwright creates coupon; apply covered by unit tests | - |
| F-059 | Premium content available to sell | Learner | catalog | Some premium content exists | Missing | Component verified | Local data: 0 premium of 70 materials; deployed not checked | SG-011 |

## Language

| ID | Feature | Role and platform | Entry point | Expected (source) | Status | Verification | Evidence | Findings |
|---|---|---|---|---|---|---|---|---|
| F-060 | Language switch and persistence | Learner, Flutter web | Settings | All screens switch and stay after restart | Complete | E2E verified | Patch: applied at onboarding, after reload and on fresh sign-in (Flutter web); Android open | SG-009 |
| F-061 | Malayalam coverage | Learner | all screens | Both languages | Partial | E2E verified | Patch evidence: Home and Learn labels Malayalam; some Settings, onboarding and date text English | SG-010 |
| F-062 | Server preference saved | Learner, API | /users/me/preferences | Kept across sign-ins | Complete | Component verified | preferMalayalam true after new login | - |

## Community

| ID | Feature | Role and platform | Entry point | Expected (source) | Status | Verification | Evidence | Findings |
|---|---|---|---|---|---|---|---|---|
| F-063 | News, current affairs, GK feed | Learner | /feed | Published items (BRD M7) | Complete | Component verified | API 200; licensed news source not part of code | - |
| F-064 | Blogs, likes, comments | Learner | /blogs | Read and comment with moderation | Complete | Component verified | API 200 and tests | - |
| F-065 | In-app notifications | Learner | /notifications | List and mark read | Complete | Component verified | Endpoints and tests | - |
| F-066 | Push notifications | Learner, Android | FCM | Delivered to device | Partial | Blocked | Deployed health says FCM configured; no device to receive | - |
| F-067 | Notification preferences and quiet hours | Learner | Settings | Per category (FR-NTF-01) | Missing | Code inspected | None found | SG-017 |
| F-068 | Support tickets | Learner and staff | /support/tickets | Raise and handle (BRD M14) | Partial | Code inspected | API only; no screen found calling it | SG-025 |
| F-069 | AI tutor | Learner, Flutter web | /ai | Answers doubts (FR-AI) | Mock or placeholder | E2E verified | "Coming soon" screen; demo mode plays canned replies | - |

## Live

| ID | Feature | Role and platform | Entry point | Expected (source) | Status | Verification | Evidence | Findings |
|---|---|---|---|---|---|---|---|---|
| F-070 | Live class list and enrol | Learner, Flutter web | /classes | List and join (BRD M5) | Partial | E2E verified | Empty state only; join not exercised, no video server | - |
| F-071 | Teacher booking | Learner/teacher | /classes | Book and pay (BRD M6) | Partial | Blocked | Unit tests; live checkout uses same stub; payouts absent | - |
| F-072 | Teacher KYC and payouts | Teacher | none | Verification and earnings (BRD M6) | Missing | Code inspected | No payout code | SG-017 |

## Admin

| ID | Feature | Role and platform | Entry point | Expected (source) | Status | Verification | Evidence | Findings |
|---|---|---|---|---|---|---|---|---|
| F-073 | Admin sign-in and shell | Staff, web | /login | Signs in; permissions shape menu | Complete | E2E verified | Playwright 80/80 | SG-024 |
| F-074 | Users and learners | Staff, web | /users | Search, detail, notes, suspend, export | Complete | E2E verified | Playwright; export asks password | - |
| F-075 | Content create, edit, publish | Staff, web | /content/* | Workflow; drafts private | Complete | E2E verified | Playwright; API J6: draft 404, published visible, archived 404 | - |
| F-076 | Question bank and import | Staff, web | /content/questions | Review, publish, import | Complete | E2E verified | Playwright (import file upload not exercised) | - |
| F-077 | Quiz and mock builder | Staff, web | /assessments/* | Build and publish | Partial | E2E verified | Works, but an empty quiz can be published | SG-012 |
| F-078 | Media upload | Staff, web | /content/media | Upload and use files | Partial | Component verified | Local disk only; deployed disk is wiped on deploy; S3 never run | SG-007 |
| F-079 | Roles, sessions, settings, maintenance | Super admin, web | /roles, /settings/* | Manage access | Complete | Component verified | API unit tests; pages not all driven | - |
| F-080 | Audit log | Staff, web | /settings/audit | Changes recorded | Complete | E2E verified | Playwright shell tests | - |
| F-081 | Engagement: campaigns, banners, ads | Staff, web | /engage/* | Create and send | Complete | E2E verified | Playwright; no real push/email send | - |
| F-082 | Analytics and reports | Staff, web | /analytics | Figures load | Complete | Component verified | Dashboard in Playwright; numbers not reconciled | - |
| F-083 | Learner role separation | Learner, API | /admin/* | 403 / 401 | Complete | Component verified | 5 admin routes 403, anonymous 401 | - |
| F-084 | Tenant isolation | Outsider, API | /organizations/:org/* | Blocked | Complete | Component verified | 3 routes 403; IDOR specs pass | - |

## CRM

| ID | Feature | Role and platform | Entry point | Expected (source) | Status | Verification | Evidence | Findings |
|---|---|---|---|---|---|---|---|---|
| F-085 | Institute, branches, years | Institute admin, web | /institute | Manage | Complete | Component verified | Page loaded earlier today; saves not clicked | - |
| F-086 | People: courses, batches, students, parents | Institute admin, web | /people | Manage | Complete | Code inspected | Tabs rebuilt; saves not clicked | SG-027 |
| F-087 | Fees and receipts | Institute admin, web | /fees | Plans, assign, record | Complete | Component verified | API tests; page loaded; saves not clicked | SG-027 |
| F-088 | Leads and admission | Institute admin, web | /leads | Pipeline | Complete | Code inspected | Page loaded with no rows | SG-027 |
| F-089 | Attendance, exams, timetable, LMS, notifications | Institute staff, web | CRM pages | Manage | Complete | Component verified | API tests and roster unit test; saves not clicked | SG-027 |
| F-090 | Institute admin blocked on mobile | Institute admin, mobile | login | Refused (FR-AUTH-08) | Missing | Code inspected | No platform check in auth service | SG-016 |
| F-091 | Student/parent institute views | Student/parent, mobile | /institute/* | Fees, attendance, exams | Complete | Component verified | Flutter and API tests | - |

## Other

| ID | Feature | Role and platform | Entry point | Expected (source) | Status | Verification | Evidence | Findings |
|---|---|---|---|---|---|---|---|---|
| F-092 | Learner web app (apps/learner) | Learner, web | apps/learner | Web study space (outside BRD v1 scope list) | Unknown | Code inspected | Type check passes; has a sample-data preview; not built, run or deployed by this audit | SG-027 |
| F-093 | iOS app | Learner | none | Out of scope v1 (BRD 4.3) | Out of scope | Not run | Excluded by requirement | - |

## Operations

| ID | Feature | Role and platform | Entry point | Expected (source) | Status | Verification | Evidence | Findings |
|---|---|---|---|---|---|---|---|---|
| F-094 | Database migrations | Operator | prisma | Schema matches migrations | Complete | Component verified | Local status up to date; schema diff empty. Neon: owner applied 5 migrations today (terminal) | SG-003 |
| F-095 | Seed data | Operator | prisma db seed | Roles and permissions present | Complete | Blocked | Neon seed run started by owner; completion not confirmed | - |
| F-096 | CI | Developer | .github/workflows/ci.yml | Green on push | Partial | Component verified | Patch: CI lint command exits 0 locally; hosted run not observed | SG-008, SG-020 |
| F-097 | Android release build | Operator | flutter build apk | Store-signable artifact | Partial | Component verified | APK builds; debug signed; not installed | SG-013 |
| F-098 | Android device run | Tester | emulator | App runs on Android | Unknown | Blocked | Emulator system image missing; adb found no device | - |
| F-099 | Public test deployment | Operator | Render, Cloudflare | Safe test environment | Broken | Component verified | Patch not deployed; hosted settings unchanged | SG-001, SG-002 |
| F-100 | Local Docker stack | Developer | docker:up:stack | API container starts | Broken | Component verified | vidhyamithru-api restart loop | SG-018 |
| F-101 | Production boot checks | Operator | production-config.ts | Fail closed | Complete | Component verified | Unit tests; the Docker loop shows a refusal | - |
| F-102 | Background worker and queues | Operator | worker.ts | Jobs run | Partial | Blocked | Disabled in deployment and local dev; failure and retry not exercised | - |
| F-103 | Monitoring and error tracking | Operator | none | Alerts (production checklist) | Missing | Code inspected | Health endpoints only | SG-014 |
| F-104 | Backups and restore | Operator | none | Tested restore | Missing | Code inspected | Checklist item unticked | SG-014 |

## Critical journey traces

| Journey | Path traced | Result | Not verified |
|---|---|---|---|
| J1 Sign up, sign in, restart | Flutter web login screen, auth service, UserSession table, splash restore | Pass on Flutter web for sign-in and restore; sign-up at API level | Android restart, sign-up form |
| J2 Discover, practise, progress | /exams, /quizzes, start, submit, Attempt and XP rows, /progress | Pass at API level. There is no course enrolment or lesson model for learners (F-030) | Quiz player UI, reopening a lesson |
| J3 Free learner opens premium | material access service and quiz start entitlement check | Pass: 403 at API, no body or question leak | Locked state in the app UI |
| J4 Sandbox purchase to access | create, verify (stub), Subscription row, protected access, receipt | Pass with the local stub only; minor and no-birth-year blocked; expiry removes access | Any real provider sandbox, pending, failed, delayed webhooks |
| J5 Language across restart | onboarding, preferences, locale controller | Pass on Flutter web after the patch (SG-009 fixed locally); translation gaps remain (SG-010) | Android |
| J6 Staff create, edit, publish | admin API and admin panel workflow | Pass for a note (API) and content (Playwright); empty quiz publish is a gap (SG-012) | Media upload to real storage |
| J7 Restricted access | permissions guard, tenant guard, ownership filters | Pass for the routes listed in F-rows; IDOR specs pass | Full route-by-route matrix of 366 paths |
| J8 Completion, certificates | quiz completion, progress | Quiz completion persists; certificates and lesson completion for courses do not exist | - |

## Conflicting requirements and extra scope

- CLAUDE.md puts learners first and the institute CRM last; the CRM is nevertheless a large part of the built surface.
- apps/admin/CLAUDE.md asks for React 18, a generated API client and Zustand; the code uses React 19 and a hand-written client (SG-020).
- BRD 4.3 excludes iOS and desktop for v1; `apps/learner` (a learner web app) is outside the BRD module list.
- Built beyond the BRD module list: study partner and shields, memory garden, study room, daily diary, study promise, eye care, ads and affiliates, waitlist.
- Planned items not searched row by row (doubt forum, career guidance, flashcards, snap and solve, referral wallet and other "A" items) showed no implementation in keyword searches and belong to later releases.
