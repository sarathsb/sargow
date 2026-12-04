# Sargow audit summary

Audit date: 2026-12-04. Branch `master`, commit `76ce190` (same as `origin/master`).

## Remediation update (2026-12-04)

Patch state: uncommitted worktree on `master` `76ce190`; not deployed. Operator steps: [SARGOW_OPERATOR_HANDOFF.md](SARGOW_OPERATOR_HANDOFF.md). The sections below this one describe the baseline audit.

| Finding | State now |
|---|---|
| SG-001 (P0), SG-002 (P1) | Fixed in code, verified locally; **hosted service still exposed** until settings change or deploy |
| SG-003 (P1) | Open, rotation unverified |
| SG-004 (P1) | Fixed locally; website deploy pending |
| SG-005 (P1) | Open, needs owner-approved text |
| SG-006 (P1) | Open, separate deliverable |
| SG-007 (P1) | Open, suspected |
| SG-008 (P2) | Fixed locally; hosted CI not observed |
| SG-009 (P2) | Fixed, verified on Flutter web; Android open |
| SG-010 (P2) | Open, evidence corrected |

Feature rows: Complete 62, Partial 19, Broken 3, Mock or placeholder 2, Missing 15, Out of scope 1, Unknown 2.

| Verification | Result |
|---|---|
| `apps/api: npx eslint "{src,test}/**/*.ts"` | exit 0 |
| `apps/api: npx tsc --noEmit -p tsconfig.json` | exit 0 |
| `apps/api: npx jest` | 140 suites, 986 tests pass |
| `apps/api: npx jest --config ./test/jest-e2e.json` | 2 pass |
| `apps/api: npx nest build` | exit 0 |
| `apps/mobile: flutter test` / `flutter analyze` | 343 pass / no issues |
| `apps/website: npm test` / `npm run build` | 65 pass / built |
| Local API + Mailpit journeys, website deletion flow, Flutter web language and premium notice | pass |

Not rerun: admin unit tests, build and Playwright (no admin code changed; the revenue spec now needs `ALLOW_PAYMENT_STUB=true`), learner web, Android, hosted CI.

### Go / no-go

| Launch | Verdict | Release gates |
|---|---|---|
| Free-only private beta | **No-go** | Deploy patch and confirm hosted settings (SG-001, SG-002); staff passwords and sessions reset; Neon rotation (SG-003); SMTP delivery proven; website and deletion live (SG-004); privacy policy and terms (SG-005); Android run; green CI; media storage proven or file uploads withheld (SG-007) |
| Paid launch | **No-go** | All of the above plus real payments tested on a device (SG-006), durable media (SG-007), backups and monitoring (SG-014), release signing and the other production items in the baseline audit |

## Worktree and environments

- Tracked files were clean at the start. Untracked and left alone: `apps/learner/wrangler.jsonc` (learner web deploy config, so learner hosting claims are not covered) and one video under `research_notes/`. Neither changes the findings above.
- **This checkout:** code at 76ce190.
- **Local runtime:** Windows 11, Node 24, Docker PostgreSQL/Redis, API on port 3100 (development mode, queues off), admin on 5173, Flutter web on 5180.
- **Public deployment (read-only GET checks only):** Render API healthy, database ok, Redis disabled, payments not configured, push configured, same 366 API paths as local. Admin at admin.sargow.in returns 200 and was deployed by the owner today. sargow.in is up; its deletion page is not. Neon contents not inspected.

## Architecture and scope

Monorepo: NestJS 11 + Prisma 6 + PostgreSQL API with optional BullMQ worker (`apps/api`); React 19 + Vite staff and institute panel (`apps/admin`); Flutter learner/parent/teacher app (`apps/mobile`); learner web app (`apps/learner`); static public site (`apps/website`). Hosting for testing: Render, Neon, Cloudflare. Integrations: Razorpay (stub), FCM, S3-compatible storage (unused), SMTP (not set up), Google sign-in, Jitsi-style video links. Scope is KG to PG plus exams, per the BRD; actual published content seen locally is High School and PSC/SSC.

## Totals

Features (104), from [SARGOW_FEATURE_STATUS.md](SARGOW_FEATURE_STATUS.md):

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

Findings (26), from [SARGOW_CHAOS_LOG.md](SARGOW_CHAOS_LOG.md):

| Status | P0 | P1 | P2 | P3 | Total |
|---|---|---|---|---|---|
| Confirmed | 1 | 4 | 11 | 6 | 22 |
| Suspected | 0 | 2 | 2 | 0 | 4 |
| Intermittent | 0 | 0 | 0 | 0 | 0 |
| Blocked | 0 | 0 | 0 | 0 | 0 |

## Readiness verdict

| Level | Verdict | Evidence for | Evidence against or missing |
|---|---|---|---|
| Internal demo | **Ready, on a local or private instance** | Tests and builds pass; admin Playwright 80/80; learner API journeys pass; Flutter web sign-in, restore, browsing work | Language gaps; AI and payments are placeholders; no Android device run today |
| Private beta | **Not ready** | Core practice and access control behave at API level | SG-001 open on the public API; SG-002; SG-004, SG-005; app never exercised on Android in this audit; email delivery not set up |
| Production | **Not ready** | Production boot checks fail closed | All of the above plus SG-006, SG-007, SG-008, SG-013, SG-014 and missing scope (SG-017) |

The earlier statement that implementation was complete is not supported: see the Missing, Partial, Broken and Mock rows.

## Release blockers and fix order

| Order | Action | Findings | Depends on | Done when |
|---|---|---|---|---|
| 1 (today) | Turn off debug codes on the public API; change staff passwords; revoke sessions | SG-001 | Render access | No code in any response |
| 2 (today) | Rotate the database password; restrict or disable the payment stub | SG-003, SG-002 | Neon, Render | Old string fails; stub refused |
| 3 | Set up SMTP; redeploy website; publish privacy policy and terms | SG-004, SG-005 | SMTP, legal text | Reset and deletion work by email |
| 4 | Fix lint so CI gates again | SG-008 | - | CI green |
| 5 | Fix language application and translation; block empty publish; 404 for missing quiz | SG-009, SG-010, SG-012, SG-019 | Reviewer | Tests added and passing |
| 6 | Android run of all journeys; add integration tests; keystore | SG-027, SG-013 | Emulator image or phone | Journeys recorded on a device |
| 7 | Storage, monitoring, backups | SG-007, SG-014 | Bucket, hosting | Restore rehearsed |
| 8 | Payments, premium content, scope decisions | SG-006, SG-011, SG-015, SG-017 | Razorpay, DLT, owner | Sandbox purchase on device |

## Top uncertainties

1. Whether Render environment variables were changed in the dashboard (affects SG-001, SG-002).
2. Whether the Neon seed finished and which accounts and passwords exist there. Production sign-in was not attempted.
3. Android behaviour: no journey was run on a device or emulator.
4. Real provider behaviour: payments, push, email, SMS, storage, video.
5. Hosted CI results.

## Commands run

| Command | Exit | Result |
|---|---|---|
| `apps/api: npx eslint "{src,test}/**/*.ts"` | 1 | 1984 errors (product issue, SG-008) |
| `apps/api: npx jest` | 0 | 139 suites, 980 tests |
| `apps/api: npx jest --config ./test/jest-e2e.json` | 0 | 2 tests |
| `npm run build:api` | 0 | built |
| `apps/admin: npx oxlint` | 0 | warnings only |
| `npm run build:admin` | 0 | built, size warning |
| `npm run test:admin` | 0 | 28 tests |
| `npm run test:website` / `build:website` | 0 / 0 | 62 tests |
| `apps/learner: npx tsc --noEmit` | 0 | no tests exist |
| `apps/mobile: flutter analyze` / `flutter test` | 0 / 0 | no issues, 338 tests |
| `prisma migrate status` / `migrate diff` (local) | 0 / 0 | up to date, no drift |
| `npm run e2e -w @sargow/admin` | 0 | 80/80, run earlier on 2026-12-04 on the content later committed as 76ce190; not repeated |
| `flutter build apk --release` (Render URL) | 0 | 87 MB, debug signed; earlier the same day |
| `flutter emulators --launch Pixel_10_Pro_XL` | 1 | **Blocked setup:** system image folder missing |

Manual: scripted API journeys against the local API with synthetic accounts; Flutter web session (login, onboarding, home, Learn, Settings, AI, premium, classes, server-down and retry); read-only requests to the public hosts.

## Test data left behind

The local development database now holds synthetic `audit-*` accounts, attempts and stub payments, plus audit quizzes and a note that were set to ARCHIVED. Earlier Playwright runs left E2E records (including a placeholder banner visible on Home). Nothing was written to any deployed system.

## Remaining checks

Android journeys; provider sandboxes; SMTP delivery; push receipt; storage upload and redeploy; worker jobs; CRM save actions in the browser; learner web app; accessibility; load; full route-by-route authorization matrix.
