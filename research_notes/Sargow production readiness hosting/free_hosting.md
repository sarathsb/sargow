# Free Hosting Options for Sargow (NestJS API + BullMQ worker + Postgres/btree_gist + Redis + static sites + S3 storage), India-first. Researched 2026-12-02

Method note: figures come from provider pricing/docs pages fetched on 2026-12-02 unless marked otherwise. Several pages were fetched through a summarising tool, so exact numbers should be re-checked on the live page before purchase. Not verified: Netlify official limits, Vercel numeric limits, Oracle India region capacity, Azure, Brevo/Resend official pages, Supabase free-tier regions. INR figures assume roughly 1 USD = 85-90 INR (assumption, not sourced).

## Q1. Which free tiers actually survive production (no sleeping, no DB deletion)?

### Takeaway
Almost no free compute tier is production-grade: Render free web sleeps after 15 min and its free Postgres is deleted after 30 days + 14 days grace; Railway free sleeps; Koyeb closed free signups. The durable free pieces are the static/object layers (Cloudflare Pages, R2, Netlify, B2) and Neon's free Postgres (never deleted, but suspends compute after 5 min idle). Free tiers are fine for beta; a paid always-on API (about $7/month) is the realistic floor for anything users depend on.

### Cited Findings
- Render free web service: 0.1 CPU / 512 MB, spins down after 15 min of no inbound traffic, ~1 min to wake, 750 instance hours per workspace per month, ephemeral filesystem, outbound SMTP ports 25/465/587 blocked, no one-off jobs, no shell — [Render docs: Free](https://render.com/docs/free)
- Render free Postgres: one per workspace, 1 GB, expires 30 days after creation, 14-day grace then deleted, no backups, no managed pooling — [Render docs: Free](https://render.com/docs/free)
- Render free Key Value: in-memory only, all data lost on restart (25 MB RAM, 50 connections per pricing page; free Postgres 256 MB RAM and 100 connections) — [Render docs: Free](https://render.com/docs/free), [Render pricing](https://render.com/pricing.md)
- Render regions: Oregon, Ohio, Virginia, Frankfurt, Singapore; region cannot be changed after creation (third-party review dated Aug 2026) — [jwatte review](https://jwatte.com/blog/render-com-platform-review.md)
- Render plan change Apr 23 2026 (legacy workspaces auto-migrated 1 Aug 2026): Hobby workspace $0 with 5 GB included bandwidth (was 100 GB), Pro $25/month flat with 25 GB (was 500 GB), overage $0.15/GB; Starter instance $7, Standard $25; Postgres Basic-256mb $6, Basic-1gb $19, storage $0.30/GB — [jwatte review](https://jwatte.com/blog/render-com-platform-review.md), [Render pricing](https://render.com/pricing.md). Render's own blog on the change: [Render blog](https://render.com/blog/better-pricing-for-fast-growing-teams)
- Render Key Value paid: Standard $10/month for 256 MB — [Render pricing](https://render.com/pricing.md)
- Neon Free plan: permanent, no card; 100 CU-hours/project/month, up to 2 CU (8 GB RAM); compute always scales to zero after 5 min idle (cannot be disabled); 1 GB storage per project (20 GB account-wide); 5 GB egress/month; 10 branches; 6-hour restore window; 5 GB object storage; hitting CU-hours or egress suspends compute until next period; exceeding storage blocks writes; no data deleted — [Neon pricing](https://neon.com/pricing)
- Neon paid: Launch $0.106/CU-hour, Scale $0.222/CU-hour, storage $0.35/GB-month, 500 GB egress included then $0.10/GB; pooling up to 10,000 pooled connections per compute on all plans — [Neon pricing](https://neon.com/pricing)
- Supabase Free: 500 MB DB on shared CPU / 500 MB RAM, 5 GB egress, 1 GB files, 50k MAU, 2 active projects, paused after 1 week of inactivity. Pro from $25/month (8 GB disk, 250 GB egress, $10 compute credit covering one Micro, never paused) — [Supabase pricing](https://supabase.com/pricing)
- Upstash Redis Free: 500K commands/month, 250 MB, 10 MB max request, 10 GB bandwidth, 10k commands/s, 1 DB; pay-as-you-go $0.20 per 100K commands; fixed plan from $10/month for 250 MB — [Upstash pricing](https://upstash.com/pricing/redis)
- Railway: Free plan $0 with $1/month credit, up to 1 vCPU / 0.5 GB per service, services sleep; 30-day trial $5 credit; Hobby $5/month incl. $5 usage, always on; resources about $20/vCPU-month and $10/GB-month, egress $0.05/GB — [Railway pricing](https://railway.com/pricing). Singapore region and worker services not confirmed on that page.
- Fly.io: no classic free tier; $1 credit without card, then after adding a card $5/month of usage credit; Free plan capped at 3 Machines; shared-cpu-1x 1GB in Singapore $8.50/month; baseline shared-cpu-1x 256MB $2.19, 512MB $3.69, 1GB $6.70 (us); Managed Postgres Developer plan $4/month; volumes $0.15/GB-month. Egress: Singapore $0.04/GB, Mumbai $0.12/GB — [Fly pricing](https://docs.fly.io/about/pricing). Mumbai machine prices not listed on page.
- Koyeb: Mistral AI announced acquisition 17 Feb 2026; new users can no longer sign up for the free Starter tier; existing orgs unaffected — [TechCrunch](https://techcrunch.com/2026/02/17/mistral-ai-buys-koyeb-in-first-acquisition-to-back-its-cloud-ambitions), [Koyeb blog](https://www.koyeb.com/blog/koyeb-is-joining-mistral-ai-to-build-the-future-of-ai-infrastructure). Treat Koyeb as unavailable for new free use.
- Cloudflare R2 free: 10 GB-month storage, 1M Class A, 10M Class B ops per month; paid $0.015/GB-month, $4.50/M Class A, $0.36/M Class B; zero egress fees — [R2 pricing](https://developers.cloudflare.com/r2/pricing/)
- Cloudflare Workers Free: 100,000 requests/day, 10 ms CPU per request, 50 subrequests — [Workers limits](https://developers.cloudflare.com/workers/platform/limits/). Pages free-tier build/bandwidth limits and NestJS compatibility not covered by what I fetched.
- Backblaze B2: first 10 GB free, $6.95/TB/month, egress free up to 3x average monthly stored data then $0.01/GB, free egress to Cloudflare/Fastly partners — [Backblaze pricing](https://www.backblaze.com/pricing.md)
- Vercel Hobby is restricted to non-commercial personal use; commercial needs Pro — [Vercel Hobby](https://vercel.com/docs/plans/hobby), [Vercel fair use](https://vercel.com/docs/limits/fair-use-guidelines). A Sept 2026 report says Hobby deployments over 10 GB storage get deleted — [The New Stack](https://thenewstack.io/vercel-hobby-deployment-retention/) (summary only, not opened).
- Netlify free: third-party sources say 300 credits/month hard limit, commercial use allowed, credit-based billing since Sept 2025 and revised April 2026 — [cmaven comparison](https://cmaven.github.io/en/hosting/netlify-vercel-static-hosting-comparison/) (NOT verified on Netlify's site).
- Oracle Cloud Always Free: Ampere A1 allowance quietly cut from 4 OCPU/24 GB to 2 OCPU/12 GB effective 15 June 2026 (3,000 to 1,500 OCPU-hours); no announcement; free-only accounts exceeding it had instances shut down; unconfirmed reports that pay-as-you-go-upgraded accounts keep 4/24 — [InfoQ](https://www.infoq.com/news/2026/07/oracle-cloud-free-tier-limits/). Idle compute may be reclaimed if 95th-percentile CPU <20% over 7 days — [Oracle docs](https://docs.oracle.com/iaas/Content/FreeTier/resourceref.htm). Frequent "out of host capacity" errors reported by users — [Oracle community](https://community.oracle.com/customerconnect/categories/oci-arm-compute).
- Aiven free PostgreSQL: 1 GB storage, 1 GB RAM, 1 CPU, single node, one free service per type; powered off when inactive; positioned for prototyping — [Aiven docs](https://aiven.io/docs/products/postgresql/concepts/pg-free-tier), [Aiven free plan](https://aiven.io/docs/platform/concepts/free-plan). Developer tier paid from about $5-8/month (sources conflict) — [Aiven blog](https://aiven.io/blog/new-developer-tier-for-aiven-for-postgres)
- CockroachDB Cloud: pricing page shows 30-day trial with $400 credit then clusters pause (deleted after 30 more days without payment); no standing free plan found on that page; Mumbai and Singapore listed as regions; Standard $0.092/vCPU-hour (page internally inconsistent with "from $0.057") — [Cockroach pricing](https://www.cockroachlabs.com/pricing/). Likely not a free option.
- Google Cloud: $300 Welcome credit for 90 days; Always Free includes 1 e2-micro per month (region restrictions to US regions historically, not re-verified) — [Google Cloud Free](https://docs.cloud.google.com/free)
- AWS: since 15 July 2025 new accounts get $100 credits plus up to $100 more; Free plan ends at 6 months or when credits run out; limited services; evaluation use — [AWS announcement](https://aws.amazon.com/about-aws/whats-new/2025/07/aws-free-tier-credits-month-free-plan). Older 12-month model still referenced on some AWS pages.
- Email: Resend free 3,000 emails/month (one guide says 100/day; one outlier source says 100/month, likely wrong), $20/month for 50k; Brevo free 300/day (~9,000/month); SES about $0.10 per 1,000 (Mumbai price not found) — [WPMailSMTP Resend review](https://wpmailsmtp.com/resend-review.md), [Brevo blog](https://www.brevo.com/blog/amazon-ses-alternatives/). Not verified against official pages.

### Inferences
- Survives production without sleeping or deletion: Cloudflare Pages/R2, Netlify (if commercial terms confirmed), B2, Neon free DB (with cold starts), Supabase free only if there is weekly activity. None of the free compute tiers do.
- Render free Postgres is a trap (deleted ~44 days after creation). Do not use it even for beta data you want to keep.
- Vercel Hobby is not usable for a commercial product; use Cloudflare Pages or Netlify for the admin, learner and marketing static sites instead.
- Because Render blocks SMTP ports on free, send mail via HTTPS API (Resend/Brevo) from day one. The existing OTP/email stubs would need an HTTP provider.
- Render's August 2026 cut to 5 GB bandwidth on Hobby makes static sites there unattractive; put static sites on Cloudflare Pages instead.

### Gaps
- Pages free build limits, Netlify official limits, Vercel numeric limits, Azure free tier (12-month and always-free VM/DB), and Supabase free-tier regions were not verified.
- Whether Koyeb Starter is still reachable for existing accounts' new services was not checked.

## Q2. Connection limits for Postgres free tiers vs Prisma/NestJS (pgbouncer needs)?

### Takeaway
Neon is the best fit: it supports btree_gist and offers pooled endpoints (10,000 pooled client connections); its free tier supports Singapore (no Mumbai). Render free Postgres allows 100 connections but has no pooler; Supabase Nano is 60 direct / 200 pooled. Prisma needs care with transaction-mode poolers.

### Cited Findings
- Neon: btree_gist supported on every offered version, PG14 to PG19 — [Neon extensions](https://neon.com/docs/extensions/pg-extensions)
- Neon regions: AWS Singapore (aws-ap-southeast-1) available; no Mumbai (request via support/Discord); Azure regions deprecated for new projects — [Neon regions](https://neon.com/docs/introduction/regions)
- Neon pooling: all plans include pooling up to 10,000 pooled connections per compute — [Neon pricing](https://neon.com/pricing)
- Supabase: Nano compute 60 direct and 200 pooler connections (troubleshooting page; paid Micro stated the same on pricing page); shared Supavisor pooler is IPv4, dedicated PgBouncer only on Pro+; transaction-mode idle connections closed after 5 min — [Supabase pooling docs](https://supabase.com/docs/guides/database/connecting-to-postgres/pooling-and-limits), [Supabase pricing](https://supabase.com/pricing)
- Render free Postgres: 256 MB RAM, 100 connections, no pooling — [Render pricing](https://render.com/pricing.md), [Render docs](https://render.com/docs/free)
- Cockroach lists Mumbai and Singapore — [Cockroach pricing](https://www.cockroachlabs.com/pricing/)

### Inferences
- Prisma on Neon: use the pooled host for runtime (`?pgbouncer=true`, small `connection_limit`) and the direct host as `directUrl` for `prisma migrate deploy`. This is standard Prisma practice, not read from these sources.
- Project-specific risk (from CLAUDE.md): the code takes advisory locks with `$executeRaw`. Session-level advisory locks do not work reliably through a transaction-mode pooler, so the worker/daily-loop jobs should use the direct connection or transaction-scoped locks. Needs a code check.
- Two Node processes (API + worker) each with Prisma default pool (cpu*2+1) will multiply connections; set `connection_limit` low (3-5) on free DBs.
- The live-class overlap exclusion constraint needs btree_gist: confirmed on Neon. Render, Fly, Supabase Postgres normally ship contrib extensions but I did not verify each; Cockroach does not support PG exclusion constraints in general (my knowledge, not sourced), so avoid it.
- Latency: Neon Singapore (about 40-60 ms to Kerala, estimate) vs Render Singapore; keep API and DB in the same region (Singapore) to avoid per-query cross-region latency.

### Gaps
- Free-tier Supabase connection limit not stated on the pricing page; Supabase Mumbai/Singapore availability on free not confirmed.
- Neon max_connections on 0.25 CU not retrieved.

## Q3. Can a worker process run free anywhere?

### Takeaway
Not as a separate always-on process on any reliable free tier. Render has no free background worker; Railway free sleeps; Fly needs a card ($5 credit); Koyeb free closed; Oracle A1 (2 OCPU/12 GB) and GCP e2-micro can host it but with reclaim/capacity/ops risk. The practical free approach is to run BullMQ workers inside the API process.

### Cited Findings
- Render: background workers have no free instance type; cheapest is $7/month (0.5 CPU... "less than 1 CPU", 512 MB) — [Render pricing](https://render.com/pricing.md), [Activepieces summary](https://www.activepieces.com/blog/render-pricing-2026-free-tier-workers-total-cost.md) (sources disagree; one claims free workers exist)
- Render free web services spin down after 15 min of no inbound traffic, so an in-process worker would also stop — [Render docs](https://render.com/docs/free)
- Fly free plan capped at 3 Machines with $5 monthly credit after adding a card — [Fly pricing](https://docs.fly.io/about/pricing)
- Oracle A1 Always Free 2 OCPU/12 GB since June 2026, reclaim rule for idle — [InfoQ](https://www.infoq.com/news/2026/07/oracle-cloud-free-tier-limits/), [Oracle docs](https://docs.oracle.com/iaas/Content/FreeTier/resourceref.htm)
- Upstash free 500K commands/month — [Upstash](https://upstash.com/pricing/redis)

### Inferences
- Beta option: single Node process running API + BullMQ Worker (`worker.ts` logic imported in `main.ts` behind an env flag) on one paid $7 always-on instance; queues must not rely on a sleeping free service because delayed/repeatable jobs (reminders, nightly daily-loop) would not fire while asleep. Alternative: external cron (Cloudflare Cron Triggers or GitHub Actions schedule) hitting an authenticated endpoint such as the existing `POST /admin/daily-loop/run`, to wake a free service on schedule (cold-start tolerated).
- BullMQ polls Redis continuously (blocking commands, stalled-job checks, delayed-job timers); 500K commands/month on Upstash free is about 11 commands/min, which BullMQ will exceed even idle (inference; widely reported but not sourced here). Use Redis on the same host/provider (Render Key Value paid $10, Railway/Fly Redis, or self-hosted Redis in a VM) or make Redis optional in beta (the repo says Redis is optional in dev).
- Oracle A1 VM (Mumbai) is the only way to get API + worker + Redis + Postgres free with real RAM, but it requires self-managed ops, capacity availability is unreliable, and Oracle has cut the allowance without notice. Not recommended as the primary production path.

### Gaps
- Railway free worker/Singapore availability not confirmed; Upstash BullMQ command consumption not measured; GCP e2-micro region list not re-verified.

## Q4. Which tier first breaks, and at what usage? Recommended stack and upgrade path

### Takeaway
Recommended beta stack: static sites on Cloudflare Pages (free), R2 for media (free to 10 GB), Neon Singapore for Postgres (free), a single always-on API+worker instance on Render Starter or Railway Hobby ($5-7/month, Singapore), Redis optional or Render/Upstash small, Resend/Brevo for email. First breakages: Neon free CU-hours/5 GB egress, Redis commands, then API RAM. Estimates below are my own inference from published unit prices, not provider quotes.

### Cited Findings
- Neon free: 100 CU-hours/month, 5 GB egress, 1 GB storage — [Neon pricing](https://neon.com/pricing)
- Render Starter $7, Standard $25; Basic-1gb Postgres $19; Key Value Standard $10; Hobby bandwidth 5 GB then $0.15/GB; Pro workspace $25 — [Render pricing](https://render.com/pricing.md), [jwatte](https://jwatte.com/blog/render-com-platform-review.md)
- Railway Hobby $5/month with $5 included; $20/vCPU-month, $10/GB-month — [Railway pricing](https://railway.com/pricing)
- Fly: shared-cpu-1x 1GB Singapore $8.50/month; Managed Postgres Developer $4/month; Singapore egress $0.04/GB — [Fly pricing](https://docs.fly.io/about/pricing)
- R2 free 10 GB then $0.015/GB, no egress fees — [R2 pricing](https://developers.cloudflare.com/r2/pricing/)
- Upstash PAYG $0.20/100K commands; $10/month fixed — [Upstash](https://upstash.com/pricing/redis)
- Supabase Pro $25/month — [Supabase](https://supabase.com/pricing)

### Inferences
Free beta stack (about 0-50 active users, internal testers, 1k MAU registered):
- Static admin/learner/marketing: Cloudflare Pages (free; verify limits). Media/PDF notes: R2. API+worker: single instance (Render Starter $7, about Rs 600/month, always on; or Railway Hobby $5). Truly free alternative accepts cold starts (Render free web) and an external cron to keep delayed jobs running. DB: Neon free Singapore (suspends after 5 min, adds ~0.5-2 s cold start on first query; estimate). Redis: omit in beta or use Upstash free only for rate-limits/cache, not BullMQ. Email: Resend/Brevo HTTP API.
Cost bands (USD/month, rough; INR at about 88):
- About 1k MAU: about $7-15 (Rs 600-1,300). API $7 + Neon free (fits 1 GB if content text only; media on R2 free) + Redis none. Likely first breakage on free DB: 1 GB storage or compute hours if DB is touched continuously (100 CU-h is about 400 h at 0.25 CU, so not always on) and 5 GB egress.
- About 10k MAU: about $45-70 (Rs 4,000-6,000). Render Standard $25 API (or Starter + separate worker $7+$7) + Neon Launch about $20-30 (0.25-1 CU mostly awake plus storage) + Redis $10 + R2 about $0-2 + email $0-20.
- About 50k MAU: about $150-300 (Rs 13,000-26,000). API 2 instances at $25-85, worker $25, Neon Scale/Launch with 1-2 CU always on $80-170 (or Render Postgres Pro-4gb $55 / Pro-8gb $100), Redis $10-30, R2 storage/ops under $10, email $20-90. Highly dependent on quiz/live-class traffic and Mumbai-vs-Singapore egress.
First to break, in order (inference): (1) Render free web cold starts/15-min sleep hurting UX immediately; (2) Neon free 5 GB egress and 100 CU-hours; (3) Upstash 500K commands under BullMQ; (4) 512 MB API RAM with Prisma plus BullMQ in one process; (5) Neon Singapore latency or lack of Mumbai (not a break, a latency tax); (6) Render Hobby 5 GB bandwidth if any static assets served from Render.
India-region note: Fly Mumbai egress $0.12/GB is 3x Singapore; Render, Neon, Fly all offer Singapore; Oracle and Cockroach list Mumbai; Neon lacks Mumbai. DPDP/data-residency (minors' data) may require India hosting: unverified, flag for legal review.

### Gaps
- No quotes for AWS/GCP/Azure managed (RDS/Cloud SQL) in Mumbai; Azure not researched.
- Real traffic profile (requests per MAU, DB queries per session, media volume) unknown, so MAU cost bands are order-of-magnitude only.
- Railway Singapore/worker availability; Cloudflare Pages limits; Netlify commercial terms; Aiven/Cockroach free plan current status need confirmation on live pages.
