# Performance and stability audit (phase 1)

Date: 2026-12-05 · Commit: `aae2b62` · No product code was changed.

## Summary

- Learner **reads** are fast at low load: p95 15 to 57 ms at 10 concurrent clients on realistic data volumes.
- The main risk is **quiz and mock submit**. Each submit recomputes whole leaderboards inside the API process. Bursts fail silently.
- **Parallel quiz start creates duplicate attempts.**
- A mobile crash in the field would go **unseen**: there is no crash reporting and no global error handler.
- Cold start, frame timings and crash-free rate are **not measured** (no Android device connected).

## Batch 1 results (2026-12-05)

A1 stage 1 and A2 are done; no schema or dependency change.

| Measure (same load database) | Before | After |
|---|---|---|
| In-progress attempts after 10 parallel starts | 6 | 1 |
| 100 simultaneous users, start p95 | 1225 ms | 613 to 683 ms (two runs) |
| 100 simultaneous users, submit p95 | 5044 ms | 613 to 774 ms (two runs) |
| 20 simultaneous users, submit p95 | 632 ms | 191 ms |
| Database errors during bursts | 8 deadlocks, 30 duplicate keys | 0 |
| Boards filled after a 100-user burst | all_time empty | all 8 within 15 s |

Changes: `create-attempt-once.ts` takes a per learner and test advisory lock (quiz and mock start). Leaderboard recompute takes a per board advisory lock, folds concurrent requests in each process, and logs failures.

The items left open here were closed by the follow-up below.

## Follow-up to batch 1 (2026-12-05)

No schema or dependency change.

- A submit now rewrites only that learner's rows (A1 stage 2). Rank is computed when a board is read.
- A graceful shutdown waits for accepted updates. The hourly repair now covers exam boards too.
- Institute scheduled-assessment start uses the same lock as quiz and mock start.

| Measure (same load database) | Result |
|---|---|
| One learner's update, 8 boards | 87 ms (a full rebuild of all boards took about 10 s) |
| 100 simultaneous submits, p95 | 583 ms |
| All 800 learner rows written after that burst | within 5 s, including the burst |
| 10 parallel starts, mock test and scheduled assessment | 1 attempt each |
| Shutdown with 30 updates just accepted | 30 of 30 written |
| `GET /leaderboard` p95 at 10 clients | 63 ms |
| Hourly repair, all boards | 12.7 s |
| Database errors | 0 |

Limits:
- The hourly repair still reads every attempt, once per exam and period, so it grows with history and with the number of exams (A6: index, or a smarter repair).
- Submit updates for a board wait while the repair rewrites that board.
- A crash (not a graceful stop) can lose an update until the next repair. The repair covers current periods only.
- The daily-quiz "already completed" and `maxAttempts` checks still run outside the lock.

## Batch 2 results (2026-12-05)

- M1: global error handlers and Firebase Crashlytics (`firebase_crashlytics` added). No user ids; request data and parsed input are removed. Release APK builds (118.0 MB as reported by Flutter). **Not yet seen on a device or in the Crashlytics console.**
- O2: `nestjs-pino` wired in API and worker. A guard 401 now returns a real request id that matches its log line. No external error tracking, metrics or alerts yet.
- M7: the 7 empty catch blocks now report. Unchecked casts are unchanged.
- CI APKs have no `google-services.json`, so they report no crashes.

## How it was measured

- API: built `dist` on this Windows laptop, port 3100, queues off, throttling off. Load generator on the same machine.
- Database: throwaway Postgres 16 container `sargow-perf-pg` (port 5544, now stopped). Volumes: 20,000 users, 1,000,000 attempts, 400,000 notifications, 20,000 feed items, 10,000 materials, 5,000 quizzes, 3,000 blogs. The dev database and production were not used.
- Load clients send the next request as soon as one returns, so "200 concurrent" is much heavier than 200 real users.
- These numbers compare before and after. They do not predict Render free tier or Neon, which will be slower.

## Targets: SRS differs from the brief

| Item | Brief | SRS | Used |
|---|---|---|---|
| API p95 | 300 ms read | NFR-PERF-01: 300 ms read, 800 ms write | SRS |
| Cold start | under 2.5 s | NFR-PERF-02: 3 s or less on 2 GB RAM; transitions 300 ms or less | SRS (please confirm) |
| Live contest | none | NFR-PERF-03: 10,000 participants, leaderboard within 2 s | not tested; the current design cannot meet it (A1) |

## Baseline

### Tests and checks

| Check | Result |
|---|---|
| API unit tests | 156 suites, 1064 tests passed |
| Admin tests | 8 files, 30 tests passed |
| API, admin builds | passed |
| API eslint | no output (clean) |
| `flutter analyze` | no issues |
| `flutter test` | 431 passed |
| API e2e, admin Playwright e2e | not run |

CLAUDE.md quotes older test counts.

### API latency (ms)

| Endpoint | p95 at 1 | p95 at 10 | p95 at 200 | req/s at 200 | errors |
|---|---|---|---|---|---|
| /health | 17 | 21 | 338 | 658 | 0 |
| /home | 31 | 48 | 876 | 256 | 0 |
| /exams | 21 | 27 | 503 | 459 | 0 |
| /feed | 37 | 57 | 1111 | 204 | 0 |
| /search | 33 | 50 | 1002 | 237 | 0 |
| /quizzes | 17 | 27 | 359 | 617 | 0 |
| /quizzes/daily | 21 | 25 | 474 | 509 | 0 |
| /study-materials | 33 | 45 | 853 | 271 | 0 |
| /blogs | 20 | 33 | 598 | 387 | 0 |
| /leaderboard | not measured | 37 | 627 | 390 | 0 |
| /progress | not measured | 39 | 650 | 352 | 0 |
| /me/today | 34 | 52 | 858 | 245 | 0 |
| /me/roles | 24 | 33 | 615 | 369 | 0 |
| /users/me/notifications | not measured | 24 | 426 | 539 | 0 |
| /mock-tests | 21 | 32 | 493 | 442 | 0 |

At 200, every endpoint misses 300 ms, including `/health`, which does no database work. So one Node process (plus the load generator on the same CPU) is saturated; this is not mainly slow SQL. Error rate was 0%.

Caveats: the seeded daily quiz was dated the previous day, so `/quizzes/daily` and the daily part of `/home` returned no quiz. The synthetic users had little progress data.

### Quiz submit bursts

| Simultaneous users | start p95 | submit p95 | errors returned |
|---|---|---|---|
| 1 | 99 ms | 59 ms | 0 |
| 20 | 139 ms | 632 ms | 0 |
| 100 | 1225 ms | **5044 ms** | 0 |

During these bursts Postgres logged **8 deadlocks and 30 duplicate-key errors** from the leaderboard rewrite, and the `all_time` leaderboard stayed empty.

One recompute run alone: daily 199 ms, monthly 1129 ms, weekly 1558 ms, all_time 2215 ms (20,000 rows).

### Other

| Measure | Result |
|---|---|
| SQL statements per request | `/quizzes` 11, `/home` 18 (includes auth) |
| Release APK (universal) | 123.5 MB; native libs x86_64 41.5, arm64 39.2, armeabi 31.4 MB uncompressed |
| Admin LCP, slow 4G + 4x CPU | **3.9 to 4.1 s** (misses 2.5 s); one JS file, 547 KB gzip |
| Website LCP, same profile | 1.0 to 1.1 s (passes); 403 KB transferred |
| `npm audit --omit=dev` | 16 vulnerabilities: 11 high, 5 moderate |

## Findings

P0 fix before real users · P1 fix before launch · P2 soon after · P3 minor. Effort: S under half a day, M 1 to 2 days, L more.

| ID | Sev | Area | Evidence | Impact | Fix | Effort |
|---|---|---|---|---|---|---|
| A1 | P0 | API | `quizzes.service.ts:754`, `mock-tests.service.ts:465` call `recomputeForUser` per submit; `leaderboards.service.ts:127-211` runs 4 periods x 2 scopes, each delete-all then insert; errors dropped by `.catch(() => undefined)`. Bursts above | Slow submits, deadlocks, stale or missing leaderboards, nothing logged. Gets worse as attempts grow | First: log failures, and coalesce recomputes with one lock per period and scope. Then: update only the submitting user's score and compute rank on read | M to L |
| A2 | P0 | API | 10 parallel `POST /quizzes/:id/start` for one user left **6** in-progress attempts (find then create, `quizzes.service.ts:200-273`) | Double taps or retries split answers; attempt limits may be bypassed (not tested) | Per user and quiz advisory lock, or partial unique index (schema change, needs approval). Check mock-test start too | S to M |
| M1 | P0 | Mobile | `main.dart`: no `FlutterError.onError`, `PlatformDispatcher.onError` or `ErrorWidget.builder`; no Sentry or Crashlytics in `pubspec.yaml` | Crashes are invisible; 99.8% crash-free cannot be measured | Global handlers plus crash reporting (new dependency; Firebase is already present; DPDP: no child identifiers) | S to M |
| O1 | P0 | Ops | `render.yaml`: `NODE_ENV=development`, free plan, queues off; `infra/DEPLOY.md:57` says the backup workflow is not written | Fine for testing only. Swagger and dev behaviour are on; no tested restore | Production environment, backups with a restore drill, uptime and deploy alerts. Hosting plan already exists | L |
| S1 | P1 | Security | `npm audit`: high in body-parser, multer, nodemailer, react-router, vite, effect, deepmerge-ts | Possible DoS or injection; reachability not analysed | Upgrade in a separate batch; majors need care | M |
| A3 | P1 | API | `razorpay.client.ts:89,150,177`, `s3-storage.service.ts:78,140`, `fcm.client.ts:120`: `fetch` with no timeout | A hung provider holds requests and workers | `AbortSignal.timeout`; retry only idempotent calls | S |
| O2 | P1 | Ops | `nestjs-pino` not wired; no error tracking or metrics; errors raised in guards return `requestId: "unknown"` (observed on a 401) | Production faults cannot be traced | Wire pino, assign request id in middleware, add error tracking | M |
| O3 | P1 | CI | `ci.yml` admin job only builds (no vitest, no Playwright); no Postgres service or `migrate deploy`; Render `autoDeploy: true` is not gated on CI in `render.yaml` | Broken migrations or UI can ship | Add admin tests, a migration job, gate deploys | M |
| O4 | P1 | Ops | No migration step in `Dockerfile.api` or `render.yaml`; manual per `DEPLOY.md:112` | New code can run against an old schema | Pre-deploy migrate step and expand/contract rule | S |
| M2 | P1 | Mobile | `android/key.properties` absent on this machine | Local release builds are debug-signed; Play rejects them. CI signing not checked | Create the upload key | S |
| A4 | P2 | API | `jwt.strategy.ts`: session read, user with roles and permissions, and a `lastUsedAt` write on every request | Several of the 11 statements per request; a write on every read | Throttle `lastUsedAt` (e.g. 5 min); cache permissions briefly, keeping revocation immediate | S to M |
| A5 | P2 | API | `main.ts` has no compression; no `content-encoding` on `/feed` (7.5 KB), materials 12.9 KB | More data on slow phones. Whether Render compresses at its edge was not checked | Check on the deployed URL first, then add compression if needed | S |
| A6 | P2 | API | Leaderboard query scans all 1,000,000 attempts (158 ms plan; over 500 ms under load); `Attempt` has no `submittedAt` index; hourly cron runs inside the API (`leaderboards.scheduler.ts`) | Cost grows with history; every instance would run the cron | Part of A1; index (schema change); one runner | S |
| A7 | P2 | API | `listDistrict` loads every member of a district before ranking (200 ms, 32 KB response here) | Grows with users | Filter by a join in the query | S |
| A8 | P2 | API | No `unhandledRejection` handler; no statement timeout or pool size set | One stray rejection stops the process; slow queries can drain the pool | Log and exit cleanly; set `statement_timeout`, `connection_limit` | S |
| A9 | P2 | API | 212 of 333 `findMany` calls have no `take` nearby (heuristic scan; many are bounded by their filter) | Some may grow without limit | Review learner paths first (today, progress, planner, mistakes) | M |
| M3 | P2 | Mobile | `splash.dart:31`: fixed 2,000 ms splash animation | Uses two thirds of the 3 s cold start budget | Shorten, or show once per install. This is a UI change, your call | S |
| M4 | P2 | Mobile | 123.5 MB universal APK including x86_64 | Large download for sideload; a Play app bundle serves one ABI | Ship AAB, or split per ABI; then measure with `--analyze-size` | S |
| M5 | P2 | Mobile | No offline or connectivity handling found beyond saved notes; no GET retry in `api_client.dart` | Slow or dropped networks show errors | Retry idempotent reads, clear offline state. Needs device testing | M |
| M6 | P2 | Mobile | `Image.network` without cache size in `home_banners.dart:58`, `revision_screens.dart:219`, `online_tools.dart:218`; 87 `ListView(` against 2 builder or sliver lists | Memory and jank on cheap phones (not measured) | Set `cacheWidth`; convert only lists that can be long | M |
| W1 | P2 | Admin | No `lazy()` routes; 1.9 MB single bundle; LCP about 4 s | Slow first load | Route-level code splitting | S to M |
| A10 | P3 | Local | `vidhyamithru-api` container is restart-looping: "Production JWT secrets must not use placeholder values" | Local compose is broken; the boot check works as designed | Supply real local secrets to compose | S |
| M7 | P3 | Mobile | 7 empty `catch (_) {}` blocks; unchecked casts such as `ads.dart:40`, `quiz_models.dart:163` | Silent failures; a bad payload shows an error or a red screen | Log through the M1 handler; harden learner parsing | S |
| S2 | P3 | Security | Admin keeps tokens in `localStorage` (`admin/src/lib/api.ts:12-38`) | XSS could take admin tokens; SRS NFR-SEC-04 asks for httpOnly cookies | Cookie-based refresh | M |

Rate limits use Redis storage when `REDIS_URL` is set. Render sets no `REDIS_URL` in `render.yaml`, so they are per instance there. There are 6 IDOR spec files for 17 tenant controller files; coverage per endpoint was not checked.

## Checked and fine

- Health and readiness endpoints exist; shutdown hooks are on; database connect retries.
- Quiz submit uses a locked transaction with a longer timeout.
- Lists for materials, blogs, mock tests and feed are paginated; page size is capped at 100.
- Notifications use the right index (0.3 ms).
- Admin has an error boundary and sensible query retry settings.
- Android has the `INTERNET` permission; push uses FCM HTTP v1.

## Old known issues (`PROJECT_REVIEW_AND_ROADMAP.md` §3.2)

| Item | Now |
|---|---|
| C1 git history, C2 internet permission, H4 FCM, H6 Redis throttler, M2 react-query | fixed |
| C3 release signing | code ready, key missing here (M2) |
| H3 mobile payments | no Razorpay or Play Billing package in `pubspec.yaml` (feature gap, outside this audit) |
| H5 admin tokens, H8 crash reporting and backups, M5 pino | still open |
| M8 CI | partly fixed: Flutter tests and lint run; admin tests and migrations do not |
| H1, H2, H7, M1, M3, M4, M6, M7, M9, M10 | not re-verified |

## Not measured

| Item | Reason |
|---|---|
| Cold start, frame times, jank, memory, crash-free rate, rebuilds, duplicate requests | No Android device or `adb`; no crash reporting |
| Per-ABI APK and AAB size | Only the existing universal APK was inspected; no new build |
| Live contest at 10,000 | Out of reach on one laptop |
| Payment and entitlement races | Code has row locks and conditional updates; no concurrency test run |
| Long-running memory leaks | Needs a soak test |
| Write endpoints other than quiz start and submit | Not exercised |
| Render and Neon latency | Production and hosted test were not touched |
| Remote CI status | `gh` not installed |

## Proposed batches (impact over effort)

| Batch | Findings | Proof of improvement | Needs approval for |
|---|---|---|---|
| 1. Submit and start correctness | A1 (stage 1), A2 | 100-user burst: 0 deadlocks, all periods filled, one attempt per 10 parallel starts | index, if used |
| 2. See failures | M1, O2, M7 | Forced test crash and API error show up with an id | crash and error tracking dependencies |
| 3. Fail safely | A3, A8 | Tests with a hung fake provider and a slow query | none |
| 4. Leaderboard scale | A1 (stage 2), A6, A7 | Submit p95 under 800 ms at 100 users | schema change |
| 5. Release pipeline | O3, O4, M2, S1 | CI runs admin tests and migrations; audit has no high findings | dependency upgrades, deploy config |
| 6. Speed | A4, A5, W1, M3, M4 | Statement counts, admin LCP under 2.5 s, APK size | splash change, compression dependency |
| 7. Mobile on a real phone | M5, M6 plus all unmeasured mobile items | Profile-build timings | a low-end Android device |
| Before launch | O1 | Restore drill done | hosting choice and cost |

## Repeating the load test

`docker start sargow-perf-pg` brings the load database back. The load scripts are in the session scratchpad, which is temporary; batch 1 should move them into `scripts/perf/` if you want to keep them. `docker rm -f sargow-perf-pg` removes the database when you are done.
