# Sargow chaos log

Audit date: 2026-12-04. Branch `master`, commit `76ce190` (same as `origin/master`).

## Totals (26 findings)

| Status | P0 | P1 | P2 | P3 | Total |
|---|---|---|---|---|---|
| Confirmed | 1 | 4 | 11 | 6 | 22 |
| Suspected | 0 | 2 | 2 | 0 | 4 |
| Intermittent | 0 | 0 | 0 | 0 | 0 |
| Blocked | 0 | 0 | 0 | 0 | 0 |

Suspected findings are not counted as confirmed defects. SG-026 was not used (merged into SG-001).

> Patch state: uncommitted worktree on `master` `76ce190`; not deployed. Totals above are the baseline audit; see the dated update lines.

## A. Findings by priority

### SG-001 (P0) Public test API returns one-time codes in its responses (account takeover)

- **Confidence / status:** High / Confirmed
- **Affects:** F-008, F-099; Public Render deployment (inferred), local (observed)
- **Preconditions:** API running with NODE_ENV other than production and ALLOW_OTP_DEBUG unset.
- **Safe check:** Locally: request a password reset for a synthetic or seeded account and read the response. Not run against the public deployment.
- **Expected:** The code reaches only the owner of the address.
- **Actual:** The response body contains the code. The same service serves account deletion codes and phone OTP. It also reveals whether an account exists.
- **Impact:** Anyone who knows an email address can very likely reset its password on the public API, including a staff account. Release-stopping.
- **Evidence:** [config/production-config.ts:25](../../apps/api/src/config/production-config.ts#L25) (defaults to true outside production); [auth/auth.service.ts:406](../../apps/api/src/modules/auth/auth.service.ts#L406); [render.yaml](../../render.yaml) sets NODE_ENV=development and no ALLOW_OTP_DEBUG; local response contained debugCode; public /docs returned 200 and /health/ready reports payments not configured.
- **Root cause:** Confirmed in code and locally: debug codes are on by default in a deployment that is reachable by anyone. Behaviour on the deployed service is inferred from its blueprint; dashboard overrides could not be read.
- **Fix direction:** Owner: set ALLOW_OTP_DEBUG=false on the Render service now (password reset then stops working until email is set up), configure SMTP, rotate staff passwords and review sessions. Longer term make the default false.
- **Depends on:** SMTP credentials.
- **Accept when:** Reset, deletion and OTP responses on the public API contain no code; staff passwords changed.
- **Update 2026-12-04 (patch):** Code fixed locally; hosted verification pending. No response carries a code and `ALLOW_OTP_DEBUG` is no longer read. Email OTP now mails the code; phone OTP returns 503. Local API with Mailpit: same reply for known and unknown address, mailed code resets, old session 401, consumed and expired codes 401; the codes searched for in the API log were not there. Not covered: reply timing (a known address does more work), real SMTP, hosted logs.

### SG-002 (P1) Public test API accepts a fake payment signature (free premium)

- **Confidence / status:** High / Confirmed
- **Affects:** F-050, F-099; Public deployment (inferred), local (observed)
- **Preconditions:** No Razorpay secret, non-production.
- **Safe check:** Locally: create a subscription order, then verify with any signature starting with stub_.
- **Expected:** Only provider-signed payments grant premium.
- **Actual:** The stub signature grants premium. Webhook verification uses the same shortcut.
- **Impact:** Anyone can grant themselves premium on the public service. Acceptable only for a closed test.
- **Evidence:** [payments/razorpay.client.ts:115](../../apps/api/src/modules/payments/razorpay.client.ts#L115); [config/production-config.ts:15](../../apps/api/src/config/production-config.ts#L15); journey J4.
- **Root cause:** Intended development stub, exposed publicly.
- **Fix direction:** Keep the URL private, or set ALLOW_PAYMENT_STUB=false; use Razorpay test keys.
- **Depends on:** Razorpay account.
- **Accept when:** A stub signature returns an error on the public API.
- **Update 2026-12-04 (patch):** Code fixed locally; hosted verification pending. The stub needs `ALLOW_PAYMENT_STUB=true`, a local database, no `RENDER`, not production. Local API with stub off: plans `purchasable: false`, create and verify 503, stub webhook 400, no subscription created; an existing entitlement stayed active and opened a premium note (free account 403). Earlier stub-granted subscriptions are not removed.

### SG-003 (P1) Database password was exposed in chat and terminal; rotation not verified

- **Confidence / status:** Medium / Suspected
- **Affects:** F-094; Neon
- **Preconditions:** Connection string pasted during setup.
- **Safe check:** Owner checks the Neon console for a password reset after 2026-12-04.
- **Expected:** Credential rotated.
- **Actual:** A string with the password appeared in the conversation and in terminal scrollback. Whether it was rotated is unknown.
- **Impact:** Full database access for anyone holding the old string.
- **Evidence:** Session history of 2026-12-04 (value deliberately not recorded here).
- **Root cause:** Manual handling of the connection string.
- **Fix direction:** Reset the Neon password, update Render DATABASE_URL.
- **Depends on:** None.
- **Accept when:** Old string no longer connects.
- **Update 2026-12-04 (patch):** Open, unchanged. Rotation steps are in SARGOW_OPERATOR_HANDOFF.md.

### SG-004 (P1) Account deletion web page returns 404

- **Confidence / status:** High / Confirmed
- **Affects:** F-013; sargow.in
- **Preconditions:** None.
- **Safe check:** GET https://sargow.in/delete-account/
- **Expected:** 200 with the deletion form.
- **Actual:** 404, while /, /psc/ and /sslc/ return 200.
- **Impact:** Blocks Play Store submission and web deletion requests.
- **Evidence:** [apps/website/delete-account/index.html](../../apps/website/delete-account/index.html); HTTP status observed 2026-12-04.
- **Root cause:** Hypothesis: the website was not redeployed after the page was added.
- **Fix direction:** Build with VITE_API_BASE_URL and deploy the website; add the origin to CORS_ORIGINS.
- **Depends on:** SMTP for the emailed code; SG-001.
- **Accept when:** Page returns 200 and a test deletion request succeeds.
- **Update 2026-12-04 (patch):** Open until the website is deployed. Locally: footer link added on three pages, page reached by link and direct URL, a synthetic account scheduled for deletion with a mailed code, sessions revoked. The in-app Settings entry opens the deletion screen (Flutter web).

### SG-005 (P1) No privacy policy or terms

- **Confidence / status:** High / Confirmed
- **Affects:** F-014; Website, app
- **Preconditions:** None.
- **Safe check:** Search website and app source.
- **Expected:** Published policy with grievance contact.
- **Actual:** None found.
- **Impact:** Blocks Play listing; DPDP obligations for minors unmet.
- **Evidence:** Text search of apps/website and apps/mobile/lib returned nothing; BRD section 10.
- **Root cause:** Not written.
- **Fix direction:** Owner supplies reviewed text; publish and link from app and site.
- **Depends on:** Legal review.
- **Accept when:** Pages live and linked from sign-up.
- **Update 2026-12-04 (patch):** Open. No approved text in the repository; owner and legal review must supply it.

### SG-006 (P1) No real payment in the app

- **Confidence / status:** High / Confirmed
- **Affects:** F-048, F-055; Mobile
- **Preconditions:** Live provider keys.
- **Safe check:** Read the Pay once handler.
- **Expected:** Razorpay checkout in the app (FR-SUB-02).
- **Actual:** With a real provider, Pay once shows "coming in the next update"; only an autopay link is offered.
- **Impact:** One-time premium cannot be bought.
- **Evidence:** [presentation/premium_screen.dart:132](../../apps/mobile/lib/features/premium/presentation/premium_screen.dart#L132); no Razorpay package in [pubspec.yaml](../../apps/mobile/pubspec.yaml). Play Billing policy applicability is unresolved (BRD section 10).
- **Root cause:** Not built; waits on a provider account.
- **Fix direction:** Decide Play Billing versus Razorpay, then integrate and test in the provider sandbox.
- **Depends on:** Razorpay approval.
- **Accept when:** Sandbox purchase from a device unlocks premium, including pending and failed cases.

### SG-007 (P1) Uploaded files are lost on each deploy of the test API

- **Confidence / status:** Medium / Suspected
- **Affects:** F-078; Render
- **Preconditions:** Local storage driver.
- **Safe check:** Upload, redeploy, open the file.
- **Expected:** File persists.
- **Actual:** Not exercised. The deploy guide states disk resets on deploy and the blueprint sets no storage driver.
- **Impact:** Published notes with files would break.
- **Evidence:** [infra/DEPLOY.md](../../infra/DEPLOY.md), [render.yaml](../../render.yaml).
- **Root cause:** Ephemeral disk.
- **Fix direction:** Configure S3/R2 and verify upload, signed download, delete.
- **Depends on:** Bucket.
- **Accept when:** File survives a redeploy.
- **Update 2026-12-04 (patch):** Open, unchanged and still suspected. Needs deployment evidence.

### SG-008 (P2) API lint fails, so the CI API job stops before tests

- **Confidence / status:** High / Confirmed
- **Affects:** F-096; Local; CI inferred
- **Preconditions:** Clean tree.
- **Safe check:** cd apps/api && npx eslint "{src,test}/**/*.ts"
- **Expected:** Exit 0.
- **Actual:** Exit 1, 1984 errors in the local checkout. With line endings ignored, errors remain across 181 files: 1794 formatting and about 190 TypeScript rule errors.
- **Impact:** No effective CI gate for the API: unit tests and build are ordered after lint.
- **Evidence:** [.github/workflows/ci.yml](../../.github/workflows/ci.yml) runs this lint before jest. Hosted run results were not accessible.
- **Root cause:** Formatting and lint debt accumulated after commit 4da82b3 fixed an earlier set.
- **Fix direction:** Run Prettier, fix remaining rule errors, keep lint in verify.
- **Depends on:** None.
- **Accept when:** Lint exits 0 and CI is green.
- **Update 2026-12-04 (patch):** Fixed locally; hosted CI not observed. CI command exits 0 (was 2,038 errors with this patch applied before cleanup: mostly formatting). Prettier applied to failing files; specs and test fixtures now also exempt from `no-unsafe-call` and `unbound-method`; nine old spec type errors fixed.

### SG-009 (P2) Chosen language is not applied until Settings is opened

- **Confidence / status:** High / Confirmed
- **Affects:** F-015, F-060; Flutter web
- **Preconditions:** New account.
- **Safe check:** Turn on Prefer Malayalam in onboarding, finish, view home; then open Settings.
- **Expected:** App switches immediately and on any device after sign-in.
- **Actual:** Home stayed English; Malayalam appeared after Settings loaded the server value.
- **Impact:** Malayalam learners see English first.
- **Evidence:** [presentation/onboarding_screen.dart:48](../../apps/mobile/lib/features/onboarding/presentation/onboarding_screen.dart#L48) saves without calling setMalayalam; only [presentation/more_screens.dart:513](../../apps/mobile/lib/features/more/presentation/more_screens.dart#L513) applies it.
- **Root cause:** Confirmed: locale is set only from the Settings controller.
- **Fix direction:** Apply the locale in onboarding and when the session loads preferences.
- **Depends on:** None.
- **Accept when:** Test: onboarding and fresh sign-in switch language without visiting Settings.
- **Update 2026-12-04 (patch):** Fixed locally. Flutter web (profile build): Malayalam applied when the switch was turned on, stayed after reload, and applied on a fresh sign-in with cleared storage. Android open.

### SG-010 (P2) Malayalam translation is incomplete

- **Confidence / status:** High / Confirmed
- **Affects:** F-061; Flutter web
- **Preconditions:** Language set to Malayalam.
- **Safe check:** View Settings, Home, Learn, error states.
- **Expected:** All interface text translated.
- **Actual:** Some Settings rows and other labels stayed English (see the update below).
- **Impact:** Mixed-language interface.
- **Evidence:** Screens observed 2026-12-04; [presentation/more_screens.dart:694](../../apps/mobile/lib/features/more/presentation/more_screens.dart#L694). About 50 literal English Text() strings remain under features/.
- **Root cause:** Strings not routed through app_strings.dart.
- **Fix direction:** Move literals into app_strings; native-speaker review.
- **Depends on:** Reviewer.
- **Accept when:** No English interface text with Malayalam on.
- **Update 2026-12-04 (patch):** Open, evidence corrected (Flutter web, after the language was applied). Home and Learn labels are in Malayalam; still English: Home date, Learn subtitle "Class 8-10", Settings title and its first three switches, onboarding headings and several labels. The earlier claim that Home and Learn stayed English is withdrawn; the error title was not rechecked. Android open.

### SG-011 (P2) No premium content in seeded data

- **Confidence / status:** High / Confirmed
- **Affects:** F-059; Local
- **Preconditions:** Seeded database.
- **Safe check:** Count published premium materials and quizzes.
- **Expected:** Premium plans unlock something.
- **Actual:** 0 premium materials of 70 published; no premium quiz or mock before this audit made one.
- **Impact:** Buying premium gives nothing visible.
- **Evidence:** Local counts: 69 quizzes, 6 mocks, 632 questions, 70 materials.
- **Root cause:** Content not authored. Deployed content not checked.
- **Fix direction:** Publish premium items.
- **Depends on:** Content and rights.
- **Accept when:** Premium badge items exist in the target environment.

### SG-012 (P2) A quiz with no questions can be published

- **Confidence / status:** High / Confirmed
- **Affects:** F-077; Local API
- **Preconditions:** Admin.
- **Safe check:** Create a quiz, then submit, approve, publish without items.
- **Expected:** Publish refused.
- **Actual:** All three transitions returned 201; starting it returns 409 "not available".
- **Impact:** Learners can hit a dead item.
- **Evidence:** [content-admin/content-workflow.ts:13](../../apps/api/src/modules/content-admin/content-workflow.ts#L13); journey J6.
- **Root cause:** No item-count check in the transition.
- **Fix direction:** Require at least one question to publish.
- **Depends on:** None.
- **Accept when:** Spec: publishing an empty quiz or mock returns 400.

### SG-013 (P2) Release APK is debug signed

- **Confidence / status:** High / Confirmed
- **Affects:** F-097; Build machine
- **Preconditions:** No android/key.properties.
- **Safe check:** Build release APK.
- **Expected:** Upload-key signature.
- **Actual:** Falls back to debug keys.
- **Impact:** Cannot be published; installs break across machines.
- **Evidence:** [android/app](../../apps/mobile/android/app) has no key.properties.
- **Root cause:** Keystore not created.
- **Fix direction:** Owner creates keystore.
- **Depends on:** Owner.
- **Accept when:** Signed bundle accepted by Play Console.

### SG-014 (P2) No monitoring, error tracking or tested backup

- **Confidence / status:** High / Confirmed
- **Affects:** F-103, F-104; All
- **Preconditions:** None.
- **Safe check:** Search manifests and infra.
- **Expected:** Alerts and restore drill.
- **Actual:** Health endpoints only.
- **Impact:** Failures and data loss go unnoticed.
- **Evidence:** [docs/production-checklist.md](../production-checklist.md) items unticked.
- **Root cause:** Not done.
- **Fix direction:** Uptime check, error tracking, daily dump, one restore.
- **Depends on:** Hosting choice.
- **Accept when:** Test alert received; restore rehearsed.

### SG-015 (P2) Phone OTP sign-in has no provider or screen

- **Confidence / status:** High / Confirmed
- **Affects:** F-009; All
- **Preconditions:** None.
- **Safe check:** Search app for OTP request.
- **Expected:** Phone sign-in.
- **Actual:** API only.
- **Impact:** Learners without email cannot sign up.
- **Evidence:** [auth/auth.service.ts:318](../../apps/api/src/modules/auth/auth.service.ts#L318)
- **Root cause:** Waits on SMS registration.
- **Fix direction:** DLT registration, provider, screen.
- **Depends on:** TRAI DLT.
- **Accept when:** OTP received and sign-in works on a device.

### SG-016 (P2) Institute admins are not rejected on mobile

- **Confidence / status:** Medium / Suspected
- **Affects:** F-090; Mobile, API
- **Preconditions:** Institute admin account.
- **Safe check:** Sign in from the app.
- **Expected:** Refused.
- **Actual:** Not exercised; no check found.
- **Impact:** Product rule not enforced.
- **Evidence:** [auth/auth.service.ts:84](../../apps/api/src/modules/auth/auth.service.ts#L84)
- **Root cause:** No client-platform rule.
- **Fix direction:** Reject by role and client in the API.
- **Depends on:** None.
- **Accept when:** Spec covers the refusal.

### SG-017 (P2) Planned learner features are missing

- **Confidence / status:** High / Confirmed
- **Affects:** F-016, F-017, F-026, F-030, F-031, F-041, F-043, F-067, F-072; All
- **Preconditions:** None.
- **Safe check:** Search code; call endpoints.
- **Expected:** Per BRD/SRS.
- **Actual:** Not implemented.
- **Impact:** Earlier statements that work was complete do not hold for scope in the requirements.
- **Evidence:** [phase 4 audit](../superpowers/plans/2026-12-04-production-phase4-learner-audit.md); /courses 404.
- **Root cause:** Not built; some are later releases in BRD section 13.
- **Fix direction:** Owner decides which are in the first release.
- **Depends on:** Scope decision.
- **Accept when:** Each is built with tests, or marked out of scope.

### SG-018 (P2) Local Docker API container restarts forever

- **Confidence / status:** High / Confirmed
- **Affects:** F-100; Local Docker
- **Preconditions:** Default compose secrets.
- **Safe check:** docker ps; docker logs vidhyamithru-api
- **Expected:** Container healthy.
- **Actual:** "Production JWT secrets must not use placeholder values".
- **Impact:** Documented stack does not start as is.
- **Evidence:** [config/production-config.ts:87](../../apps/api/src/config/production-config.ts#L87)
- **Root cause:** Compose runs production mode with placeholder secrets.
- **Fix direction:** Require real secrets in compose docs or use development mode there.
- **Depends on:** None.
- **Accept when:** docker:up:stack reaches a healthy API.

### SG-025 (P2) Support tickets have no screen

- **Confidence / status:** Medium / Suspected
- **Affects:** F-068; All
- **Preconditions:** None.
- **Safe check:** Search UI for ticket calls.
- **Expected:** Learner raises, staff answers.
- **Actual:** API and an admin client function; no page found using it.
- **Impact:** No support channel.
- **Evidence:** [ops/api.ts:216](../../apps/admin/src/features/ops/api.ts#L216)
- **Root cause:** UI not built or removed in the redesign.
- **Fix direction:** Confirm, then build.
- **Depends on:** None.
- **Accept when:** Ticket raised in app is visible to staff.

### SG-027 (P2) Critical paths lack end-to-end tests

- **Confidence / status:** High / Confirmed
- **Affects:** F-086, F-087, F-088, F-089, F-092; Repo
- **Preconditions:** None.
- **Safe check:** List test suites.
- **Expected:** Learner journeys covered.
- **Actual:** No Flutter integration test; API e2e has 2 smoke tests; learner web has none; CRM saves untested in a browser.
- **Impact:** Regressions such as SG-009 pass all suites.
- **Evidence:** [apps/api/test](../../apps/api/test/app.e2e-spec.ts), [apps/admin/e2e](../../apps/admin/e2e/shell.spec.ts).
- **Root cause:** Not written.
- **Fix direction:** Add sign-up, quiz, premium and language integration tests.
- **Depends on:** Emulator image.
- **Accept when:** Journeys run in CI.

### SG-019 (P3) Missing or draft quiz returns 200 with null

- **Confidence / status:** High / Confirmed
- **Affects:** F-033; API
- **Preconditions:** None.
- **Safe check:** GET /quizzes/{unknown id}
- **Expected:** 404.
- **Actual:** 200, data null.
- **Impact:** Contract differs from the 404 convention; clients must special-case.
- **Evidence:** [quizzes/quizzes.service.ts:115](../../apps/api/src/modules/quizzes/quizzes.service.ts#L115)
- **Root cause:** Service returns null and the controller passes it on.
- **Fix direction:** Throw NotFoundException.
- **Depends on:** Check clients.
- **Accept when:** Spec expects 404.

### SG-020 (P3) Documentation is out of date or contradictory

- **Confidence / status:** High / Confirmed
- **Affects:** F-096; Repo
- **Preconditions:** None.
- **Safe check:** Compare documents with runs.
- **Expected:** Docs match.
- **Actual:** CLAUDE.md states 618 API, 22 admin, 56 website and 174 mobile tests; actual 980, 28, 62, 338. apps/admin/CLAUDE.md describes a different stack than the code.
- **Impact:** Misleads contributors.
- **Evidence:** [CLAUDE.md:51](../../CLAUDE.md#L51); [admin/CLAUDE.md:1](../../apps/admin/CLAUDE.md#L1)
- **Root cause:** Not maintained.
- **Fix direction:** Update.
- **Depends on:** None.
- **Accept when:** Counts and stack match.

### SG-021 (P3) Practice tab says there is no daily quiz when the server is unreachable

- **Confidence / status:** High / Confirmed
- **Affects:** F-039; Flutter web
- **Preconditions:** API stopped.
- **Safe check:** Open Practice.
- **Expected:** Error state.
- **Actual:** "No daily quiz today" (in Malayalam) above an error card.
- **Impact:** Misleading.
- **Evidence:** Observed 2026-12-04; [presentation/quizzes_screen.dart](../../apps/mobile/lib/features/quizzes/presentation/quizzes_screen.dart)
- **Root cause:** Hypothesis: failure treated as empty.
- **Fix direction:** Show the error state.
- **Depends on:** None.
- **Accept when:** Widget test for a failed daily request.

### SG-022 (P3) Onboarding offers no school class

- **Confidence / status:** High / Confirmed
- **Affects:** F-015; Flutter web
- **Preconditions:** New account.
- **Safe check:** View onboarding.
- **Expected:** Class selection (KG to PG product).
- **Actual:** Only PSC, SSC, Banking, Placement.
- **Impact:** School students cannot state their class here.
- **Evidence:** [presentation/onboarding_screen.dart](../../apps/mobile/lib/features/onboarding/presentation/onboarding_screen.dart)
- **Root cause:** Older exam-prep design.
- **Fix direction:** Use published levels and classes.
- **Depends on:** Product decision.
- **Accept when:** A Class 10 student can pick the class.

### SG-023 (P3) Android App Links file not published

- **Confidence / status:** High / Confirmed
- **Affects:** F-020; sargow.in
- **Preconditions:** None.
- **Safe check:** GET /.well-known/assetlinks.json
- **Expected:** 200 JSON.
- **Actual:** 404.
- **Impact:** Invite links open the web page first (documented fallback).
- **Evidence:** [docs/website.md](../website.md)
- **Root cause:** Waits for the release signing key.
- **Fix direction:** Publish after SG-013.
- **Depends on:** SG-013.
- **Accept when:** Android verifies the link.

### SG-024 (P3) Admin panel ships one 1.9 MB script

- **Confidence / status:** High / Confirmed
- **Affects:** F-073; Admin build
- **Preconditions:** None.
- **Safe check:** npm run build:admin
- **Expected:** Split bundle.
- **Actual:** 1,932 kB (550 kB gzip) and a size warning.
- **Impact:** Slow first load.
- **Evidence:** [src/App.tsx](../../apps/admin/src/App.tsx)
- **Root cause:** No route-level code splitting.
- **Fix direction:** Lazy-load routes.
- **Depends on:** None.
- **Accept when:** No size warning.

## B. Failure scenarios

| ID | Feature | How exercised | Expected recovery | Actual | State consistent | Result | Finding |
|---|---|---|---|---|---|---|---|
| S-01 | F-021 | Stopped the local API, opened Home and Practice in Flutter web, restarted, pressed Retry | Error state, then recovery | Error and Retry shown; Retry loaded the list. Daily quiz card said none today | Yes | Pass | SG-021 |
| S-02 | F-035 | Timeout/offline during progress save or submit in the app | Answers kept and retried | Not exercised in the app; covered by Flutter tests only | Unknown | Not run | SG-027 |
| S-03 | F-005 | Sent an invalid access token; reused a rotated refresh token | 401 | 401 both. Natural expiry during a user action not waited for | Yes | Pass | - |
| S-04 | F-003 | Registered the same email twice | Refused | 400 | Yes | Pass | - |
| S-05 | F-035 | Five concurrent quiz submits | One result | All 201, one attempt row, XP counted once | Yes | Pass | - |
| S-06 | F-049 | Created checkout twice | No double charge | Two pending payments; only the verified one granted premium | Yes | Pass | - |
| S-07 | F-051 | Verified the same payment twice | Granted once | Both 201, one active subscription | Yes | Pass | - |
| S-08 | F-055 | Delayed or duplicate provider events | Idempotent | No provider sandbox; unsigned event rejected; unit tests only | Unknown | Blocked | SG-006 |
| S-09 | F-023 | Search with no match | Empty result | 200 with empty list | Yes | Pass | - |
| S-10 | F-060 | Chose Malayalam at onboarding | Applied | English until Settings opened | No | Fail | SG-009 |
| S-11 | F-024 | Unknown material and image ids | 404 | 404 | Yes | Pass | - |
| S-12 | F-024 | Published material whose media file is missing | Friendly error | Not exercised | Unknown | Not run | SG-007 |
| S-13 | F-034 | Started a quiz again mid-attempt (API stand-in for app restart) | Resume | Same attempt, resumed | Yes | Pass | - |
| S-14 | F-102 | Failed or retried background job | Retried | No safe mechanism; queues disabled locally | Unknown | Blocked | - |
| S-15 | F-059 | Empty premium catalogue | Honest empty state | Not exercised in app | Unknown | Not run | SG-011 |
| S-16 | F-054 | Moved a test subscription end date into the past | Locked | 403 on premium start | Yes | Pass | - |

Scenario totals: Pass 10, Fail 1, Blocked 2, Not run 3.
