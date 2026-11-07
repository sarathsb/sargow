# System Architecture: Vidhyamithru

| Field | Value |
|---|---|
| Version | 1.0 · 2026-11-04 |
| Audience | Engineering, founders, technical investors |
| Related | `../product/SRS.md`, `DATABASE_ARCHITECTURE.md`, `../architecture.md` (current-state notes) |

Diagrams use **Mermaid**. They render on GitHub, in VS Code (Markdown Preview Mermaid extension) and on mermaid.live.

---

## 1. Architecture principles

1. **Modular monolith first.** One NestJS deployable with strict domain modules. Extract a service only when a measured need appears (e.g. live-contest scoring, AI gateway).
2. **PostgreSQL is the source of truth.** Use Postgres features before adding infra: JSONB for localisation, full-text search, `pgvector` for AI retrieval, partitioning for events.
3. **Async by default for fan-out.** Notifications, leaderboards, reports, news ingestion and AI indexing run on BullMQ workers.
4. **Fail closed.** Payments, auth, tenant isolation and external integrations refuse to run insecurely in production (existing `production-config.ts`).
5. **Mobile-first, low-bandwidth.** CDN everything static, paginate everything, cache aggressively, support offline.
6. **Bilingual by design.** Every content field is `{en, ml}`, and every string is an i18n key.
7. **Child-safe by design.** Age-aware policies are enforced on the server, not just in the UI.
8. **Buy, don't build, commodity capabilities.** Video SFU, payments, push, SMS/WhatsApp, LLM and email are bought.

---

## 2. System context (C4 level 1)

```mermaid
flowchart LR
  subgraph Users
    S[Student / Aspirant]
    P[Parent]
    T[Independent Teacher]
    ST[Institution Staff Teacher]
    IA[Institution Admin<br/>web only]
    PA[Platform Admin /<br/>Content Team]
    G[Guest / Search visitor]
  end

  VM((Vidhyamithru<br/>Platform))

  S --> VM
  P --> VM
  T --> VM
  ST --> VM
  IA --> VM
  PA --> VM
  G --> VM

  VM --> RZ[Razorpay<br/>Payments + Route payouts]
  VM --> GPB[Google Play Billing]
  VM --> FCM[Firebase Cloud Messaging]
  VM --> SFU[Video SFU<br/>LiveKit / 100ms / Agora]
  VM --> MSG[SMS + WhatsApp<br/>MSG91 / Gupshup / Meta]
  VM --> EM[Email<br/>SES / Resend]
  VM --> LLM[LLM + Embeddings API]
  VM --> NEWS[News API /<br/>licensed feeds]
  VM --> CDN[Cloudflare<br/>CDN · WAF · R2]
  VM --> OBS[Sentry · PostHog ·<br/>Grafana]
```

---

## 3. Container view (C4 level 2)

```mermaid
flowchart TB
  subgraph Clients
    APP[Flutter Mobile App<br/>Android / iOS<br/>Student · Parent · Teacher]
    PORTAL[Institution CRM Portal<br/>React SPA - web only]
    ADMIN[Platform Admin Console<br/>React SPA]
    WEB[Public Website<br/>Next.js SSR - SEO]
  end

  CF[Cloudflare<br/>DNS · WAF · CDN · Rate limit]

  subgraph Edge
    GW[API Ingress / Load Balancer]
  end

  subgraph Core["Backend (NestJS modular monolith)"]
    API[API Pods<br/>REST /api/v1 + OpenAPI]
    WS[Realtime Gateway<br/>WebSocket - contests, chat, presence]
    WK[Worker Pods<br/>BullMQ consumers + schedulers]
  end

  subgraph Data
    PG[(PostgreSQL 16<br/>+ pgvector + PITR)]
    RR[(Read replica<br/>reports / analytics)]
    RD[(Redis<br/>cache · queues · rate limits ·<br/>leaderboards · sessions)]
    OBJ[(Object storage R2/S3<br/>PDFs · images · recordings · KYC private)]
    WH[(Analytics warehouse<br/>later: ClickHouse/BigQuery)]
  end

  APP --> CF
  PORTAL --> CF
  ADMIN --> CF
  WEB --> CF
  CF --> GW
  GW --> API
  GW --> WS
  WEB -->|server-side fetch| API

  API --> PG
  API --> RD
  API --> OBJ
  WS --> RD
  WK --> PG
  WK --> RD
  WK --> OBJ
  PG --> RR
  RR --> WH
  CF -->|static & media| OBJ

  API -.-> EXT[External providers<br/>Razorpay · FCM · SFU · SMS/WA · Email · LLM · News]
  WK -.-> EXT
```

### 3.1 Container responsibilities
| Container | Tech | Responsibility |
|---|---|---|
| Mobile app | Flutter, Riverpod, go_router, Dio, Drift (offline cache), LiveKit/100ms SDK, firebase_messaging, razorpay_flutter | All learner/parent/teacher experiences |
| Institution portal | React 19, Vite, TanStack Query, react-router; shared `packages/ui` | CRM/ERP for institutions (**only** place institution admins log in) |
| Admin console | React (same stack) | Content studio, moderation, verification, pricing, analytics |
| Public website | Next.js (SSR/ISR) | SEO pages: blogs, CA, GK, PYQ previews, teacher profiles, course pages |
| API | NestJS 11, Prisma, class-validator, Passport JWT | Business logic, authz, REST |
| Realtime gateway | NestJS WebSocket (Socket.IO with Redis adapter) | Live contests, chat, presence, in-app notification push |
| Workers | BullMQ | Notifications fan-out, reminders, leaderboard compute, report exports, news ingestion, AI embedding, recordings post-processing, payouts |
| PostgreSQL | Managed (Neon/Supabase/RDS/Cloud SQL), India region | System of record; pgvector for embeddings |
| Redis | Managed (Upstash/ElastiCache) | Queues, cache, throttling, sorted-set leaderboards, socket adapter |
| Object storage | Cloudflare R2 (+ CDN) | Media and documents; private bucket for KYC and recordings |

---

## 4. Backend module map (component view)

```mermaid
flowchart LR
  subgraph Platform
    AUTH[auth]:::done
    USERS[users / profiles]:::done
    RBAC[admin roles & permissions]:::done
    AUDIT[audit]:::done
    FLAGS[feature-flags]:::done
    STOR[storage / media]:::done
    QUEUE[queue]:::done
    NOTIF[notifications]:::done
    CONSENT[consent & guardianship]:::new
  end

  subgraph Learning
    CAT[catalog: levels · boards · tracks]:::new
    TAX[taxonomy: subjects · chapters]:::done
    CONT[content: notes · materials · textbooks]:::ext
    PYQ[question papers / PYQ]:::new
    QB[questions]:::done
    QZ[quizzes · mock-tests · attempts]:::done
    CRS[courses: skill & language]:::new
    PROG[progress · planner · reports]:::ext
    FAV[favourites]:::ext
    GAM[gamification · leaderboards]:::ext
    CONTEST[live contests]:::new
  end

  subgraph Live["Live & Marketplace"]
    LIVE[live-classes: sessions · recordings · attendance]:::new
    TCH[teacher marketplace: profiles · KYC · availability]:::new
    BOOK[bookings · packages · reviews]:::new
    PAY[payments · subscriptions · entitlements]:::done
    PAYOUT[payouts / earnings ledger]:::new
  end

  subgraph Feed["Knowledge & Community"]
    NEWS[news ingestion & desk]:::new
    CA[current affairs]:::new
    GK[general knowledge]:::new
    BLOG[blogs + comments + likes]:::ext
    FORUM[doubt forum]:::new
    SEARCH[search]:::done
  end

  subgraph Tenant["Institution (tenant)"]
    ORG[organizations · branches]:::done
    PEOPLE[students · staff · parents]:::done
    ACAD[courses · batches]:::done
    CRM[leads · follow-ups · admissions]:::new
    OPS[attendance · timetable · LMS · exams]:::done
    FEES[fees · receipts]:::done
    RPT[reports]:::done
  end

  subgraph AI
    AIGW[ai-gateway: chat · RAG · quotas · safety]:::new
    EMB[embeddings indexer]:::new
  end

  classDef done fill:#d8f3dc,stroke:#2d6a4f,color:#1b4332
  classDef ext fill:#fff3bf,stroke:#b08900,color:#5c4400
  classDef new fill:#ffd8d8,stroke:#c92a2a,color:#7a1010
```

Legend: **green** = exists in the repo today · **yellow** = exists, needs extending · **red** = new module.

### 4.1 Module rules
- A module owns its Prisma models and exposes a service. Other modules call the **service**, never its tables directly. (This is enforced by review and an ESLint import boundary rule.)
- Cross-module side effects use **domain events** (in-process event emitter → BullMQ for async), e.g. `attempt.submitted` → gamification, progress, leaderboard.
- Tenant modules must use `TenantGuard` + scope helpers; out-of-scope access returns 404.

---

## 5. Key runtime flows

### 5.1 Quiz attempt & scoring
```mermaid
sequenceDiagram
  autonumber
  participant App
  participant API
  participant DB as PostgreSQL
  participant Q as BullMQ
  participant W as Worker
  participant R as Redis
  App->>API: POST /quizzes/:id/attempts
  API->>DB: check entitlement, create Attempt (startedAt=server now)
  API-->>App: attempt + questions (no answers)
  loop each answer
    App->>API: PUT /attempts/:id/answers/:qid
    API->>DB: upsert AttemptAnswer
  end
  App->>API: POST /attempts/:id/submit
  API->>DB: score server-side (scoring.ts), mark SUBMITTED
  API->>Q: emit attempt.submitted
  API-->>App: result + solutions
  Q->>W: attempt.submitted
  W->>DB: update progress, XP, streak, revision queue
  W->>R: ZINCRBY leaderboard:{track}:{period}
```

### 5.2 Teacher booking with payment
```mermaid
sequenceDiagram
  autonumber
  participant App
  participant API
  participant DB
  participant RZ as Razorpay
  participant W as Worker
  participant SFU as Video SFU
  App->>API: POST /bookings {teacherId, slotStart, package}
  API->>DB: tx: SELECT slot FOR UPDATE, create Booking(HOLD, expires 10m)
  API->>RZ: create order (amount, notes: bookingId)
  API-->>App: orderId
  App->>RZ: pay (UPI/card)
  RZ-->>API: webhook payment.captured (HMAC)
  API->>DB: verify amount, Payment=CAPTURED, Booking=CONFIRMED, ledger entries
  API->>W: schedule reminders (24h, 1h, 10m)
  Note over W: hold-expiry job cancels unpaid HOLDs
  App->>API: POST /sessions/:id/join
  API->>SFU: create room + token (record=true if minor)
  API-->>App: join token
  SFU-->>API: webhooks (participant joined/left, recording ready)
  API->>DB: attendance, recording asset, mark COMPLETED
  W->>DB: credit teacher earnings (net of commission) → payout batch
```

### 5.3 AI assistant (RAG)
```mermaid
sequenceDiagram
  autonumber
  participant App
  participant AI as ai-gateway (API)
  participant DB as Postgres + pgvector
  participant LLM as LLM API
  App->>AI: POST /ai/chat {message, context: chapterId, image?}
  AI->>AI: auth, quota check, age policy, moderation
  AI->>LLM: (if image) extract question text
  AI->>LLM: embed query
  AI->>DB: vector search ContentChunk (filter: track, published, entitled)
  AI->>LLM: system policy + retrieved chunks + history (stream)
  LLM-->>AI: streamed tokens
  AI-->>App: SSE stream + source citations
  AI->>DB: store AiMessage, token usage (PII-redacted)
```

### 5.4 Institution enquiry → admission
```mermaid
sequenceDiagram
  autonumber
  participant Portal as CRM Portal (web)
  participant API
  participant DB
  participant W as Worker
  participant Parent as Parent App
  Portal->>API: POST /organizations/:org/leads
  API->>DB: Lead(NEW), assign counsellor
  API->>W: follow-up reminder job
  Portal->>API: PATCH lead status ... DEMO_CLASS
  Portal->>API: POST /leads/:id/admit {batchId, feePlanId}
  API->>DB: tx: User(student, parent), StudentProfile, ParentLink, BatchEnrollment, FeeAssignment+Installments, Lead=ADMITTED
  API->>W: send invites (SMS/WhatsApp)
  W-->>Parent: install link + login OTP
  Parent->>API: GET fees due → pay via Razorpay
```

### 5.5 News ingestion
```mermaid
flowchart LR
  CRON[Scheduler every 15 min] --> ING[news.ingest job]
  ING --> SRC[News API / RSS feeds]
  ING --> DEDUPE[normalise · dedupe by URL hash · categorise]
  DEDUPE --> SUM[optional AI summary ≤60 words<br/>status=REVIEW for editor]
  SUM --> DB[(NewsArticle)]
  DB --> DESK[Admin news desk: pin · edit · publish]
  DESK --> FEED[App feed + public site]
```

---

## 6. Deployment architecture

### 6.1 Stage 1: MVP (cost-optimised, up to ~50k MAU)
```mermaid
flowchart TB
  CF[Cloudflare: DNS · WAF · CDN · R2]
  subgraph Host["Container host - India region (Render / Railway / Fly.io / DigitalOcean App Platform)"]
    API1[api x2]
    WK1[worker x1]
    WEB1[next.js site]
  end
  PG[(Managed Postgres<br/>Neon / Supabase / RDS)]
  RD[(Managed Redis<br/>Upstash)]
  STATIC[Portal + Admin SPAs<br/>Cloudflare Pages]
  CF --> API1
  CF --> WEB1
  CF --> STATIC
  API1 --> PG
  API1 --> RD
  WK1 --> PG
  WK1 --> RD
```

### 6.2 Stage 2: Scale (≥ 100k MAU)
```mermaid
flowchart TB
  CF[Cloudflare] --> LB[Load balancer]
  subgraph K8s["Kubernetes (EKS/GKE) or ECS - ap-south-1"]
    API[api HPA 3..20]
    WS[realtime HPA 2..10]
    WKN[workers by queue:<br/>notifications · leaderboards · reports · ai · media]
    WEB[next.js]
  end
  LB --> API
  LB --> WS
  LB --> WEB
  API --> PGB[PgBouncer] --> PGP[(Postgres primary)]
  PGP --> PGR[(Read replicas)]
  API --> RC[(Redis cluster)]
  WS --> RC
  WKN --> RC
  WKN --> PGB
  PGR --> ETL[CDC / ETL] --> WH[(Analytics warehouse)]
```

### 6.3 Environments
| Env | Purpose | Data |
|---|---|---|
| local | Developer machines via `infra/docker-compose.yml` | Seed data |
| dev/preview | Per-PR preview (optional) | Seed |
| staging | Pre-release, provider **test** keys | Anonymised snapshot |
| production | Live | Real; PITR backups, India region |

### 6.4 CI/CD
```mermaid
flowchart LR
  PR[Pull request] --> CI[GitHub Actions:<br/>lint · typecheck · unit · IDOR suites ·<br/>flutter analyze/test · build]
  CI --> PREV[Preview deploy]
  MERGE[Merge to main] --> STG[Deploy staging + prisma migrate deploy + smoke E2E]
  STG --> APPROVE{Manual approval}
  APPROVE --> PROD[Deploy production<br/>blue/green or rolling]
  TAG[Tag vX.Y.Z] --> MOB[Flutter build AAB · sign · Play internal track]
```

---

## 7. Cross-cutting concerns

### 7.1 Security architecture
```mermaid
flowchart LR
  C[Client] -->|TLS 1.2+| WAF[Cloudflare WAF<br/>bot mgmt · rate limit]
  WAF --> API
  subgraph API["API request pipeline"]
    TH[Redis throttler] --> JWT[JwtAuthGuard<br/>session check]
    JWT --> CLIENT[ClientType policy<br/>mobile vs portal vs admin]
    CLIENT --> PERM[PermissionsGuard<br/>platform RBAC]
    PERM --> TEN[TenantGuard<br/>org + branch scope]
    TEN --> AGE[Age policy<br/>minor protections]
    AGE --> VAL[ValidationPipe<br/>whitelist DTOs]
    VAL --> SVC[Service layer<br/>scoped Prisma queries]
  end
  SVC --> AUD[Audit log]
```
- **Client-type policy** enforces "institution admin = web only": the portal gets tokens with `aud=portal`; tenant-admin permissions require `aud=portal`; mobile tokens (`aud=app`) can only hold learner/parent/teacher/staff-teacher capabilities.
- Web: refresh token in an httpOnly cookie; access token in memory; CSP; CSRF token on cookie endpoints.
- Mobile: tokens in `flutter_secure_storage`; certificate pinning (phase 2); root/jailbreak signals logged; Play Integrity API for contests.
- Secrets in the provider's secret manager; key rotation runbook.

### 7.2 Caching strategy
| Data | Cache | TTL / invalidation |
|---|---|---|
| Catalogue (levels, tracks, subjects, chapters) | Redis + CDN (public GET) | 1 h; purge on publish |
| Published notes/material metadata | Redis | 10 min; purge on publish |
| Home feed per track | Redis | 5 min |
| Leaderboards | Redis sorted sets | Live; snapshot to Postgres hourly |
| Entitlements per user | Redis | 5 min; bust on payment/subscription change |
| News/CA lists | CDN + Redis | 5 min |

### 7.3 Search
- Phase 1: PostgreSQL full-text (`tsvector`, `simple` config for Malayalam + `english`) + trigram for typo tolerance. This exists in the `search` module.
- Phase 3 (if needed): Meilisearch/OpenSearch, fed by CDC.

### 7.4 Media pipeline
- Uploads go straight from the client to R2 with **pre-signed PUT** URLs; the API records a `MediaAsset`.
- Worker post-processing: image resize (WebP/AVIF), PDF thumbnail + page count + watermark copy, video → HLS (via the provider or a transcoding service).
- Private assets (KYC, recordings, premium PDFs) are served only through **short-lived signed GET URLs**.

### 7.5 Observability
- Logs: `nestjs-pino` JSON with `requestId`, `userId`, `orgId` → log platform (Grafana Loki / Better Stack).
- Metrics: Prometheus/OpenTelemetry (latency, error rate, queue depth, job failures, DB pool).
- Tracing: OpenTelemetry → Grafana Tempo / Honeycomb.
- Errors: Sentry (API, portal, admin, Flutter).
- Product analytics: PostHog (self-hostable; **minors: product analytics only, no marketing profiling**).

### 7.6 Backup & DR
- Postgres PITR (7–30 days) + daily logical dump to a separate account/bucket.
- R2 object versioning on critical buckets.
- Quarterly restore drill; runbooks in `infra/runbooks/`.

---

## 8. Technology decisions (ADR summary)

| # | Decision | Status | Rationale |
|---|---|---|---|
| ADR-01 | Modular monolith (NestJS) | Accepted | Small team, existing code, simpler ops |
| ADR-02 | PostgreSQL + Prisma | Accepted | Relational domain, existing schema, JSONB + FTS + pgvector |
| ADR-03 | Flutter single app for all mobile roles | Accepted | One codebase, role-based navigation |
| ADR-04 | Institution admin = web portal only | Accepted | Founder requirement; complex data entry suits web; smaller mobile attack surface |
| ADR-05 | Buy a video SFU (LiveKit Cloud / 100ms / Agora) | Proposed | WebRTC at scale is hard; compare India latency + recording cost |
| ADR-06 | Razorpay + Route for marketplace payouts | Proposed | India-native, UPI, split settlements, KYC |
| ADR-07 | pgvector for RAG (no separate vector DB) | Proposed | Fewer moving parts; enough for < 10M chunks |
| ADR-08 | LLM via a provider API behind an internal `ai-gateway` module | Proposed | Swap models freely; quotas, safety, caching, cost tracking in one place |
| ADR-09 | Next.js public site separate from the SPAs | Proposed | SEO needs SSR; SPAs stay simple |
| ADR-10 | Redis-backed throttler + Socket.IO adapter | Proposed | Needed for more than one API instance |

---

## 9. Repository layout (target)
```
apps/
  api/          NestJS (modules per §4)
  mobile/       Flutter app
  portal/       Institution CRM (React)       ← new (split from current admin)
  admin/        Platform admin console (React)
  web/          Public site (Next.js)          ← new
packages/
  ui/           Shared React components + design tokens
  api-client/   Generated TypeScript client from OpenAPI
  shared/       Shared constants/enums
infra/
  docker-compose.yml · Dockerfile.* · terraform/ (later) · runbooks/
docs/
  product/ (BRD, SRS) · architecture/ (this doc, DB) · domain docs
```
