# Database Architecture & ER Diagrams: Vidhyamithru

| Field | Value |
|---|---|
| Version | 1.0 · 2026-11-04 |
| Engine | PostgreSQL 16 (+ `pgvector`, `pg_trgm`, `citext`) via Prisma 6 |
| Source of truth | `apps/api/prisma/schema.prisma` (current ≈100 models). This doc is the **target** model |
| Related | `SYSTEM_ARCHITECTURE.md`, `../product/SRS.md` |

Legend used in tables: **E** = exists today · **X** = exists, extend · **N** = new.

---

## 1. Storage architecture

```mermaid
flowchart LR
  API[API / Workers] -->|Prisma, pooled via PgBouncer| PG[(PostgreSQL primary)]
  PG -->|streaming replication| RR[(Read replica<br/>reports, exports, analytics)]
  PG -->|WAL / PITR| BK[(Backups<br/>7–30 days PITR + daily dump)]
  API --> RD[(Redis<br/>cache · queues · leaderboards · rate limit)]
  API --> OBJ[(R2 / S3<br/>public: images, PDFs<br/>private: KYC, recordings, premium)]
  PG -.CDC later.-> WH[(Warehouse)]
```

| Store | What lives there |
|---|---|
| PostgreSQL | All transactional data; JSONB localised fields; FTS indexes; `pgvector` embeddings (`content_chunks`) |
| Redis | Ephemeral: cache, BullMQ jobs, live leaderboards (sorted sets), throttling counters, socket presence, slot holds |
| Object storage | Binary files only; DB stores `media_assets` metadata + key |
| Warehouse (later) | Analytics events, aggregated learning metrics |

---

## 2. Conventions

| Topic | Rule |
|---|---|
| Keys | `id UUID` (v4 today; v7 preferred for new high-write tables for index locality) |
| Naming | Prisma models PascalCase; tables `snake_case` plural via `@@map`; columns `snake_case` via `@map` |
| Timestamps | `created_at`, `updated_at` on every table; `deleted_at` (soft delete) on user-visible content |
| Localisation | Localised text = `JSONB` `{ "en": "...", "ml": "..." }`; never separate columns per language |
| Content workflow | `status ContentStatus` (DRAFT/REVIEW/APPROVED/PUBLISHED/ARCHIVED) + `published_at` |
| Tenancy | Tenant-owned rows carry `organization_id` (NOT NULL) and, where relevant, `branch_id`; every tenant query filters by it; composite indexes start with `organization_id` |
| Platform vs tenant content | Shared content tables have a **nullable** `organization_id`: NULL = Vidhyamithru platform content; set = private to that institution |
| Money | `amount_paise INT/BIGINT` (integer minor units) + `currency CHAR(3)`; never floats |
| Ledger | Financial balances are derived from immutable `ledger_entries`, never updated in place |
| Enums | Postgres enums for stable sets; `TEXT` + check/lookup table for admin-editable sets |
| Audit | Admin/payment/tenant mutations write `audit_logs` (actor, action, entity, before/after diff) |
| PII | Minimised; phone/email `citext` unique; KYC numbers encrypted at application level |

---

## 3. Domain map

```mermaid
flowchart TB
  IAM[1 Identity & Access] --- CAT[2 Catalogue & Curriculum]
  CAT --- CNT[3 Content]
  CAT --- ASM[4 Assessment]
  ASM --- ENG[5 Engagement & Gamification]
  IAM --- LIVE[6 Live Classes & Marketplace]
  LIVE --- COM[7 Commerce & Payouts]
  CAT --- FEED[8 Knowledge Feed & Community]
  IAM --- TEN[9 Institution CRM/ERP]
  TEN --- COM
  IAM --- NTF[10 Notifications]
  CNT --- AI[11 AI Assistant]
  IAM --- PLT[12 Platform: audit, flags, analytics]
```

---

## 4. ER diagrams by domain

> Mermaid `erDiagram` notation: `||--o{` = one-to-many, `||--||` = one-to-one, `}o--o{` = many-to-many (through a join table). Only key columns are shown.

### 4.1 Identity, access, guardianship & consent
```mermaid
erDiagram
  USER ||--o| USER_PREFERENCE : has
  USER ||--o{ USER_SESSION : has
  USER ||--o{ DEVICE_TOKEN : registers
  USER ||--o{ USER_ROLE : granted
  ROLE ||--o{ USER_ROLE : ""
  ROLE ||--o{ ROLE_PERMISSION : ""
  PERMISSION ||--o{ ROLE_PERMISSION : ""
  USER ||--o{ OTP_CHALLENGE : requests
  USER ||--o{ GUARDIAN_LINK : "is guardian"
  USER ||--o{ GUARDIAN_LINK : "is child"
  USER ||--o{ CONSENT_RECORD : gives
  USER ||--o{ USER_TRACK : follows
  USER ||--o| LEARNER_PROFILE : has

  USER {
    uuid id PK
    citext email UK
    citext phone UK
    string password_hash
    string display_name
    string nickname
    date date_of_birth
    bool is_minor
    bool is_managed_account
    string locale
    string status
    timestamptz deleted_at
  }
  LEARNER_PROFILE {
    uuid user_id PK,FK
    string level_code
    uuid primary_track_id FK
    string board_code
    string medium
    string district_code
    jsonb goals
  }
  GUARDIAN_LINK {
    uuid id PK
    uuid guardian_user_id FK
    uuid child_user_id FK
    string relation
    string status
    timestamptz verified_at
  }
  CONSENT_RECORD {
    uuid id PK
    uuid user_id FK
    uuid granted_by_user_id FK
    string purpose
    string version
    string method
    timestamptz granted_at
    timestamptz withdrawn_at
  }
  USER_SESSION {
    uuid id PK
    uuid user_id FK
    string client_type "app|portal|admin|web"
    string refresh_token_hash
    timestamptz expires_at
    timestamptz revoked_at
  }
```
| Model | Status | Notes |
|---|---|---|
| User, UserPreference, UserSession, OtpChallenge, DeviceToken, Role, Permission, UserRole, RolePermission | E/X | Add `date_of_birth`, `is_minor`, `nickname`, `is_managed_account`; `client_type` on sessions (portal-only enforcement) |
| LearnerProfile, GuardianLink, ConsentRecord, UserTrack | N | DPDP: consent ledger is append-only |

### 4.2 Catalogue & curriculum (KG → PG, exams, courses)
The current `ExamCategory → Exam → Subject → Topic` tree is **generalised**:

```mermaid
erDiagram
  EDUCATION_LEVEL ||--o{ TRACK : groups
  BOARD ||--o{ TRACK : defines
  TRACK ||--o{ SUBJECT : has
  SUBJECT ||--o{ CHAPTER : has
  CHAPTER ||--o{ CHAPTER : "sub-topics (parent_id)"
  TRACK ||--o{ USER_TRACK : ""
  UNIVERSITY ||--o{ BOARD : "is a board of type UNIVERSITY"

  EDUCATION_LEVEL {
    uuid id PK
    string code UK "KG|LP|UP|HS|HSS|VHSE|UG|PG|COMPETITIVE|SKILL"
    jsonb name
    string icon
    int sort_order
    bool is_active
  }
  BOARD {
    uuid id PK
    string code UK "KER_SCERT|CBSE|ICSE|KPSC|SSC|IBPS|CALICUT_UNIV..."
    string board_type "SCHOOL_BOARD|UNIVERSITY|EXAM_BODY|COURSE_PROVIDER"
    jsonb name
    string state_code
  }
  TRACK {
    uuid id PK
    uuid level_id FK
    uuid board_id FK
    string code UK "KER-SCERT-10-EN"
    string track_type "CLASS|SEMESTER|EXAM|COURSE"
    string class_code "LKG|UKG|1..12|PLUS_ONE|PLUS_TWO"
    string stream "SCIENCE|COMMERCE|HUMANITIES"
    string programme "BCOM|BSC_PHYSICS..."
    int semester
    string medium "ml|en"
    jsonb name
    bool is_premium
    string status
  }
  SUBJECT {
    uuid id PK
    uuid track_id FK
    string slug
    jsonb name
    string icon
    int sort_order
    string status
  }
  CHAPTER {
    uuid id PK
    uuid subject_id FK
    uuid parent_id FK
    int chapter_no
    int term_no
    jsonb name
    string status
  }
```
| Model | Status | Migration note |
|---|---|---|
| EducationLevel | N | Seeded: KG, LP, UP, HS, HSS, VHSE, UG, PG, COMPETITIVE, SKILL |
| Board | X | From `ExamCategory` (+ `board_type`, `code`) |
| Track | X | From `Exam` (rename via `@@map` kept as `exams` initially to avoid churn; add level/class/stream/medium/semester) |
| Subject | E | FK `exam_id` → logically `track_id` |
| Chapter | X | From `Topic` (+ `chapter_no`, `term_no`, `parent_id`) |
| University | N (optional) | Or a Board with `board_type=UNIVERSITY` (recommended: no extra table) |

**Example rows**

| Level | Board | Track code | Class/Programme |
|---|---|---|---|
| KG | KER_SCERT | KER-SCERT-UKG-ML | UKG, Malayalam |
| LP | KER_SCERT | KER-SCERT-3-EN | Class 3, English |
| HS | KER_SCERT | KER-SCERT-10-EN | Class 10 (SSLC) |
| HSS | KER_DHSE | KER-HSE-12-SCI-EN | Plus Two Science |
| UG | CALICUT_UNIV | CU-BCOM-S4 | B.Com Sem 4 |
| COMPETITIVE | KPSC | KPSC-LDC | LDC |
| SKILL | VIDHYAMITHRU | VM-GERMAN-A1 | German A1 |

### 4.3 Content: notes, materials, textbooks, PYQ papers, courses
```mermaid
erDiagram
  CHAPTER ||--o{ CONTENT_ITEM : contains
  SUBJECT ||--o{ CONTENT_ITEM : contains
  TRACK ||--o{ CONTENT_ITEM : contains
  CONTENT_ITEM ||--o{ CONTENT_VERSION : versions
  CONTENT_ITEM }o--o| MEDIA_ASSET : file
  CONTENT_ITEM ||--o{ CONTENT_CHUNK : "embedded for AI"
  ORGANIZATION ||--o{ CONTENT_ITEM : "private content (nullable)"
  TRACK ||--o{ QUESTION_PAPER : has
  QUESTION_PAPER ||--o{ QUESTION_PAPER_ITEM : lists
  QUESTION ||--o{ QUESTION_PAPER_ITEM : ""
  QUESTION_PAPER }o--o| MEDIA_ASSET : "original pdf"
  COURSE ||--o{ COURSE_MODULE : has
  COURSE_MODULE ||--o{ LESSON : has
  LESSON }o--o| CONTENT_ITEM : uses
  USER ||--o{ COURSE_ENROLLMENT : enrols
  COURSE ||--o{ COURSE_ENROLLMENT : ""
  COURSE_ENROLLMENT ||--o{ LESSON_PROGRESS : tracks
  USER ||--o{ CERTIFICATE : earns

  CONTENT_ITEM {
    uuid id PK
    uuid organization_id FK "null = platform"
    uuid track_id FK
    uuid subject_id FK
    uuid chapter_id FK
    string kind "NOTE|PDF|TEXTBOOK|MINDMAP|FORMULA_SHEET|WORKSHEET|VIDEO|SOLUTION"
    jsonb title
    jsonb body "rich blocks per locale (NOTE)"
    string external_url "textbook / video link"
    uuid media_asset_id FK
    string locale
    bool is_premium
    int current_version
    string status
    uuid author_id FK
    uuid reviewer_id FK
  }
  CONTENT_CHUNK {
    uuid id PK
    uuid content_item_id FK
    string source_type "CONTENT|QUESTION|CA|BLOG"
    text chunk_text
    vector embedding "pgvector(1024)"
    string locale
    uuid track_id
  }
  QUESTION_PAPER {
    uuid id PK
    uuid track_id FK
    uuid subject_id FK
    string kind "PUBLIC_EXAM|MODEL|TERM|PSC|UNIVERSITY"
    int year
    string session
    int duration_sec
    int total_marks
    string status
  }
  COURSE {
    uuid id PK
    uuid track_id FK
    uuid author_teacher_id FK
    jsonb title
    string level "A1|A2|B1..."
    int price_paise
    string status
  }
```
| Model | Status | Notes |
|---|---|---|
| ContentItem | X | Generalises `StudyMaterial` (+ `LearningMaterial` for org-private content, unified with a nullable `organization_id`) |
| ContentVersion | X | From `MaterialVersion` |
| MediaAsset | E | Add `visibility` (PUBLIC/PRIVATE), checksum, page_count |
| ContentChunk | N | pgvector HNSW index; filtered by track + status |
| QuestionPaper, QuestionPaperItem | N | PYQ and model papers |
| Course, CourseModule, Lesson, CourseEnrollment, LessonProgress, Certificate | N | Skill & language courses |

### 4.4 Assessment: questions, quizzes, attempts, contests
```mermaid
erDiagram
  CHAPTER ||--o{ QUESTION : tags
  QUESTION ||--o{ QUESTION_OPTION : has
  QUESTION }o--o{ TAG : "QUESTION_TAG"
  QUIZ ||--o{ QUIZ_QUESTION : includes
  QUESTION ||--o{ QUIZ_QUESTION : ""
  QUIZ ||--o{ ATTEMPT : "attempted as"
  USER ||--o{ ATTEMPT : makes
  ATTEMPT ||--o{ ATTEMPT_ANSWER : contains
  QUESTION ||--o{ ATTEMPT_ANSWER : ""
  QUIZ ||--o| CONTEST : "scheduled as"
  CONTEST ||--o{ CONTEST_ENTRY : ""
  USER ||--o{ REVISION_CARD : "spaced repetition"
  QUESTION ||--o{ REVISION_CARD : ""

  QUESTION {
    uuid id PK
    uuid organization_id FK "null = platform"
    uuid track_id FK
    uuid subject_id FK
    uuid chapter_id FK
    string type "MCQ|MULTI|TF|FILL|NUMERIC|MATCH|AR|SHORT|LONG"
    jsonb stem
    jsonb explanation
    jsonb model_answer
    jsonb marking_scheme
    decimal marks
    string difficulty
    string source_type "ORIGINAL|PYQ|TEXTBOOK|MODEL"
    int source_year
    string status
  }
  QUIZ {
    uuid id PK
    uuid organization_id FK
    uuid track_id FK
    string kind "DAILY|CHAPTER|TOPIC|SUBJECT|MOCK|PYQ_PAPER|CONTEST|BATTLE|CA|GK"
    jsonb title
    int duration_sec
    decimal negative_mark
    jsonb sections
    bool is_premium
    date daily_date
    string status
  }
  ATTEMPT {
    uuid id PK
    uuid user_id FK
    uuid quiz_id FK
    string status "IN_PROGRESS|SUBMITTED|EXPIRED|GRADED"
    timestamptz started_at
    timestamptz submitted_at
    decimal score
    decimal accuracy
    int rank
  }
  CONTEST {
    uuid id PK
    uuid quiz_id FK
    timestamptz starts_at
    timestamptz ends_at
    int max_participants
    jsonb prizes
  }
  REVISION_CARD {
    uuid id PK
    uuid user_id FK
    uuid question_id FK
    float ease
    int interval_days
    timestamptz due_at
  }
```
| Model | Status | Notes |
|---|---|---|
| Question, QuestionOption, Tag, QuestionTag | X | Add descriptive fields, `source_*`, `marks`; new types |
| Quiz, QuizQuestion, Attempt, AttemptAnswer | X | `MockTest` folds into `Quiz(kind=MOCK)` over time (keep `MockTest` until migrated) |
| Contest, ContestEntry, RevisionCard | N | |
| `attempt_answers` | — | **Partition by month** once > 50M rows |

### 4.5 Engagement: progress, planner, favourites, gamification, reminders
```mermaid
erDiagram
  USER ||--o{ USER_CHAPTER_PROGRESS : ""
  CHAPTER ||--o{ USER_CHAPTER_PROGRESS : ""
  USER ||--o{ STUDY_PLAN : owns
  STUDY_PLAN ||--o{ PLANNER_ITEM : contains
  USER ||--o{ FAVOURITE_FOLDER : owns
  FAVOURITE_FOLDER ||--o{ FAVOURITE : contains
  USER ||--o| USER_STREAK : ""
  USER ||--o{ XP_EVENT : earns
  USER ||--o{ USER_BADGE : earns
  BADGE ||--o{ USER_BADGE : ""
  USER ||--o{ LEADERBOARD_ENTRY : ranked
  USER ||--o{ REMINDER : sets
  USER ||--o{ STUDY_SESSION_LOG : logs

  FAVOURITE {
    uuid id PK
    uuid user_id FK
    uuid folder_id FK
    string entity_type "CONTENT|QUESTION|PAPER|BLOG|CA|TEACHER|COURSE|NEWS"
    uuid entity_id
    timestamptz created_at
  }
  STUDY_PLAN {
    uuid id PK
    uuid user_id FK
    uuid track_id FK
    date target_date
    int hours_per_day
    bool auto_generated
  }
  PLANNER_ITEM {
    uuid id PK
    uuid plan_id FK
    date due_date
    string entity_type
    uuid entity_id
    string status
  }
  LEADERBOARD_ENTRY {
    uuid id PK
    uuid track_id FK
    string scope_type "GLOBAL|DISTRICT|ORG|BATCH|CONTEST"
    string scope_id
    string period "DAY|WEEK|MONTH|ALL"
    string period_key
    uuid user_id FK
    decimal score
    int rank
  }
  REMINDER {
    uuid id PK
    uuid user_id FK
    string kind "STUDY|EXAM|CLASS|CUSTOM"
    string entity_type
    uuid entity_id
    timestamptz fire_at
    string rrule
    string channels
  }
```
| Model | Status | Notes |
|---|---|---|
| UserTopicProgress → UserChapterProgress | X | |
| PlannerItem | E | + StudyPlan (N) |
| Bookmark → Favourite + FavouriteFolder | X | Polymorphic `entity_type/entity_id` with an index `(user_id, entity_type, entity_id)` unique |
| UserStreak, UserXp, LeaderboardEntry | X | Leaderboard + `scope_type/scope_id`; XpEvent ledger (N) |
| Badge, UserBadge, Reminder, StudySessionLog | N | |

### 4.6 Live classes & teacher marketplace
```mermaid
erDiagram
  USER ||--o| TEACHER_PROFILE : "is teacher"
  TEACHER_PROFILE ||--o{ TEACHER_QUALIFICATION : lists
  TEACHER_PROFILE ||--o{ TEACHER_SUBJECT : teaches
  TEACHER_PROFILE ||--o| TEACHER_KYC : verifies
  TEACHER_PROFILE ||--o{ AVAILABILITY_RULE : sets
  TEACHER_PROFILE ||--o{ AVAILABILITY_EXCEPTION : sets
  TEACHER_PROFILE ||--o{ SERVICE_OFFERING : sells
  SERVICE_OFFERING ||--o{ BOOKING : booked
  USER ||--o{ BOOKING : "student books"
  BOOKING ||--o{ LIVE_SESSION : schedules
  LIVE_SESSION ||--o{ SESSION_PARTICIPANT : attended
  LIVE_SESSION ||--o| SESSION_RECORDING : records
  BOOKING ||--o| REVIEW : rated
  BATCH ||--o{ LIVE_SESSION : "institution class"
  COACHING_PROGRAM ||--o{ LIVE_SESSION : "coaching class"

  TEACHER_PROFILE {
    uuid id PK
    uuid user_id FK,UK
    string headline
    jsonb bio
    int experience_years
    string[] languages
    string verification_status "PENDING|VERIFIED|REJECTED|SUSPENDED"
    decimal rating_avg
    int rating_count
    string timezone
  }
  TEACHER_KYC {
    uuid teacher_id PK,FK
    bytea pan_encrypted
    string payout_account_ref "Razorpay linked account id"
    string status
  }
  AVAILABILITY_RULE {
    uuid id PK
    uuid teacher_id FK
    int weekday
    time start_time
    time end_time
    int slot_minutes
    int buffer_minutes
  }
  SERVICE_OFFERING {
    uuid id PK
    uuid teacher_id FK
    uuid track_id FK
    uuid subject_id FK
    string mode "ONE_TO_ONE|GROUP|WEBINAR"
    int duration_min
    int price_paise
    int sessions_in_package
    int max_students
  }
  BOOKING {
    uuid id PK
    uuid student_user_id FK
    uuid booked_by_user_id FK "parent may book"
    uuid offering_id FK
    string status "HOLD|CONFIRMED|COMPLETED|CANCELLED|NO_SHOW|REFUNDED"
    timestamptz hold_expires_at
    uuid payment_id FK
  }
  LIVE_SESSION {
    uuid id PK
    string context_type "BOOKING|BATCH|COACHING|WEBINAR|COURSE"
    uuid context_id
    uuid host_user_id FK
    timestamptz starts_at
    timestamptz ends_at
    string provider_room_id
    bool record
    string status
  }
```
**No double booking:** an exclusion constraint on teacher time ranges:
```sql
ALTER TABLE live_sessions ADD COLUMN during tstzrange
  GENERATED ALWAYS AS (tstzrange(starts_at, ends_at, '[)')) STORED;
ALTER TABLE live_sessions ADD CONSTRAINT no_teacher_overlap
  EXCLUDE USING gist (host_user_id WITH =, during WITH &&)
  WHERE (status IN ('SCHEDULED','LIVE'));
```
| Model | Status |
|---|---|
| TeacherProfile, TeacherQualification, TeacherSubject, TeacherKyc, AvailabilityRule, AvailabilityException, ServiceOffering, Booking, LiveSession, SessionParticipant, SessionRecording, Review, CoachingProgram, CoachingEnrollment | N |
| ContentReview | E (reviews of content; marketplace `Review` is separate) |

### 4.7 Commerce: plans, subscriptions, payments, entitlements, payouts
```mermaid
erDiagram
  SUBSCRIPTION_PLAN ||--o{ PLAN_ENTITLEMENT : grants
  USER ||--o{ SUBSCRIPTION : holds
  SUBSCRIPTION_PLAN ||--o{ SUBSCRIPTION : ""
  USER ||--o{ ORDER : places
  ORDER ||--o{ ORDER_ITEM : contains
  ORDER ||--o{ PAYMENT : "paid by"
  PAYMENT ||--o{ PAYMENT_TRANSACTION : events
  PAYMENT ||--o{ REFUND : ""
  USER ||--o{ ENTITLEMENT : has
  COUPON ||--o{ COUPON_REDEMPTION : ""
  ORDER ||--o| COUPON_REDEMPTION : applies
  ORDER ||--o| INVOICE : billed
  LEDGER_ACCOUNT ||--o{ LEDGER_ENTRY : ""
  PAYMENT ||--o{ LEDGER_ENTRY : posts
  TEACHER_PROFILE ||--o| LEDGER_ACCOUNT : "earnings account"
  PAYOUT_BATCH ||--o{ PAYOUT : contains
  LEDGER_ACCOUNT ||--o{ PAYOUT : "paid out"

  ORDER_ITEM {
    uuid id PK
    uuid order_id FK
    string item_type "SUBSCRIPTION|COURSE|COACHING|BOOKING|INSTITUTE_FEE|ORG_LICENSE"
    uuid item_id
    int amount_paise
    int gst_paise
  }
  PAYMENT {
    uuid id PK
    string provider "RAZORPAY|PLAY_BILLING|MANUAL"
    string provider_order_id UK
    string provider_payment_id UK
    int amount_paise
    string status
    string purpose
  }
  ENTITLEMENT {
    uuid id PK
    uuid user_id FK
    string scope_type "TRACK|COURSE|COACHING|FEATURE|ALL"
    uuid scope_id
    string source_type "SUBSCRIPTION|PURCHASE|ORG_LICENSE|PROMO"
    uuid source_id
    timestamptz starts_at
    timestamptz ends_at
  }
  LEDGER_ENTRY {
    uuid id PK
    uuid account_id FK
    uuid payment_id FK
    bigint amount_paise "+credit / -debit"
    string entry_type "SALE|COMMISSION|GST|REFUND|PAYOUT|ADJUSTMENT"
    timestamptz created_at
  }
```
| Model | Status |
|---|---|
| SubscriptionPlan, Subscription, Payment, PaymentTransaction, Coupon, CouponRedemption | E/X |
| Order, OrderItem, Invoice, Refund (generic), Entitlement (materialised), PlanEntitlement, LedgerAccount, LedgerEntry, Payout, PayoutBatch | N |
| FeeReceipt/FeeRefund (tenant) | E (keep; reference `payments`) |

### 4.8 Knowledge feed & community
```mermaid
erDiagram
  NEWS_SOURCE ||--o{ NEWS_ARTICLE : publishes
  NEWS_CATEGORY ||--o{ NEWS_ARTICLE : ""
  CA_POST }o--o{ TRACK : "relevant to (CA_POST_TRACK)"
  CA_POST ||--o{ QUESTION : "quiz questions"
  GK_CATEGORY ||--o{ GK_FACT : ""
  BLOG_CATEGORY ||--o{ BLOG : ""
  USER ||--o{ BLOG : authors
  BLOG ||--o{ COMMENT : ""
  COMMENT ||--o{ COMMENT : replies
  USER ||--o{ COMMENT : writes
  USER ||--o{ REACTION : gives
  USER ||--o{ CONTENT_REPORT : files
  USER ||--o{ FORUM_THREAD : asks
  FORUM_THREAD ||--o{ FORUM_ANSWER : ""

  NEWS_ARTICLE {
    uuid id PK
    uuid source_id FK
    string region "WORLD|INDIA|KERALA|DISTRICT"
    string district_code
    string category "GENERAL|EDUCATION|SPORTS|SCITECH|JOBS"
    jsonb headline
    jsonb summary
    string source_url UK
    string url_hash UK
    timestamptz published_at
    bool is_highlight
    string status
  }
  CA_POST {
    uuid id PK
    date ca_date
    string category
    jsonb title
    jsonb body
    string status
  }
  COMMENT {
    uuid id PK
    string target_type "BLOG|CA|NEWS|FORUM"
    uuid target_id
    uuid parent_id FK
    uuid user_id FK
    text body
    string status "VISIBLE|HIDDEN|DELETED"
    int like_count
  }
  REACTION {
    uuid id PK
    uuid user_id FK
    string target_type
    uuid target_id
    string kind "LIKE"
  }
```
Unique `(user_id, target_type, target_id, kind)` on `reactions`; counters denormalised (`like_count`, `comment_count`) and updated by triggers or workers.

| Model | Status |
|---|---|
| Blog, BlogCategory, BlogTag, Report | E/X (Report → ContentReport, generalised) |
| NewsSource, NewsCategory, NewsArticle, CaPost, CaPostTrack, GkCategory, GkFact, Comment, Reaction, ForumThread, ForumAnswer | N |

### 4.9 Institution (tenant) CRM / ERP
```mermaid
erDiagram
  ORGANIZATION ||--o{ BRANCH : has
  ORGANIZATION ||--o{ ACADEMIC_YEAR : has
  ORGANIZATION ||--o{ ORGANIZATION_MEMBERSHIP : has
  USER ||--o{ ORGANIZATION_MEMBERSHIP : ""
  ORGANIZATION ||--o{ ORG_SUBSCRIPTION : licenses
  ORGANIZATION ||--o{ LEAD : captures
  LEAD ||--o{ LEAD_ACTIVITY : logs
  LEAD }o--o| STUDENT_PROFILE : "converted to"
  ORGANIZATION ||--o{ COURSE_OFFERING : runs
  COURSE_OFFERING ||--o{ BATCH : has
  BATCH }o--o| TRACK : "linked platform track"
  BATCH ||--o{ BATCH_ENROLLMENT : ""
  STUDENT_PROFILE ||--o{ BATCH_ENROLLMENT : ""
  BATCH ||--o{ BATCH_TEACHER : ""
  STAFF_PROFILE ||--o{ BATCH_TEACHER : ""
  STUDENT_PROFILE ||--o{ PARENT_STUDENT_LINK : ""
  BATCH ||--o{ TIMETABLE_SLOT : ""
  BATCH ||--o{ ATTENDANCE_SESSION : ""
  ATTENDANCE_SESSION ||--o{ ATTENDANCE_RECORD : ""
  BATCH ||--o{ ASSIGNMENT : ""
  ASSIGNMENT ||--o{ ASSIGNMENT_SUBMISSION : ""
  BATCH ||--o{ SCHEDULED_ASSESSMENT : ""
  ORGANIZATION ||--o{ FEE_PLAN : ""
  FEE_PLAN ||--o{ FEE_ASSIGNMENT : ""
  STUDENT_PROFILE ||--o{ FEE_ASSIGNMENT : ""
  FEE_ASSIGNMENT ||--o{ FEE_INSTALLMENT : ""
  FEE_INSTALLMENT ||--o{ FEE_RECEIPT : ""
  ORGANIZATION ||--o{ ANNOUNCEMENT : ""
  ORGANIZATION ||--o{ MESSAGE_LOG : "SMS/WA/push"

  ORGANIZATION {
    uuid id PK
    string name
    string code UK
    string org_type "COACHING|TUITION|SCHOOL|COLLEGE"
    jsonb branding
    string status
  }
  LEAD {
    uuid id PK
    uuid organization_id FK
    uuid branch_id FK
    string student_name
    string parent_name
    citext phone
    uuid interested_track_id FK
    string source "WALK_IN|PHONE|WHATSAPP|WEB_FORM|QR|REFERRAL|CAMPAIGN|IMPORT"
    string status "NEW|CONTACTED|FOLLOW_UP|VISIT|DEMO|ADMITTED|LOST"
    uuid assigned_staff_id FK
    timestamptz next_follow_up_at
    string lost_reason
    uuid converted_student_profile_id FK
  }
  LEAD_ACTIVITY {
    uuid id PK
    uuid organization_id FK
    uuid lead_id FK
    string type "CALL|NOTE|SMS|WHATSAPP|VISIT|STATUS_CHANGE"
    text body
    uuid by_user_id FK
    timestamptz created_at
  }
  BATCH {
    uuid id PK
    uuid organization_id FK
    uuid branch_id FK
    uuid course_id FK
    uuid track_id FK
    string name
    string status
  }
```
| Model | Status |
|---|---|
| Organization, Branch, AcademicYear, OrganizationMembership(+Permission), Course, Batch, StaffProfile, StudentProfile, BatchTeacher, BatchEnrollment, ParentStudentLink, LearningMaterial(+Target), Assignment, AssignmentSubmission, ScheduledAssessment, AttendanceSession, AttendanceRecord, TimetableSlot, FeePlan, FeeAssignment, FeeInstallment, FeeDiscount, FeeReceipt, FeeRefund, Announcement | **E** (≈ 30 models already built) |
| Organization (+ `org_type`, `branding`), Batch (+ `track_id`) | X |
| Lead, LeadActivity, OrgSubscription, MessageLog, ReportCard | N |

### 4.10 Notifications
```mermaid
erDiagram
  NOTIFICATION_TEMPLATE ||--o{ NOTIFICATION : renders
  USER ||--o{ NOTIFICATION : receives
  NOTIFICATION ||--o{ DELIVERY_ATTEMPT : "per channel"
  USER ||--o{ NOTIFICATION_PREFERENCE : sets
  NOTIFICATION {
    uuid id PK
    uuid user_id FK
    uuid organization_id FK
    string kind
    jsonb title
    jsonb body
    jsonb data
    timestamptz read_at
  }
  DELIVERY_ATTEMPT {
    uuid id PK
    uuid notification_id FK
    string channel "PUSH|SMS|WHATSAPP|EMAIL"
    string status
    string provider_ref
    int attempt_no
  }
```

### 4.11 AI assistant
```mermaid
erDiagram
  USER ||--o{ AI_CONVERSATION : starts
  AI_CONVERSATION ||--o{ AI_MESSAGE : contains
  AI_MESSAGE ||--o{ AI_CITATION : cites
  CONTENT_CHUNK ||--o{ AI_CITATION : ""
  USER ||--o{ AI_USAGE_DAILY : metered
  AI_MESSAGE ||--o| AI_FEEDBACK : rated
  AI_CONVERSATION {
    uuid id PK
    uuid user_id FK
    string context_type "CHAPTER|QUESTION|GENERAL|COURSE"
    uuid context_id
    timestamptz created_at
  }
  AI_MESSAGE {
    uuid id PK
    uuid conversation_id FK
    string role "user|assistant"
    text content_redacted
    uuid image_asset_id FK
    string model
    int input_tokens
    int output_tokens
    string safety_flags
  }
  AI_USAGE_DAILY {
    uuid user_id PK,FK
    date day PK
    int requests
    int tokens
  }
```

### 4.12 Platform
`AuditLog` (E), `FeatureFlag` (E), `AnalyticsEvent` (E, **partition monthly**, move to the warehouse later), `Banner` (E), `MarketingCampaign` (E), `AffiliateProduct` (E), `SupportTicket` (+Comment) (E), `AppConfig` (N: home layout, category ordering), `DataRequest` (N: DPDP export/erase requests).

---

## 5. Consolidated high-level ER (core spine)

```mermaid
erDiagram
  USER ||--o{ USER_TRACK : follows
  EDUCATION_LEVEL ||--o{ TRACK : ""
  BOARD ||--o{ TRACK : ""
  TRACK ||--o{ SUBJECT : ""
  SUBJECT ||--o{ CHAPTER : ""
  CHAPTER ||--o{ CONTENT_ITEM : ""
  CHAPTER ||--o{ QUESTION : ""
  TRACK ||--o{ QUIZ : ""
  QUIZ ||--o{ ATTEMPT : ""
  USER ||--o{ ATTEMPT : ""
  USER ||--o{ FAVOURITE : ""
  USER ||--o{ ENTITLEMENT : ""
  USER ||--o| TEACHER_PROFILE : ""
  TEACHER_PROFILE ||--o{ SERVICE_OFFERING : ""
  SERVICE_OFFERING ||--o{ BOOKING : ""
  BOOKING ||--o{ LIVE_SESSION : ""
  USER ||--o{ ORDER : ""
  ORDER ||--o{ PAYMENT : ""
  ORGANIZATION ||--o{ BATCH : ""
  BATCH }o--o| TRACK : ""
  ORGANIZATION ||--o{ LEAD : ""
  USER ||--o{ GUARDIAN_LINK : ""
```

---

## 6. Indexing, partitioning & performance

| Table | Index / strategy |
|---|---|
| tracks | `(level_id, board_id, class_code, medium)`; unique `code` |
| content_items | `(chapter_id, kind, status)`, `(organization_id, status)` partial `WHERE organization_id IS NOT NULL`; GIN FTS on title/body text |
| questions | `(chapter_id, status, difficulty)`, `(track_id, source_type, source_year)` |
| attempts | `(user_id, created_at DESC)`, `(quiz_id, score DESC)` |
| attempt_answers | `(attempt_id)`; **range partition by month** at scale |
| leaderboard_entries | unique `(track_id, scope_type, scope_id, period, period_key, user_id)`; `(…, rank)` |
| favourites | unique `(user_id, entity_type, entity_id)` |
| live_sessions | GiST exclusion (see §4.6); `(host_user_id, starts_at)` |
| availability_rules | `(teacher_id, weekday)` |
| bookings | `(student_user_id, status)`, `(offering_id, status)` |
| news_articles | unique `url_hash`; `(region, category, published_at DESC)` |
| comments | `(target_type, target_id, created_at)` |
| leads | `(organization_id, status, next_follow_up_at)`, `(organization_id, phone)` |
| content_chunks | HNSW on `embedding` (vector_cosine_ops); btree `(track_id, source_type)` |
| analytics_events | monthly partitions; BRIN on `created_at` |
| notifications | `(user_id, read_at, created_at DESC)` |

Other practices: PgBouncer transaction pooling; `statement_timeout` for API (5 s) vs reports (60 s on the replica); keyset (cursor) pagination for feeds; heavy reads go to the replica.

---

## 7. Security & privacy in the data layer
- **Tenant isolation:** app-level scoping (existing `TenantGuard` + scope helpers). Phase 2: add PostgreSQL **Row-Level Security** on tenant tables as defence-in-depth (`SET app.org_id` per transaction).
- **Encryption:** TLS in transit; at-rest via the provider; app-level AES-GCM for KYC identifiers; KYC files in a private bucket.
- **Minors:** `is_minor` drives server-side policies (nickname-only leaderboards, no ad targeting, recorded sessions, AI policy). It's computed from DOB and kept current by a daily job.
- **Erasure:** `DataRequest` workflow: anonymise PII (name → "Deleted user", phone/email nulled), keep financial records for statutory retention.
- **Least privilege DB roles:** `app_rw` (API), `worker_rw`, `report_ro` (replica), `migrator` (CI only).

---

## 8. Migration plan from the current schema

| Step | Change | Risk |
|---|---|---|
| 1 | Add `EducationLevel`; add level/board/class/stream/medium/semester/track_type columns to `exams` (Track) and `exam_categories` (Board). Backfill existing PSC rows as `COMPETITIVE`. | Low (additive) |
| 2 | Add `chapter_no`, `term_no`, `parent_id` to `topics` (Chapter). | Low |
| 3 | Create `content_items` (+ versions); copy `study_materials` + `learning_materials` into it; keep the old tables read-only for one release, then drop. | Medium (dual-read period) |
| 4 | Extend `questions` (descriptive fields, source), add `question_papers`. | Low |
| 5 | Add `user_tracks`, `learner_profiles`, guardian/consent tables; backfill from `user_preferences`. | Low |
| 6 | Leaderboard scope columns; favourites (migrate `bookmarks`). | Low |
| 7 | Marketplace + live + commerce ledger tables (new). | Low (new) |
| 8 | Feed/community tables (new); migrate the blog `Report` into `content_reports`. | Low |
| 9 | Tenant: `leads`, `lead_activities`, `org_subscriptions`, `batches.track_id`. | Low |
| 10 | AI tables + `CREATE EXTENSION vector`. | Low |

Each step is a separate Prisma migration with a reversible plan, a backfill script, and tests. Prisma model names can stay (`Exam`) with `/// @deprecated`-style comments, or be renamed in code with `@@map` keeping table names. **Recommendation: rename models in Prisma (`Track`, `Board`, `Chapter`) and keep the physical table names via `@@map`.** That gives clean code with no table churn.

---

## 9. Estimated volumes (year 1, for capacity planning)

| Table | Rows (est.) | Growth driver |
|---|---|---|
| users | [500k] | Acquisition |
| tracks / subjects / chapters | ~600 / ~6k / ~60k | Curriculum coverage |
| content_items | ~80k | Content team + teachers |
| questions | ~250k | Content + PYQ |
| attempts | ~30M | DAU × quizzes |
| attempt_answers | ~400M | Partition required |
| leaderboard_entries | ~20M | Periods × scopes |
| live_sessions | ~200k | Marketplace + coaching |
| news_articles | ~150k | Ingestion |
| analytics_events | ~1B | Move to warehouse |

> Bracketed values are planning assumptions to be replaced with real targets.
