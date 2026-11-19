# Admin console redesign plan

Status: **approved with changes** (2026-11-19). P0, P1 and P2 done.

Goal: replace the current admin panel (`apps/admin`) with an enterprise-grade console (Stripe / Linear / Vercel quality).
Every screen must read and write real data through the NestJS API. CLAUDE.md rules apply throughout:
- learners first, CRM last
- permission-based RBAC
- server-side scoring, payments and entitlements
- no mock fallbacks
- integrations fail closed in production

---

## 0. Decisions

| # | Topic | Decision | Source |
|---|---|---|---|
| D1 | Payment gateway | Razorpay. The learner chooses at checkout: **one-time pack** (Orders API, fixed duration) or **auto-pay** (Razorpay Subscriptions, UPI Autopay / card mandate). Both are verified by webhook, server-side. | Owner |
| D2 | Plans | Fully dynamic from the panel: name (en/ml/hi), price, interval (month/quarter/year), duration days, features/entitlements, sort order, active flag. Saving an auto-pay plan creates or syncs the matching Razorpay `plan_id`. Prices are never hardcoded. | Owner |
| D3 | GST invoices | Not needed now. Ship plain payment receipts (PDF) numbered `SGW-RCPT-YYYY-NNNNNN`, where `NNNNNN` comes from a Postgres sequence (`receipt_number_seq`), never from counting rows. Keep a nullable `taxDetails` field so GST can be added later without a migration rewrite. | Owner |
| D4 | Courses / crash courses | A new learner product, sold on its own or included in chosen plans. Has modules → lessons, cohort dates, and an enrolment list. Lessons point at existing content (study material, quiz, mock test, live session, video), so there is no parallel taxonomy. Courses attach to an `Exam` (track). Named `CatalogCourse`, because `Course` already means an institute course. | Owner ("ok") + my call |
| D5 | Languages | Hindi goes live. Localized JSON becomes `{ en, ml, hi }`. Editors get one tab per language with a completeness badge. Learners fall back to `en` when their language is missing. The mobile app also needs `hi` strings in `app_strings.dart` (mobile task, tracked in §5 P2). | Owner + my call (one record per item, not separate per-language records) |
| D6 | Staff roles | Seeded roles: `SUPER_ADMIN`, `ADMIN`, `CONTENT_MANAGER` (editor), `QUESTION_EDITOR`, `CONTENT_REVIEWER` (new), `SUPPORT` (new), `FINANCE` (new), `MARKETING` (new). Roles are only bundles of permissions; the UI always checks permissions, never role names. | Owner |
| D7 | 2FA | **Not built yet.** TOTP 2FA for `SUPER_ADMIN` and `FINANCE` is **item 1 of the backlog** (§7). Until then, three safeguards ship in P6: (a) login rate limit + lockout after repeated failures, (b) password re-entry before refunds, role/permission changes and exports, (c) an email alert when someone logs in from a new device. | Owner |
| D8 | Email | **Brevo** (free tier: 300 emails/day, no expiry, transactional + campaigns) over SMTP with `nodemailer`, so the provider can be swapped by changing env. Dev uses Mailpit (already in docker-compose). Production fails closed if `SMTP_*` is missing. Push stays FCM. | My call (owner: "choose free") |
| D9 | Ads | Ad networks are needed. **Google AdMob** on mobile (banner, native, interstitial, rewarded), configured from the panel: unit IDs, placements, frequency caps, on/off per placement, free users only. **DPDP:** under-18 users get child-directed, non-personalised requests (`tagForChildDirectedTreatment`, `max_ad_content_rating=G`). Premium users never see ads. | Owner + my call |
| D10 | Phase order | P0 → P7 as in §5. | Owner |
| D11 | Git | Work on `feature/admin-console`, cut from `feature/phase1-rich-resources`, because master is 16 commits behind and the admin materials pages depend on them. One small commit per logical step, author `Sarath SB`, **no Claude co-author lines**. One PR per phase into `master`, after phase 1 merges. The first P0 commit is the owner's pending `shadcn` devDependency change. Push only when the owner says so. | Owner + my call |
| D12 | Front-end stack | Tailwind CSS v4 + shadcn/ui (Radix), TanStack Table v8, TanStack Query v5 (already installed), React Hook Form + Zod, Recharts, `cmdk` (command palette), `sonner` (toasts), TipTap (rich text), `pdfjs-dist` (PDF preview), SheetJS `xlsx` (import/export), Playwright (e2e). | My call |
| D13 | CRM pages | Get the new shell, theme and DataTable only. No feature rebuild; they stay grouped last. | My call (CLAUDE.md priority) |
| D14 | Legacy CSS | Legacy `index.css` is renamed `legacy.css` and scoped under a `.legacy` wrapper that every not-yet-rebuilt page renders inside. Tailwind v4 preflight and tokens apply to the new shell and new pages only. Both stay side by side until P7 deletes `legacy.css`. | Owner |

Config the owner must supply:
- Razorpay live keys and webhook secret, with Subscriptions enabled on the account
- Brevo SMTP login
- AdMob app ID and ad unit IDs
- the Hindi strings for the mobile app (review of the machine draft)

---

## 1. Audit of what exists today

### 1.1 Admin app (`apps/admin`, React 19 + Vite, about 11.5k lines)

| Area | Route(s) | State |
|---|---|---|
| Shell | `App.tsx` | Hand-built sidebar with groups and an org switcher. No breadcrumbs, global search, command palette, dark mode, error boundary or toasts. The bell and the org list come from `mockData`. |
| Login | `/login` | Works (JWT + refresh). |
| Dashboard | `/` | `pages/DashboardPage.tsx` + `dashboard/charts.tsx`. Partly real (`/admin/dashboard`). Demo numbers in presentation mode. No date range or comparison. |
| Analytics, leaderboard | `/analytics`, `/leaderboard` | Legacy `FeaturePages.tsx`. Thin. |
| Classes & exams (taxonomy) | `/content/classes` | Real (`/admin/taxonomy/*`). |
| Notes & materials | `/content/materials` | Real (`/admin/study-materials`, `/admin/media`). Imports mock data. |
| Question bank | `/content/questions[/new\|/import\|/:id\|/:id/edit\|/:id/review]` | Real. The best-built area. No duplicate detection, no server-side table state. |
| News/CA/GK, comments | `/content/feed`, `/content/comments` | Real. |
| Blogs | `/content/blogs` | Legacy. Basic list and form. SEO fields exist in the DB but not in the UI. No versions or scheduling UI. |
| Live classes, teachers | `/live/classes`, `/live/teachers` | Real. |
| Users | `/users` | Legacy. Search + status only. No detail page, no bulk actions, no export. |
| Roles | `/roles` | Legacy, read-only. |
| Plans & coupons | `/monetization` | Legacy. Coupons work. No plan CRUD (plans are seeded only). |
| Campaigns | `/marketing` | Legacy. Basic. |
| System | `/system` | Legacy. Feature flags and audit log list, unfiltered. |
| All institutes | `/institutes` | Real, super admin. |
| Institute CRM (10 pages) | `/institute-dashboard`, `/leads`, `/institute`, `/people`, `/lms`, `/exams-attendance`, `/timetable`, `/fees`, `/notifications`, `/parents` | Real, tenant-scoped. Timetable and parents are legacy pages. |

Cross-cutting problems:
- `lib/mockData.ts` (491 lines) is imported by 8 files.
- `FeaturePages.tsx` (1373 lines) mixes 10 pages.
- `index.css` is 1110 lines with only 43 tokens and no dark theme.
- There is no shared table, form or dialog component.
- `react-query` and `shadcn` are installed but unused. shadcn is an uncommitted change in the working tree, not mine; I leave it for the owner to keep or drop.
- There are no e2e tests.

### 1.2 API (`apps/api`, NestJS, 93 Prisma models)

Auth:
- `/auth/*`: register, login, refresh, OTP, logout, logout-all.
- `UserSession` stores device, IP and last use.
- Global `JwtAuthGuard` and `@RequirePermissions`. `SUPER_ADMIN` bypasses permission checks.
- Tenant guard for `organizations/:orgId/*`.

Platform admin endpoints that already exist:
- `admin/dashboard`
- `admin/users` (list, get, status, roles)
- `admin/roles` (read)
- `admin/institutes/*`
- `admin/questions/*` (CRUD, import, workflow)
- `admin/taxonomy/*`
- `admin/study-materials/*`
- `admin/media` (upload only)
- `admin/blogs/*` (+ comments)
- `admin/teachers|live-sessions|live-bookings|teacher-reviews`
- `feed` admin
- growth: `coupons`, `campaigns`, `affiliates`, `banners`, `support/tickets`, `feature-flags`, `audit-logs`, `analytics/summary`, `subscriptions/analytics`, `reviews`
- payments: `verify`, `webhooks/razorpay`, `reconcile`

Missing for this brief:
- admin CRUD for **quizzes** and **mock tests** (learner endpoints only)
- **plan** CRUD
- **transactions** list, **refunds**, **receipts**, Razorpay **Subscriptions** (auto-pay)
- user detail aggregates: payments, progress, attempts, devices, sessions
- admin notes on users
- ban and password reset
- bulk actions and CSV export
- KPI time series (DAU/MAU/MRR/churn) with period comparison
- media library list and delete
- blog versions, and a scheduler that publishes on `scheduledAt`
- question duplicate detection
- quiz sections and rule-based picking
- leaderboard moderation
- audience segments, templates and delivery stats for campaigns
- email sending: nothing sends mail today
- ad placements config and affiliate click reports
- saved table views
- system settings and maintenance mode
- session management UI/API for staff
- report export jobs for the platform (exports exist for institutes only)
- `hi` in localized JSON

---

## 2. Information architecture

Sidebar groups. They collapse to icons, and each group can be folded. CRM stays last.

| Group | Page | Route |
|---|---|---|
| **Overview** | Dashboard | `/` |
| | Reports | `/reports` (tabs: learning progress, content performance, cohort retention, revenue, exports) |
| **Learners** | Users & learners | `/users`, `/users/:id` (tabs: profile, subscription, payments, progress, quiz history, devices & sessions, notes, audit) |
| | Leaderboards | `/leaderboards` |
| | Support inbox | `/support`, `/support/:id` |
| | Reviews & feedback | `/support/reviews` |
| **Content** | Taxonomy | `/content/taxonomy` (board → track → subject → chapter tree) |
| | Study materials | `/content/materials`, `/content/materials/:id` |
| | Question bank | `/content/questions` (+ `/new`, `/import`, `/:id`, `/:id/edit`, `/review-queue`) |
| | Blogs & articles | `/content/blogs`, `/content/blogs/:id` |
| | News, CA & GK | `/content/feed` |
| | Comments | `/content/comments` |
| | Media library | `/content/media` |
| **Assessments** | Quizzes | `/assessments/quizzes`, `/assessments/quizzes/:id` (builder, results, analytics) |
| | Mock exams | `/assessments/mock-tests`, `/assessments/mock-tests/:id` |
| **Courses & live** | Courses | `/courses`, `/courses/:id` (builder, cohorts, enrolments, pricing) |
| | Live classes | `/live/classes` |
| | Teachers | `/live/teachers` |
| **Revenue** | Plans | `/revenue/plans` |
| | Coupons | `/revenue/coupons` |
| | Transactions | `/revenue/transactions`, `/revenue/transactions/:id` (refund, receipt) |
| | Subscriptions | `/revenue/subscriptions` (auto-pay status, failed charges, churn) |
| **Engagement** | Campaigns | `/engage/campaigns`, `/engage/campaigns/:id` |
| | Segments | `/engage/segments` |
| | Templates | `/engage/templates` |
| | Banners | `/engage/banners` |
| | Ads | `/engage/ads` (AdMob placements) |
| | Affiliates | `/engage/affiliates` |
| **Partners** | Institutes | `/institutes`, `/institutes/:id` (seats, admins) |
| | Parents | `/parents` (links, permissions) |
| **Settings** | Staff & roles | `/settings/staff`, `/settings/roles` |
| | Sessions | `/settings/sessions` |
| | Audit log | `/settings/audit` |
| | Feature flags | `/settings/flags` |
| | System | `/settings/system` (general, maintenance mode, email, payments, ads keys status) |
| **Institute CRM** (add-on, last, only when an org is selected) | Existing 10 pages | Unchanged routes |

Top bar:
- breadcrumbs
- global search (users, content, questions, transactions)
- `Ctrl/Cmd+K` command palette (navigate, create, recent items, toggle theme)
- notifications bell (real `users/me/notifications`)
- org switcher (super admin)
- profile menu
- light/dark toggle

The sidebar hides items the user lacks permission for, using `GET /users/me` permissions.

---

## 3. Design system

### 3.1 Tokens

Brand v2 from `docs/design/brand.md`:

| Token | Light | Dark |
|---|---|---|
| `--bg` | `#F5F7FA` | `#0A1220` |
| `--surface` | `#FFFFFF` | `#0F1A2C` |
| `--surface-2` | `#EEF2F7` | `#15233A` |
| `--border` | `#DCE3EC` | `#22324D` |
| `--text` | `#071B35` | `#E6EDF7` |
| `--text-muted` | `#5A6B82` | `#93A3BA` |
| `--primary` | `#1255A5` (white text) | `#3B82D6` (white text) |
| `--highlight` | `#16BDE0` (navy text) | `#16BDE0` (navy text) |
| `--accent` | `#6A2FB3` | `#9A6BE0` |
| `--success` / `--warning` / `--danger` / `--info` | `#16A34A` / `#D97706` / `#DC2626` / `#1255A5` | lighter variants checked to WCAG AA |

Other tokens:
- Radius: 12 for inputs, 16 for cards, 8 for chips.
- Spacing: 4-pt scale.
- Shadows: two levels; dark mode uses borders instead of shadows.
- Charts use a fixed series palette (primary, highlight, accent, then neutrals) that passes AA contrast in both themes.

Theme: `data-theme` on `<html>`, defaulting to the system setting and remembered in `localStorage`.

### 3.2 Typography

- Montserrat for UI and headings; Noto Sans Malayalam / Noto Sans Devanagari for ml/hi content.
- Tabular numerals for tables and KPIs.
- Scale: 12 / 13 (table) / 14 (body) / 16 / 20 / 24 / 30.

### 3.3 Components to build (`src/components/ui` + `src/components/app`)

- **Primitives (shadcn):** Button, IconButton, Input, Textarea, Select, Combobox, MultiSelect, Checkbox, Switch, RadioGroup, DatePicker, DateRangePicker (with presets and "compare to previous period"), Dialog, Sheet (side panel), Popover, DropdownMenu, Tooltip, Tabs, Badge, Avatar, Skeleton, Toast, Alert, Card, Separator, Breadcrumbs, Pagination.
- **App components:**
  - **AppShell:** sidebar, topbar, breadcrumbs.
  - **CommandPalette.**
  - **PageHeader:** title, description, actions.
  - **KpiCard:** value, delta versus the previous period, sparkline.
  - **TrendChart.**
  - **EmptyState:** icon, text, call to action.
  - **ErrorState** and **ErrorBoundary.**
  - **StatusBadge:** content lifecycle and payment states.
  - **LocalizedField:** en/ml/hi tabs with a completeness dot.
  - **RichTextEditor:** TipTap, with image upload to the media library.
  - **FileDrop**, **PdfPreview** and **MediaPicker.**
  - **ConfirmDialog:** typed confirmation for destructive actions.
  - **PermissionGate.**
  - **FormShell:** RHF + Zod, sticky save bar, autosave draft to `localStorage` for long forms, unsaved-changes guard via `useBlocker`.
- **DataTable** (one component for every list):
  - Server-side pagination, sort, filters and search.
  - Column visibility, sticky header, row selection, bulk-action bar and CSV export.
  - Export is server-side for the full result, client-side for the current page.
  - **Saved views** are stored per user through the API.
  - Table state lives in the URL query string, so links are shareable.

### 3.4 API contract for lists (applies to every admin list endpoint)

This follows the convention the API already uses (`PaginationQueryDto` + `pageMeta`). Filters are flat, named query params, because the API's query parser and `forbidNonWhitelisted` reject `filter[x]` keys.

Request:
```
GET ...?page=1&limit=25&sort=createdAt:desc&search=...&status=ACTIVE&plan=PRO
```
Response:
```
→ { items, meta: { total, page, limit, totalPages } }
```
`sort` is checked against a per-endpoint whitelist. Existing endpoints are adapted to this contract when their page is rebuilt.

---

## 4. Module checklist

Legend:
- **E** = exists and is kept (restyled only)
- **R** = rebuild (API exists, UI or API needs real work)
- **N** = new

Endpoints are under `/api/v1`. New tables are listed with each module.

### 4.1 Overview dashboard

| Feature | Status | Endpoints |
|---|---|---|
| KPI cards: DAU, MAU, new sign-ups, paid subscribers, MRR, revenue, quiz attempts, mock completions, churn, each with delta versus the previous period | N | `GET admin/metrics/kpis?from&to&compare=previous` |
| Trend charts with date range and comparison overlay | N | `GET admin/metrics/series?metric=&from&to&interval=day\|week\|month` |
| Top content (materials, quizzes, blogs by views or attempts) | N | `GET admin/metrics/top-content?from&to&type` |
| Recent activity feed | R | `GET admin/activity?limit` (built from `AuditLog`, sign-ups, payments) |

**Today** is always computed live from source tables. **Past days** are read from `DailyMetric`. A range that includes today merges both. DAU/MAU come from `UserSession.lastUsedAt` and `AnalyticsEvent`. MRR is active subscriptions normalised to monthly. Churn is subscriptions that ended without renewal in the period divided by subscriptions active at its start. New table `DailyMetric(date, metric, value)`, filled each night by a BullMQ job (reports queue), so the dashboard reads cheap rows.

### 4.2 Users & learners

| Feature | Status | Endpoints |
|---|---|---|
| Server-side table: search; filters for exam category, plan, status, joined date, language, age group | R | `GET admin/users` (extend filters to the §3.4 contract) |
| User detail: profile, subscription, payments, progress, quiz history, devices, notes | N | `GET admin/users/:id/{subscription,payments,progress,attempts,devices,notes,audit}` |
| Suspend / ban / reactivate | R | `PATCH admin/users/:id/status` (add `BANNED` + reason) |
| Force logout (revoke sessions) | N | `POST admin/users/:id/sessions/revoke` |
| Password reset (sends an email link) | N | `POST admin/users/:id/password-reset` (needs D8 email) |
| Admin notes | N | `POST/DELETE admin/users/:id/notes`. New table `UserNote` |
| Bulk actions (suspend, tag, add to segment, export) | N | `POST admin/users/bulk` |
| CSV export | N | `GET admin/users/export?<same filters>` (streamed) |
| Under-18 handling: nickname shown, PII masked unless the staff member has `user.pii` | N | Permission `user.pii` |

### 4.3 Content management

| Feature | Status | Endpoints |
|---|---|---|
| Taxonomy tree (board → track → subject → chapter), drag reorder | R | `admin/taxonomy/*` + `PATCH .../reorder` |
| Study materials: rich text + PDF upload with preview | R | `admin/study-materials/*` (add `GET :id`, `DELETE`, versions list/restore) |
| Blogs/articles with SEO (title, description, slug, canonical, OG image) | R | `admin/blogs/*` (add `canonicalUrl`, `ogImageId`) |
| Workflow draft → review → approved → published → archived, for materials, blogs and feed | R | `POST :id/{submit,approve,reject,publish,unpublish,archive}` on each |
| Scheduling (publish at a set time) | N | `scheduledAt` + worker job `content.publish-scheduled` |
| Versions (history, restore) | Done (P2) | Built from audit-log after-snapshots (no new table); `GET admin/content/:kind/:id/versions`, `POST …/versions/:auditId/restore` |
| Multilingual en/ml/hi | R | Localized JSON gains `hi`; DTO validators accept `hi` |
| Media library (list, search, filter by type, delete when unused, usage count) | N | `GET admin/media`, `DELETE admin/media/:id` |

### 4.4 Question bank

| Feature | Status | Endpoints |
|---|---|---|
| MCQ editor (options, correct answer, explanation, difficulty, tags, language, source) | E/R | `admin/questions/*` (add `source`, `hi`) |
| Bulk import from Excel/CSV with a validation report (row, field, error) and dry run | R | `POST admin/questions/import?dryRun=true` |
| Duplicate detection: exact match on a normalised-text hash, plus near match by word overlap within the exam | Done (P2) | `GET admin/questions/:id/duplicates`; also in the import report. `Question.textHash`; no `pg_trgm` needed |
| Review queue | R | `GET admin/questions?filter[status]=REVIEW` + the existing approve/publish |

### 4.5 Quizzes & mock exams

| Feature | Status | Endpoints |
|---|---|---|
| Quiz / mock CRUD | N | `admin/quizzes/*`, `admin/mock-tests/*` |
| Builder: pick questions by hand | N | `PUT admin/quizzes/:id/questions` |
| Builder: rule-based picking (topic and difficulty mix) with a preview | N | `POST admin/quizzes/:id/generate` (rules JSON → question IDs) |
| Sections with timers per section | N | New `AssessmentSection(quizId\|mockTestId, title, order, durationSec)`; `QuizQuestion`/`MockTestQuestion` gain `sectionId` |
| Timers, negative marking, max attempts | E (DB) | Fields exist |
| Scheduling (open and close times) | N | `opensAt`, `closesAt` |
| Publish as free or premium | E (DB) | `isPremium` + workflow endpoints |
| Results and per-question analytics (correct %, average time, option spread, discrimination) | N | `GET admin/quizzes/:id/results`, `GET admin/quizzes/:id/analytics` |
| Leaderboard management (view, hide user, reset period, nickname moderation) | N | `GET admin/leaderboards`, `POST admin/leaderboards/entries/:id/hide`, `POST admin/leaderboards/reset` |

Scoring stays in `quizzes/scoring.ts`.

### 4.6 Courses & crash courses

| Feature | Status | Endpoints |
|---|---|---|
| Course CRUD (title en/ml/hi, exam track, cover, description, level) | N | `admin/catalog-courses/*`. New `CatalogCourse` |
| Modules → lessons builder (drag order; a lesson links to a material, quiz, mock test, live session or video) | N | New `CatalogCourseModule`, `CatalogCourseLesson`; `PUT admin/catalog-courses/:id/outline` |
| Pricing (own price and/or included in plans) | N | `price`, `includedInPlanIds` |
| Cohorts (start/end dates, capacity) | N | New `CourseCohort` |
| Enrolment list + export | N | New `CourseEnrollment`; `GET admin/catalog-courses/:id/enrollments` |
| Learner purchase | N | Through the D1 payment flow (`Payment.purpose = COURSE`) |

### 4.7 Subscriptions & payments

| Feature | Status | Endpoints |
|---|---|---|
| Plans CRUD (D2), Razorpay plan sync for auto-pay | N | `admin/plans/*`; `POST admin/plans/:id/sync-razorpay` |
| Checkout choice: one-time or auto-pay | R | `POST subscription/create { planId, mode: ONE_TIME\|AUTOPAY }`; auto-pay uses the Razorpay Subscriptions API |
| Webhooks for auto-pay: `subscription.activated/charged/pending/halted/cancelled`, `payment.failed`, `refund.processed` | R | Extend `payments/webhooks/razorpay` (idempotent on event ID) |
| Coupons / promo codes | E/R | `coupons/*` (restyle + table contract) |
| Transactions list and detail | N | `GET admin/payments`, `GET admin/payments/:id` |
| Refunds (full/partial, reason, through the Razorpay refund API) | N | `POST admin/payments/:id/refund` (permission `payment.refund`, audited) |
| Failed payments and dunning view | N | `GET admin/payments?filter[status]=FAILED`, `GET admin/subscriptions?filter[status]=HALTED` |
| Subscriptions list (cancel, extend) | N | `admin/subscriptions/*` |
| Receipts (PDF, D3) | N | `GET admin/payments/:id/receipt.pdf` (+ learner `GET payments/:id/receipt.pdf`) |
| Revenue reports | R | `admin/metrics/series?metric=revenue\|mrr\|refunds` |

### 4.8 Notifications

| Feature | Status | Endpoints |
|---|---|---|
| Campaigns over push, in-app and email | R | `campaigns/*`: add channels, schedule, template, segment |
| Audience segments (rule builder: exam, plan, language, last active, age group) with a live count | N | `admin/segments/*`, `POST admin/segments/preview`. New `AudienceSegment` |
| Templates (en/ml/hi, variables) | N | `admin/notification-templates/*`. New `NotificationTemplate` |
| Scheduling | N | `scheduledAt` + campaigns queue |
| Delivery stats (sent, delivered, failed, opened, clicked) | N | `GET campaigns/:id/stats`. New `CampaignDelivery` rows |
| Email transport (D8) | N | `MailService` (nodemailer, Brevo SMTP; Mailpit in dev) |

### 4.9 Monetisation

| Feature | Status | Endpoints |
|---|---|---|
| Ad placements (AdMob unit IDs, format, screen, frequency cap, enabled, free only) | N | `admin/ad-placements/*`; learner `GET ads/config` (returns only what that user may see, child-directed when under 18, nothing for premium). New `AdPlacement` |
| Banners | E/R | `banners/*` |
| Affiliate links and partners | R | `affiliates/*` (+ `PATCH`, partner field) |
| Affiliate click tracking report | N | `GET admin/affiliates/:id/clicks?from&to` (clicks are already recorded) |

### 4.10 Institutes & partners (future-ready)

| Feature | Status | Endpoints |
|---|---|---|
| Organisation list and detail | E/R | `admin/institutes/*`, `organizations/*` |
| Seats (limit, used) | N | `Organization.seatLimit`; `PATCH admin/institutes/:id/seats` |
| Institute admins (invite, remove) | R | `organizations/:id/members` |

### 4.11 Parent portal admin (future-ready)

| Feature | Status | Endpoints |
|---|---|---|
| Link parent ↔ learner (platform level, outside institutes), with consent status | N | `admin/parent-links/*` (reuse `ParentStudentLink` with nullable org) |
| Parent permissions (see progress, see payments, receive alerts) | N | `ParentStudentLink.permissions` JSON |

### 4.12 Reports & analytics

| Feature | Status | Endpoints |
|---|---|---|
| Learning progress (by exam, subject, chapter) | N | `GET admin/reports/learning` |
| Content performance | N | `GET admin/reports/content` |
| Cohort retention (sign-up week × week N active) | N | `GET admin/reports/retention` |
| Exports as CSV / Excel / PDF (async job, download link, emailed when ready) | N | `POST admin/reports/exports`, `GET admin/reports/exports/:id` (reports queue, storage) |

### 4.13 Support

| Feature | Status | Endpoints |
|---|---|---|
| Ticket inbox (status, priority, assignee, SLA age) | R | `support/tickets/*` (table contract, assign) |
| Ticket thread and internal notes | R | `support/tickets/:id/comments` (+ `internal` flag) |
| App reviews and feedback moderation | E/R | `reviews/*` |

### 4.14 Admin & security

| Feature | Status | Endpoints |
|---|---|---|
| Staff accounts (invite, deactivate, assign roles) | R | `admin/users?filter[staff]=true`, `PUT admin/users/:id/roles`, `POST admin/staff/invite` |
| Roles & granular permissions (create/edit role, permission matrix) | N | `admin/roles` CRUD + `GET admin/permissions` |
| 2FA (TOTP for SUPER_ADMIN, FINANCE) | Backlog #1 (D7) | n/a |
| Login rate limit + lockout (per email and per IP; 5 failures → 15 min lock, doubling; admin can unlock) | N | `auth/login` throttling; `User.failedLoginCount`, `lockedUntil`; `POST admin/users/:id/unlock` |
| Password re-entry before sensitive actions (refunds, role/permission changes, exports) | N | `POST auth/reauth { password }` → short-lived (5 min) `reauth` token; `@RequireReauth()` guard on those endpoints; the UI shows a password dialog |
| New-device login alert (email to the user when a login comes from an unseen device) | N | Device fingerprint on `UserSession`; mail through `MailService` |
| Session management (my sessions, all staff sessions, revoke) | N | `GET admin/sessions`, `DELETE admin/sessions/:id` |
| Audit log viewer with filters (actor, action, entity, date) | R | `audit-logs` (table contract + filters) |
| System settings | N | `admin/settings` GET/PATCH. New `SystemSetting(key, value)` |
| Feature flags (rollout %, audience) | R | `feature-flags/*` (+ PATCH) |
| Maintenance mode (message en/ml/hi; learner API returns 503 `MAINTENANCE`; staff bypass; mobile screen) | N | Setting `maintenance` + global `MaintenanceGuard` |

Every new admin write is audited and permission-guarded. New permissions:
- `payment.read`, `payment.refund`, `plan.manage`, `course.manage`, `quiz.manage`
- `segment.manage`, `template.manage`, `ads.manage`
- `settings.manage`, `session.manage`, `role.manage`
- `user.pii`, `user.export`, `report.platform`

---

## 5. Phases and acceptance criteria

These criteria apply to every phase and are the definition of done:
- No mock data on the phase's pages.
- `npm run verify` passes, plus `oxlint` and `tsc`.
- New API endpoints have unit specs. Tenant endpoints also have IDOR specs.
- Playwright happy-path spec per module runs against a seeded DB.
- Once at the end of each phase, I take Playwright screenshots of the phase's main pages in light and dark mode at 1440 px, then fix spacing and contrast problems.
- `docs/<domain>.md` is updated.
- The phase ends with a short summary: what changed, new endpoints and migrations, config needed.
- One PR per phase into `master`.

| Phase | Scope | Acceptance criteria |
|---|---|---|
| **P0: Foundation** | Tailwind + shadcn setup, tokens, light/dark, legacy CSS scoped (D14), AppShell (collapsible sidebar, breadcrumbs, top bar), command palette (navigation + actions), real notifications bell, toasts, ErrorBoundary, Skeleton/Empty/Error states, DataTable + list contract, FormShell (autosave, unsaved guard), PermissionGate, Playwright setup. Delete `mockData` from the shell. | Shell works with keyboard (Cmd+K, focus order). Theme persists. Legacy pages look unchanged. DataTable runs on a real endpoint (audit log) with sort, filter, paging, column toggle and CSV. |
| **P1: Dashboard + Users** | §4.1, §4.2. `DailyMetric` job. **Global search** in the top bar and palette (users, content, questions, transactions). **Saved views** (`AdminSavedView` table + `admin/saved-views` API, wired into DataTable). | KPIs match SQL spot checks on the seed, with today live. Date range and comparison work. Users table filters and exports 10k seeded rows in under 2 s per page. Detail tabs all load real data. Suspend, ban, revoke and reset are audited. Search finds a seeded user, question and material. A saved view reloads its filters. |
| **P2: Content + Question bank + Hindi (API + admin)** | §4.3, §4.4, `hi` in localized JSON (API validators, admin editors). Mobile Hindi is the separate task M1. | Full lifecycle on materials, blogs and feed, with scheduled publish firing. Version restore works. Import dry run reports row errors and duplicates. Media library lists and deletes. The API serves `hi` with `en` fallback. |
| **M1: Mobile Hindi (separate mobile task)** | `hi` in `app_strings.dart`, language picker, Devanagari font, reads `hi` content. Can run in parallel with P2 once the API accepts `hi`. | A learner set to hi sees the app and content in Hindi, with en fallback. `flutter analyze` and `flutter test` are clean. |
| **P3: Quizzes, mocks, courses** | §4.5, §4.6. | Build a sectioned mock by rules, publish it, attempt it from the API, and see results and per-question analytics. Leaderboard hide/reset works. A course with modules, lessons and a cohort can be enrolled in. |
| **P4: Revenue** | §4.7. | Plan created in the panel appears in the app and syncs to Razorpay (test mode). One-time and auto-pay checkouts complete in Razorpay test mode. Webhooks are idempotent. A refund round-trips. A receipt PDF downloads. Revenue charts match the payments table. |
| **P5: Engagement + monetisation** | §4.8, §4.9. | A segment preview count matches a SQL check. A scheduled campaign sends push + in-app + email (Mailpit) with delivery stats. Ad config returns no ads for premium users and child-directed config for under-18 users. Affiliate click report works. |
| **P6: Security + settings** | §4.14, including lockout, password re-entry and new-device alerts. | Role CRUD + permission matrix change what a test staff user can see and do (Playwright, two roles). Sessions can be revoked. Audit filters work. Maintenance mode blocks the learner API with 503 and staff still get in. The 6th bad password locks the account. Refund, role change and export fail without a fresh re-auth token. A login from a new device sends an email (Mailpit). |
| **P7: Reports, support, partners, CRM restyle** | §4.10–4.13, CRM pages moved into the new shell + DataTable. `FeaturePages.tsx` and `mockData.ts` deleted, except explicit presentation mode. | Exports in CSV, XLSX and PDF are generated async and downloadable. Retention grid is correct on the seed. Ticket assign and thread work. Seats are enforced on invite. Every CRM page renders in both themes with no regressions in existing IDOR specs. |

Order inside each phase: API + migration + specs first, then UI, then Playwright and screenshots.

---

## 6. Risks and notes

- **Razorpay Subscriptions** must be enabled on the merchant account. UPI Autopay has its own limits (₹15k without extra auth, which is fine for these prices).
- **AdMob** needs app review, and the child-directed setting must be applied per request. Wrong setup risks the account. It is behind a feature flag until verified.
- **Brevo free tier** is 300 emails/day. Big campaigns need a paid tier or a queue spread across days; the campaign sender respects a daily cap setting.
- **Hindi:** content translation is an editorial job. The UI shows missing-language counts so editors can track it.
- `pg_trgm` is a stock Postgres extension, not new infra. Render Postgres supports it.
- The scale of this programme is large (8 phases + M1). Each phase is shippable alone.

---

## 7. Backlog (after the phases, in order)

1. **2FA (TOTP)** for `SUPER_ADMIN` and `FINANCE`, mandatory for those roles, with recovery codes.
