# Capacity and scaling of a NestJS 11 + Prisma 6 + Postgres + Redis monolith on small instances (late 2026)

Labels used below: **[MEASURED]** = figure from a cited source (vendor docs or a published benchmark, not measured on Sargow). **[ESTIMATE]** = my reasoning or arithmetic, no direct source. Nothing here was measured on Sargow itself; the load test in the last section is how to get real numbers.

## 1. What requests/sec can a small NestJS instance serve, and how does the HTTP adapter matter?

### Takeaway
Published micro-benchmarks show NestJS on Express at roughly 8k-23k req/s and on Fastify at roughly 33k-54k req/s on full-size hardware for trivial routes, but those numbers are irrelevant for a DB-backed API on 0.1-1 vCPU. A realistic DB-backed rate is tens to low hundreds of req/s per small instance, set by CPU share and by Postgres round-trips (an [ESTIMATE]).

### Cited Findings
- One same-API comparison on Node 22 reported NestJS on Express at 8,415 req/s versus 32,783 req/s on the Fastify adapter (about 3.9x), with zero errors — [DEV/levelup summary via search](https://levelup.gitconnected.com/i-built-the-same-api-in-5-node-js-8a26438bfeb6) (member-only; figure seen only in search snippet, treat as unverified).
- A benchmark repo reports nestjs-fastify 53,983 req/s versus nestjs-express 23,327 req/s — [rennanboni/benchmarks-nestjs-fastify](https://github.com/rennanboni/benchmarks-nestjs-fastify).
- A 2026 article reports Fastify 100,301, Express 53,400 and NestJS 11 on Fastify 41,159 req/s; Fastify's own page reports 91,539 versus Express 68,966 — [tech-insider](https://tech-insider.org/fastify-vs-express-vs-nestjs-2026/), [fastify.dev](https://www.fastify.dev/benchmarks/). Versions and dates across these 2026 pages are inconsistent, so rely on the trend (Fastify adapter roughly 1.5-4x over Express), not on the absolute numbers.
- Render's free web service is 512 MB RAM / 0.1 CPU and spins down after 15 minutes without traffic, taking about a minute to wake; 750 free instance-hours per month — [Render free docs](https://render.com/docs/free). Starter is listed at $7/mo, 512 MB, 0.5 CPU; Standard $25/mo, 2 GB, 1 CPU — [Render pricing](https://render.com/pricing.md).
- Render's cheapest paid Postgres plan (Basic-256mb) is listed as 0.1 CPU, 256 MB, max 100 connections; free Postgres expires after 30 days, 1 GB, no backups — [Render compute plans](https://render.com/docs/compute-plans?tab=postgres), [Render free docs](https://render.com/docs/free).

### Inferences
- [ESTIMATE] For a typical Sargow request (JWT guard, validation, 1-3 Prisma queries, JSON response, ~2-8 ms of CPU in Node): 0.1 vCPU gives roughly 10-30 req/s sustained, 0.5 vCPU roughly 50-150, 1 vCPU roughly 100-300. This assumes Express; Fastify adapter may add 20-50% headroom for the framework part but the DB and serialisation costs dominate. These are planning guesses and must be replaced by the k6 numbers.
- [ESTIMATE] Node is single-threaded: on a 1 vCPU box one process is right; more vCPUs need `cluster`/multiple instances, and each additional process multiplies Prisma pools and memory.
- [ESTIMATE] Memory: a Nest + Prisma process typically sits at 150-300 MB RSS; on a 256 MB instance it is at risk of OOM during bursts. 512 MB is a practical minimum. Running API and BullMQ worker (`worker.ts`) in one container on a small box saves RAM but couples failure modes.
- The 0.1 CPU free tier throttles hard under any burst (CPU share, not just cold start). Do not use it for anything exam-time.

### Gaps
- No credible published figure for NestJS + Prisma + Postgres end-to-end req/s on 0.1-1 vCPU instances. Everything above for that case is an estimate.

## 2. Prisma pool sizing, Postgres connection limits, and when PgBouncer is needed

### Takeaway
Prisma 6's default pool is `num_physical_cpus * 2 + 1` (so 3 on a 1-CPU box, but it counts the host's physical CPUs, not the container quota, so on shared hosts it can be much larger than intended). Set `connection_limit` explicitly (about 5-10 per instance) and budget total connections against the DB limit; add PgBouncer/pooled endpoint once instances times pool approaches the DB limit or when using serverless-style DB (Neon, Supabase).

### Cited Findings
- Prisma v6 default pool = `num_cpus::get_physical() * 2 + 1`; `pool_timeout` default 10 s; for several instances divide the pool among them — [Prisma v6 connection pool docs](https://www.prisma.io/docs/orm/v6/prisma-client/setup-and-configuration/databases-connections/connection-pool).
- In Prisma 7 (driver adapters) the `pg` adapter default pool max is 10, with different timeout defaults (pg connectionTimeoutMillis 0 = no timeout, idle 10 s) — [Prisma connection pool docs](https://www.prisma.io/docs/orm/prisma-client/setup-and-configuration/databases-connections/connection-pool). Sargow is on Prisma 6, but an upgrade changes these defaults silently; pin them explicitly.
- Prisma recommends an external pooler such as PgBouncer so apps do not exhaust DB connections; Prisma Postgres uses PgBouncer in transaction mode — same Prisma docs page.
- HikariCP's widely cited starting formula is `connections = (core_count * 2) + effective_spindle_count`; the author notes it was not analysed for SSDs, and says to load test around it — [HikariCP About Pool Sizing](https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing).
- The PostgreSQL wiki warns that some internal structures sized by `max_connections` scale O(N^2) or O(N log N), so very high `max_connections` has a cost — [Postgres wiki: Number of Database Connections](https://wiki.postgresql.org/wiki/Number_Of_Database_Connections).
- Supabase free (Nano) compute: 60 direct connections, 200 pooler clients, default pool size 15; direct plus pooler backend connections must stay under Postgres max connections — [Supabase pooling and limits](https://supabase.com/docs/guides/database/connecting-to-postgres/pooling-and-limits).
- Neon free: PgBouncer accepts up to 10,000 client connections (transaction mode) but the 0.25 CU free compute has about 112 `max_connections`; an older doc said about 100 — [Neon connection pooling docs](https://neon.com/docs/connect/connection-pooling), [Neon support recap](https://neon.com/blog/postgres-support-case-recap). Verify with `SHOW max_connections;`.
- Render Basic-256mb Postgres: max 100 connections (see section 1).

### Inferences
- [ESTIMATE] Budget: `(API instances x pool) + (worker instances x pool) + 5-10 reserved (migrations, psql, monitoring) <= max_connections`. Example for the free stack: 1 API x 5 + 1 worker x 3 + 10 reserved = 18, comfortably under 60-112.
- [ESTIMATE] More connections do not mean more throughput: a 0.25-1 vCPU Postgres saturates its CPU with about 4-10 active queries. A pool above ~10 per small DB mostly queues inside Postgres instead of inside the app; a short `pool_timeout` plus a fast 503 is better than a long queue.
- PgBouncer in transaction mode with Prisma needs `?pgbouncer=true` (disables prepared statements) and a direct URL for `prisma migrate` (Prisma docs recommend direct connections for CLI). Not needed at one or two API instances; needed when pools times instances approaches the limit, or when the DB host forces it (Neon/Supabase use their pooler endpoints).
- Advisory locks in Sargow (`$executeRaw` with session-level locks) are unsafe through a transaction-mode pooler; use transaction-level `pg_advisory_xact_lock` or the direct connection for those jobs. [ESTIMATE/design note derived from how PgBouncer transaction mode works.]
- Prisma 6 default `num_physical_cpus*2+1` is computed from the host CPU count, not the cgroup quota; in a 0.1-vCPU container on a 16-core host that can give 33 connections. [ESTIMATE; verify by logging pool size or checking `pg_stat_activity` count.]

### Gaps
- Could not confirm Supabase/Neon/Render numbers at "late 2026" beyond the cited docs; free-tier terms change often (Render free Postgres 30-day expiry is a hard risk for production).

## 3. DAU to peak-concurrent ratios for learning apps

### Takeaway
Generic capacity-planning guidance uses 10-20% of DAU as peak-minute concurrency; for a learning app, scheduled events (live class, quiz start, exam end) push concurrency far above the average ratio, so plan from event size (cohort size x participation), not from DAU percentage.

### Cited Findings
- Most sources cite 10-20% of DAU active in peak minutes; one load-testing vendor cites about 15 concurrent per 100 DAU; suggestions of 20-30% headroom on top — [LoadFocus](https://loadfocus.com/blog/?p=3369), [Fora Soft](https://forasoft.com/blog/article/why-active-app-users-are-important-1056), [system design worksheet](https://sharief007.github.io/dev-docs/design-concepts/capacity-estimation/). These are blogs and vendor pages, not authoritative standards.
- Design for about 3x average load with autoscaling for 5-10x spikes (same cluster of sources).
- k6 docs give the conversion: concurrent users = hourly sessions x average session duration (s) / 3600 (Little's Law) — [Grafana k6: calculate concurrent users](https://grafana.com/docs/k6/latest/testing-guides/calculate-concurrent-users/).
- Edtech DAU/MAU: about 20% is a common "good" target; Duolingo sits well above education peers; no authoritative education-category median found — [CleverTap](https://clevertap.com/blog/dau-vs-mau/), [Sensor Tower on Duolingo](https://sensortower.com/blog/duolingo-redefining-engagement-in-the-ed-tech-space).

### Inferences
- [ESTIMATE] The 5-10% figure in the brief is plausible for a mobile app with short sessions spread through the day (a student app opened for 5-10 min, 2-3 times a day, in an evening-heavy pattern gives peak-hour concurrency of maybe 3-8% of DAU). Use 5-10% as the steady-state planning ratio and 20-30% (or the whole enrolled cohort) for scheduled events.
- [ESTIMATE] Requests per concurrent user: an active mobile user generates roughly 1 request per 5-15 s while interacting (0.07-0.2 req/s). So 1,000 concurrent users is roughly 70-200 req/s average, with a 2-3x burst factor. Quiz-taking users are lighter (few requests) until submit.
- [ESTIMATE] For Kerala PSC/SSLC style users, evening (7-10 pm IST) concentration and a Sunday mock-test pattern are likely; validate with analytics once live.

### Gaps
- No published edtech-specific peak/DAU measurement found; the ratio should be calibrated from Sargow's own telemetry after launch.

## 4. Quiz-submission bursts and leaderboards

### Takeaway
The dominant risk is synchronised "submit at the end" plus "refresh leaderboard" at the same instant. Absorb it by making submission cheap and idempotent, scoring asynchronously (or in a bounded synchronous path), and serving the leaderboard from Redis/cache rather than recomputing from Postgres.

### Cited Findings
- A developer benchmark of 10,000 concurrent exam submissions found 28% failed with direct DB insert; a queue plus batched writes accepted them quickly — [DEV: Queue vs direct insert](https://dev.to/jufianto/queue-vs-direct-insert-what-happens-when-10000-users-hit-your-database-at-once-4b6). Single blog benchmark, hardware unspecified; treat as illustrative.
- A reported 25,000-student exam start overwhelmed a system even with autoscaling configured, because scaling lags a step burst — [DEV: The thundering herd problem](https://dev.to/deepakinsights/the-thundering-herd-problem-j7b).
- Jitter on client retries breaks synchronisation (thundering herd mitigation) — [PayPal Tech](https://medium.com/paypal-tech/thundering-herd-jitter-63a57b38919d); caching and request coalescing for herds — [Redis blog](https://redis.io/blog/how-to-tame-the-thundering-herd-problem).
- Digital-exam provider notes scaling is monitored and servers added manually ahead of load — [Janison](https://janison.com/resources/post/what-it-really-takes-to-run-large-scale-digital-exams-well).
- Redis sorted-set ZADD complexity is O(log N); a community test reported about 55k ZADD/s and Redis' own benchmark about 180k SET/s on unspecified hardware — [Redis leaderboard docs](https://redis.io/docs/latest/develop/use-cases/leaderboard/), [redis benchmarks](https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/benchmarks/). Upstash free tier: 500K commands/month, 10,000 commands/s cap — [Upstash pricing](https://upstash.com/pricing/redis).
- No detailed public postmortem from a named edtech company on end-of-exam submission storms was found.

### Inferences
- [ESTIMATE] Burst arithmetic: 2,000 students finishing a timed test within a 60 s window is about 33 submits/s average, 2-3x at the peak (about 70-100/s). If each submit does 5-10 queries (insert attempt, answers, scoring read of the question key, entitlement, leaderboard update, notifications), that is 350-1,000 queries/s on the DB for that minute, which a 0.25-1 vCPU Postgres will not sustain. Hence: write the attempt and answers in one transaction (or one `createMany`), score server-side from a cached answer key, enqueue leaderboard/notification/report work to BullMQ.
- Sargow's rule that scoring is server-side (`modules/quizzes/scoring.ts`) is compatible with this: cache the answer key per quiz in Redis/memory (invalidate on publish) so scoring does no per-question DB reads.
- Make submit idempotent (unique key on attempt id) so client retries during overload do not double-write; client retry with exponential backoff plus jitter.
- Save answers incrementally during the test (autosave every N questions or 30-60 s, jittered) so end-of-test submit carries little data and a lost submit can be recovered from autosave. Spreads load across the test instead of one spike.
- Stagger or randomise result-release and leaderboard refresh; serve leaderboard top-N from a Redis sorted set or a 5-15 s cached snapshot; users read their own rank lazily.
- Live-class start (everyone joining at HH:MM): rely on the video provider's infrastructure for media (never proxy through the monolith), cache the join-info endpoint, and add jitter to client "join" polling.
- Upstash free's 500K commands/month is exhausted fast by BullMQ polling and leaderboard writes (BullMQ is chatty: an idle worker alone issues many commands per hour) [ESTIMATE; verify in the Upstash console]; use a Redis with flat pricing for BullMQ.

### Gaps
- No measured data for Sargow's actual submit path (queries per submit). Count them in a dev profile before sizing.

## 5. What breaks first, and the standard fixes

### Takeaway
Order of failure on small stacks (an [ESTIMATE] from the sources' guidance and typical Node/Postgres behaviour): (1) Postgres connections/CPU on the DB instance, (2) API CPU share (0.1-0.5 vCPU) causing event-loop lag and latency collapse, (3) API memory OOM on 256-512 MB, (4) Redis command quota or memory eviction, (5) bandwidth/egress for media. Fix order: connection budget and pool limits, then caching, then queue the writes, then rate limit and CDN, then vertical scale, then read replica.

### Cited Findings
- BullMQ production requirements: persistence enabled (AOF preferred), `maxmemory-policy` set to `noeviction`, automatic reconnection; eviction causes lost jobs and "OOM command not allowed" errors — [BullMQ going to production](https://docs.bullmq.io/guide/going-to-production).
- Pooler absorbs client connection counts but concurrent queries are limited to server pool size; excess waits (Neon FAQ) — [Neon pooling docs](https://neon.com/docs/connect/connection-pooling).
- Queue-based absorption of submit bursts (see section 4); jitter and caching for herds (see section 4).

### Inferences
- Standard fixes, in the order a senior architect would apply them for this app:
  1. **Connection budget**: explicit `connection_limit`, `pool_timeout` of 5-10 s, `statement_timeout` and `idle_in_transaction_session_timeout` on the DB role, keep `max_connections` low.
  2. **Indexes and query shape**: fix N+1 and unbounded lists (pagination everywhere), check `EXPLAIN` on feed, leaderboard, quiz-start, entitlement queries; this is usually the largest single win on a small DB.
  3. **Cache read-mostly content**: published content tree (classes, chapters, notes, PYQ metadata), quiz answer keys, entitlements (short TTL) in Redis or in-process LRU; HTTP `Cache-Control`/ETag for public content.
  4. **Queue the writes** that do not need to block the user: notifications, reports, campaigns, streak updates, leaderboard fan-out (Sargow already has BullMQ queues).
  5. **Rate limit**: Throttler per user/IP with stricter limits on auth/OTP/AI tutor; separate bucket for submit endpoints; shed load (503 + Retry-After) before the event loop lags.
  6. **CDN** for static assets, notes PDFs, images, video (object storage + CDN); never serve media from the API instance.
  7. **Scale up before out** for the DB (more RAM and CPU is the cheapest fix); add a **read replica** only when reads (feed, leaderboard fallbacks, reports) dominate and caching is exhausted; it adds replication-lag and routing complexity. Not needed at the scale of the first two tiers below.
  8. **Pre-scale for scheduled events**: because exams and live classes are scheduled, bump instance size ahead of the event rather than relying on reactive autoscaling (the 25k-student account shows autoscaling lag). [Inference from the DEV account and Janison note.]
- Event-loop lag is the best early-warning metric for Node (alert on p99 loop delay above ~100-200 ms); not sourced, general practice.

### Gaps
- No Sargow-specific profiling yet; the actual first bottleneck needs a k6 run with `pg_stat_statements` and `pg_stat_activity` enabled.

## 6. Capacity estimates: free vs about $25/mo vs about $100/mo stack

### Takeaway
All figures here are [ESTIMATE]s derived from the assumptions stated; they are order-of-magnitude. Rule used: peak concurrent = 5-10% of DAU in steady state, DAU = 10-20% of registered users (edtech DAU/MAU of about 20% and MAU a fraction of registered), and the stack is sized by the weakest component (the DB).

### Cited Findings (inputs only)
- Free-tier terms: Render free web 0.1 CPU/512 MB with spin-down; free Postgres 30-day expiry, 1 GB, no backups — [Render free docs](https://render.com/docs/free). Supabase Nano 60 direct / 200 pooler clients — [Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres/pooling-and-limits). Neon free about 112 max_connections — [Neon recap](https://neon.com/blog/postgres-support-case-recap). Upstash free 500K commands/month — [Upstash](https://upstash.com/pricing/redis). Render Starter $7 (0.5 CPU, 512 MB), Standard $25 (1 CPU, 2 GB) — [Render pricing](https://render.com/pricing.md).

### Inferences (estimates)
| Stack | Example composition | Sustained API req/s | Realistic steady concurrent users | DAU | Registered users | Exam-event ceiling |
|---|---|---|---|---|---|---|
| Free | 1 API on 0.1 CPU/512 MB (spins down), free Postgres (Supabase Nano/Neon free), free Redis | about 10-30 | about 50-150 | about 500-1,500 | about 3,000-10,000 | about 100-300 simultaneous submitters; cold starts and 30-day DB expiry (Render) make it unfit for a paying launch |
| About $25/mo | 1 API 0.5-1 vCPU/512 MB-2 GB (Render Starter/Standard or small VPS), small paid managed Postgres (1 GB) or VPS-hosted Postgres, small Redis | about 50-200 | about 300-800 | about 3,000-8,000 | about 20,000-50,000 | about 500-1,000 simultaneous submitters if submit is queued and answer key cached |
| About $100/mo | 2 API instances x 1-2 vCPU, separate worker, Postgres 2 vCPU/4 GB with PgBouncer, Redis 1 GB persistent, CDN for media | about 300-800 | about 1,500-4,000 | about 15,000-40,000 | about 100,000-250,000 | about 3,000-5,000 simultaneous submitters with queueing; pre-scale for events |

- Derivation example for the $25 row: 150 req/s sustained / 0.1 req/s per active user = 1,500 users at saturation, derate to 50% for headroom and burst, giving about 800 concurrent; 800 / 8% peak ratio = 10,000 DAU upper bound, tabulated conservatively at 3,000-8,000 because Postgres, not API CPU, is likely the cap.
- These are not guarantees: a single unindexed endpoint or N+1 can cut every number by 5-10x. Treat the table as hypotheses for the k6 plan.
- Cost note: managed Postgres is the main driver; at $25 a single VPS (for example 2 vCPU/4 GB) running API+Postgres+Redis in Docker can exceed a PaaS split but removes managed backups and failover (an operational risk, not a capacity one). [ESTIMATE; prices not verified for this note beyond Render.]

### Gaps
- Provider prices beyond Render (Hetzner/Fly/Railway/managed Postgres tiers) were not verified in this research pass; check current pricing pages before budgeting.

## 7. How to load test and chaos test, with pass/fail thresholds

### Takeaway
Use k6 with open-model (arrival-rate) scenarios for realistic burst tests, run against a staging stack that mirrors production sizing, record DB-side metrics, and gate on error rate, p95/p99 latency, pool wait and recovery time. Add Toxiproxy (and plain container kills) for Postgres/Redis fault tests. Thresholds below are architect conventions ([ESTIMATE]/opinion) except where a source is cited.

### Cited Findings
- k6 thresholds are declared in `options.thresholds`, e.g. `http_req_failed: ['rate<0.01']`, `http_req_duration: ['p(95)<200']`; `abortOnFail` with `delayAbortEval` stops a run early — [Grafana k6 thresholds](https://grafana.com/docs/k6/latest/using-k6/thresholds/).
- `constant-arrival-rate` starts VUs up to `maxVUs` to reach a target rate and warns when it cannot (meaning the system or generator is saturated) — [Grafana community thread](https://community.grafana.com/t/getting-incorrect-iteration-and-http-req-metrics-when-running-parallel-scenarios/98620).
- k6 has a breakpoint (find the limit) learning path — [Grafana: build a breakpoint script](https://grafana.com/docs/learning-paths/find-k6-limits/build-breakpoint-script/).
- Concurrent users formula via Little's Law — [Grafana k6 guide](https://grafana.com/docs/k6/latest/testing-guides/calculate-concurrent-users/).
- Toxiproxy (Shopify) is a TCP proxy with toxics: latency, down, bandwidth, slow_close, timeout, reset_peer, slicer, limit_data; `toxicity` can apply a toxic to a fraction of connections (example reset_peer at 0.3 on Postgres); latency above client timeout behaves like failure, useful for testing Redis circuit breakers — [Docker blog on Toxiproxy](https://www.docker.com/blog/developing-resilient-applications-with-toxiproxy-and-testcontainers/), [OneUptime guide](https://oneuptime.com/blog/post/2026-02-08-how-to-use-docker-for-chaos-engineering-with-toxiproxy/view), [Redis circuit breaker post](https://dev.to/akarshan/testing-redis-circuit-breaker-with-toxiproxy-4p8a). Parameter names vary by version; check the official README.
- BullMQ needs `noeviction` and persistence; relevant for Redis kill tests — [BullMQ going to production](https://docs.bullmq.io/guide/going-to-production).
- autocannon is a Node HTTP benchmarking tool (not researched in this pass; see Gaps).

### Inferences (recommended plan)
**Load test scenarios (k6)**
1. *Smoke*: 1 VU, all critical flows, 0 failures.
2. *Baseline/steady*: `constant-arrival-rate` at expected peak (e.g. 50-100 req/s) for 15-30 min, realistic mix (about 70% reads: content tree, feed, today; 20% quiz fetch/answer save; 10% auth/profile). Use thousands of distinct seeded users and tokens (not one) so caches and RLS/tenant paths behave realistically; pre-generate JWTs or log in during setup, outside the measured window.
3. *Ramp to breakpoint*: `ramping-arrival-rate` until thresholds fail; record the knee (req/s where p95 doubles) as measured capacity, and run at 50-60% of it as the supported limit.
4. *Exam-end spike*: all N virtual students submit within 30-60 s (shared-iterations or a step arrival rate), including client retries; verify no duplicate attempts, all submissions persisted and scored, leaderboard consistent within 60 s.
5. *Soak*: 2-4 h at 50% of peak to catch memory leaks, pool leaks, Redis memory growth, and BullMQ backlog.
6. *Live-class join storm*: join endpoint at N users in 60 s.
- autocannon is fine for quick single-endpoint checks (`autocannon -c 100 -d 30 URL`) but is closed-model (fixed connections), which hides overload; prefer k6 arrival-rate for capacity claims. [Inference]
- Capture alongside k6: `pg_stat_activity` count, `pg_stat_statements` top queries by total time, Prisma pool wait, Node event-loop lag, RSS, container CPU throttling, Redis `used_memory`/ops/s, BullMQ queue depth/age.
- Run the generator off the box under test (a 0.1-1 vCPU generator is itself a bottleneck); watch for k6 "dropped iterations" as a sign of generator or SUT saturation.

**Suggested pass/fail thresholds ([ESTIMATE]/convention; tune to product SLOs)**
- At target load: `http_req_failed` rate < 0.5-1%; read endpoints p95 < 300-500 ms, p99 < 1 s; write/submit p95 < 1-2 s, p99 < 3-5 s (submit must be accepted, not necessarily scored, within that time).
- 0 lost or duplicated quiz submissions; 100% of accepted submissions scored and visible within 60 s.
- DB connections never above 80% of `max_connections`; Prisma pool timeouts (P2024) = 0 at target load; API CPU < 70% sustained; RSS < 75% of limit with no upward trend over soak; event-loop p99 lag < 100-200 ms.
- Overload behaviour: above capacity the system sheds with 429/503 and recovers to baseline latency within 60 s of load dropping; no crash loops, no unbounded queue growth.
- BullMQ backlog drains to zero within 5 minutes after the exam-end spike (or a stated SLO).

**Chaos tests (run at about 50% of peak load, with k6 running)**
| Fault | How | Pass criteria (convention) |
|---|---|---|
| Kill Postgres | `docker stop` the DB container, or Toxiproxy `down`, 30-60 s, then restore | API stays up, returns fast 503 (not hangs beyond `pool_timeout`), health endpoint reports degraded; after restore, recovery < 30-60 s without app restart; no connection leak; cached/public endpoints may still serve |
| Kill Redis | stop Redis 60 s | Core learner flows (content, quiz submit) keep working or degrade gracefully; no unhandled promise rejections; BullMQ jobs not lost after restore (requires AOF); throttler behaviour defined (fail-open for reads, fail-closed for OTP is a decision to make explicitly per Sargow's fail-closed rule) |
| DB latency | Toxiproxy `latency` 200-1000 ms (+ jitter) on Postgres | Timeouts fire, no unbounded request pile-up, p99 degrades gracefully, load shedding triggers |
| Redis latency / timeout | Toxiproxy `latency` above client timeout, `timeout` toxic | Circuit breaker or timeout limits the blast radius; API p95 for non-Redis routes unaffected |
| Connection resets | Toxiproxy `reset_peer` toxicity 0.1-0.3 | Prisma reconnects, transient errors retried only for idempotent operations, error rate bounded |
| Restart under load | roll or `kill -9` the API container mid-spike; also SIGTERM | Graceful shutdown (Nest `enableShutdownHooks`) drains in-flight requests, load balancer stops routing, in-flight submits are not lost (idempotent retry succeeds), recovery < 60 s |
| Worker kill | kill worker mid-job | Jobs retried (BullMQ stalled-job handling), no duplicate side effects (idempotent processors) |
| Resource pressure | `docker run --memory`/`--cpus` limits at the target instance size | OOM and CPU-throttling behaviour known; instance size minimum validated |
| DB connection exhaustion | scale API replicas beyond budget in staging | Errors are fast and clear; documents the cliff |

### Gaps
- autocannon docs were not fetched; usage above is from general knowledge.
- No sourced pass/fail standards exist; thresholds above are conventional engineering judgement and should be agreed with product SLOs.
- Sargow-specific checks (how the Throttler store behaves when Redis is down, whether the API boots without Redis in production per `production-config.ts`) were not inspected in this pass.

## Source-quality notes
- Primary sources: Prisma, Supabase, Neon, Render, BullMQ, Grafana k6, HikariCP and Postgres wiki docs.
- Weaker sources: NestJS benchmark blogs (inconsistent versions and dates, some member-only), DAU-concurrency percentages (vendor/blog consensus, no authoritative standard), the exam-burst anecdotes (single developer accounts).
- All user-capacity tables and per-instance req/s figures are estimates, not measurements.
