# Admin console

This document describes how the admin console is built. The phases and the scope of each one are in [admin-redesign-plan.md](admin-redesign-plan.md).

## Stack

- React 19 and Vite
- Tailwind CSS v4 with shadcn-style components built on Radix
- TanStack Query for server data, TanStack Table v8 for tables
- React Hook Form and Zod for forms
- cmdk for the command palette, sonner for toasts, lucide icons
- Playwright for end-to-end tests

## Where things live

| Path | What |
|---|---|
| `src/styles/globals.css` | Brand v2 tokens for light and dark (`:root` and `[data-theme="dark"]`), mapped into Tailwind through `@theme inline` |
| `src/app/` | `AppShell` (sidebar, breadcrumbs, top bar), `CommandPalette`, `NotificationsBell`, `nav.ts` (navigation groups and the permission each page needs) |
| `src/components/ui/` | Basic UI components (button, input, menus, overlays, table, command) |
| `src/components/common/` | `DataTable` and `useListParams`, `FormShell` (autosaved drafts, unsaved-changes warning), `ConfirmDialog`, `PermissionGate`, page states (`PageHeader`, `EmptyState`, `ErrorState`, `ErrorBoundary`), `QueryList`, `StatCard`, `Field` |
| `src/lib/session.ts` | `useMe()` and `hasPermission()`. Permissions come from `GET /users/me` → `access` |

## Rules

### Theme

- `data-theme` on `<html>` sets light or dark. A script in `index.html` sets it before the first paint.
- The choice is saved in `localStorage` under `sargow_theme`. If nothing is saved, the console follows the system setting.
- Components use only the tokens, never hex colours.

### Lists

- Every list uses `DataTable`, with `useListParams` keeping the table state in the URL.
- The API side follows this contract:
  - request: `page`, `limit`, `search`, `sort=field:dir`, plus filters as named query params
  - response: `{ items, meta: { total, page, limit, totalPages } }`
- Each API controller checks `sort` against its own whitelist using `parseSort` in `common/dto/list-query.ts`.

### Permissions

- Pages and actions are hidden when the user lacks the permission. For a page, use `PermissionGate` with `page` to show the "no access" state.
- The API guard is what actually enforces access; hiding in the UI is only a convenience.

### Errors

- A 403 from the API shows the "no access" state.
- Any other error shows `ErrorState` with a retry button and the request ID.
- Never fall back to mock data when a call fails.

## End-to-end tests

Before running, the API must be up with a seeded database. The default API address is `http://localhost:3100/api/v1`; set `E2E_API_URL` to change it.

```bash
npm run e2e -w @sargow/admin
```

To take screenshots of each phase's main pages in light and dark at 1440 px (saved to `e2e/screenshots/<phase>/`, which git ignores):

```bash
cd apps/admin && PHASE=p0 npx playwright test --project=screenshots
```

## Dashboard metrics (P1)

- Days are India days (Asia/Kolkata), so a day starts at 18:30 UTC.
- Days up to two days ago are computed once and stored in `daily_metrics` the first time someone asks for them. Yesterday and today are always computed live, so late events still count. There is no cron job; the first dashboard load fills any missing days.
- Revenue counts successful platform payments only (subscriptions and live classes). Institute fee payments are left out.
- The 9 KPIs come from `admin/metrics/kpis`. "Previous" means the period of equal length just before the chosen range.

## Users (P1)

- A user's status is one of `active`, `suspended`, `banned` or `inactive`. A ban sets `bannedAt` as well as suspending the account.
- Suspending or banning someone signs them out of every session. You can't suspend or ban yourself, and nobody can suspend or ban a `SUPER_ADMIN` here.
- Every action, note and export goes into the audit log.
- The Users & learners page always asks for `kind=learner`: accounts with a platform staff or admin role are listed under Staff & roles only.
- CSV export (`GET admin/users/export`) needs both `user.read` and `user.export`. It streams the file and uses the same filters as the list.
- Password reset is "Forgot password" on the sign-in page; it needs SMTP configured to deliver mail. Roles, sessions and settings: see [security.md](security.md).

## Content and question bank (P2)

- **One review process.** Study materials, blogs and news/CA/GK all go through `admin/content/{materials,blogs,feed}`, using the rules in `content-admin/content-workflow.ts`:
  - **Send for review** needs `content.update`; every other step needs `content.publish`.
  - Publishing is only possible from Approved. The edit forms can no longer set the status directly.
- **PIB import.** *Import from PIB* on the news list (`POST /admin/feed/import-pib`, `content.create`, audit logged) adds new English national releases as current affairs drafts: headline, link and source only. Releases already imported, deleted ones included, are skipped. Staff write the summary and Malayalam, then publish through review. PIB requires naming the source.
- **Scheduling.** An approved item gets a publish time. The API publishes due items every minute. Set `CONTENT_CRON_ENABLED=false` to stop it. Several API instances running at once are safe.
- **Versions.** History is read from the audit log's saved copy after each create, update and restore, so there is no separate versions table. Restoring a material also copies that version's note text or file forward as a new material version.
- **Languages.** Text that comes in several languages accepts only `en`, `ml` and `hi`, and English is required (`common/localized.ts`). Admin editors show one tab per language, with a dot marking which languages are filled in.
- **Duplicate questions.** Each question stores a hash of its normalised English text, which catches exact copies. Near-copies are found by comparing word overlap (80% or more) with questions in the same exam. `pg_trgm` is not needed.
  - The question import report lists duplicates, and rows that are exact copies are skipped. Send `skipDuplicates: false` to keep them.
  - Questions created before this have no hash yet. The every-minute job fills it in, 500 at a time.
- **Import file.** Optional Hindi columns: `stem_hi`, `option_<a-f>_hi`, `explanation_hi`. The downloadable template doesn't include them yet; add them by hand.
- **Media library.** `admin/media` lists platform files. A file can only be deleted (needs `content.delete`) when no material version uses it and no blog uses it as its cover image.
- **Content tree.** `PUT admin/taxonomy/order` sets the order of items that share a parent. The Classes & exams page also edits names in all three languages and the status.
- **Still on the old design:** the question import, preview and review pages, and comments.

## Quizzes, mock tests, leaderboards and courses (P3)

- **Review steps.** Quizzes, mock tests and learner courses use the same review steps as content (`admin/content/{quizzes,mocks,courses}`). Each type has its own permissions:

  | Type | Read | Edit | Publish |
  |---|---|---|---|
  | Quizzes, mock tests | `question.read` | `quiz.create` | `quiz.publish` |
  | Courses | `content.read` | `catalogCourse.manage` | `catalogCourse.manage` |

- **Builder** (`admin/assessments/{quizzes,mocks}`):
  - Questions sit in sections; each section can have its own timer.
  - Only published questions from the test's exam can be added.
  - Total marks are recalculated on save.
  - Questions are locked once a test is published or anyone has attempted it. Use **Duplicate** to change them.
- **Pick by rules** proposes random published questions per subject and difficulty, without repeats. Nothing is saved until **Save questions**. The rules are kept in `buildRules`.
- **Open window.** `opensAt`/`closesAt` stop new attempts outside the window (`assessments/window.ts`). An attempt already started can still be resumed. Playable questions now carry `sectionId`.
- **Results.** Summary, a score distribution in 10% bands, and the list of attempts.
- **Analytics, per question:** correct rate, skips, average time, how often each option was picked, and a discrimination score (top 27% of scorers vs bottom 27%; shown once there are at least 5 attempts in each group).
- **Leaderboards** (`leaderboard.manage`):
  - Ranks are still recomputed from attempts.
  - Hiding a learner (`users.leaderboard_hidden`) leaves them out from the next recompute. Today's boards are recomputed straight away.
  - Display-name fixes are written to the audit log.
- **Courses** (`catalog_courses`, separate from institute `courses`):
  - Built from modules, then lessons. A lesson points at an existing material, quiz, mock test or live class, or holds a video link.
  - Cohorts can have a seat limit.
  - Staff can enrol a learner by email (source `ADMIN`).
  - Learners can't buy or browse courses yet: that needs payments (P4) and a learner course API with mobile screens.

## Plans, payments and receipts (P4)

- **Plans** (Revenue → Plans; `plan.manage` to edit) set the price, billing period (month, quarter or year), days of access, feature flags and whether auto-pay is offered.
  - Auto-pay needs a matching Razorpay plan: press **Sync**.
  - Changing the price or period unlinks that Razorpay plan, so auto-pay shows "needs sync" until you sync again. Learners already on auto-pay keep their old price.
  - Re-running the seed no longer overwrites plans.
- **Checkout.** `subscription/create` takes `mode`:
  - `ONE_TIME` (the default): the existing Razorpay order flow; coupons work here. Coupon limits are checked at checkout only: once the learner has paid, a coupon that ran out or was switched off is still counted (so `used_count` can pass `max_uses`) and logged, and access is always given.
  - `AUTOPAY`: creates a Razorpay subscription (UPI Autopay or card mandate). The subscription stays `PENDING` until the first `subscription.charged` webhook. That webhook creates the payment, extends access to Razorpay's `current_end` and assigns the receipt number. The same charge arriving twice is ignored (`idempotencyKey`).
- **Webhooks** (same endpoint) also handle:
  - `subscription.pending` and `subscription.halted`: the subscription becomes `PAST_DUE`.
  - `subscription.cancelled` and `subscription.completed`.
  - `refund.processed` and `refund.failed`: settle the `payment_refunds` row.
  - `payment.failed`: marks the payment `FAILED`. Razorpay allows a retry on the same order, so a later captured or verified payment still moves it to `SUCCESS` and grants access.
- **Refunds** (`payment.refund`): full or partial refunds of plan payments through Razorpay.
  - A refund stays `PENDING` until the webhook confirms it; the dev stub settles at once.
  - The row is saved before Razorpay is called and its id is the `X-Refund-Idempotency` key, so a repeated or simultaneous request never sends the money twice. If Razorpay's answer is lost, the row has no `provider_refund_id`: refund the **same amount** again to finish it (other amounts get a 409), or the `refund.processed` webhook finishes it through `notes.refundId`. A refusal marks it `FAILED` and frees the amount.
  - The refund can also end the learner's access, which cancels any auto-pay.
  - Live-class refunds stay under Live classes → bookings.
- **Subscriptions** (`subscription.manage`): cancel at the end of the period or now, or add free days. Each change needs a reason and goes into the audit log.
- **Receipts.** Every successful platform payment gets a `SGW-RCPT-YYYY-NNNNNN` number from the Postgres sequence `receipt_number_seq`; the year is the India year.
  - Receipt PDFs are generated without any library (`payments/receipt-pdf.ts`), so they show English text only. A name not written in English letters prints the email instead.
  - Staff: `GET admin/payments/:id/receipt.pdf`. Learners: `GET payments/:id/receipt.pdf`, own payments only (anything else is a 404).
- **Flat coupons.** The API reads a flat value under 1000 as rupees and anything larger as paise, so the admin only accepts ₹1–₹999.
- **End-to-end tests** run one at a time (`workers: 1`) because they share one seeded database.

## App classes (Classes, Exams and Groups tabs)
**Classes** (`/content/classes`) and **Exams** (`/content/exams`) are where every class, exam, subject and chapter the app shows is created. Each is one screen: pick a group from the buttons on top, then work left to right through three lists (class, subject, chapter), each scrolling on its own. Typing a name in a list's box and pressing Enter adds it and publishes it right away. Each row has a **Live / Draft** button and a **⋯** menu (rename, names in Malayalam, move up or down). Clicking a chapter opens its files with their status and publish buttons, plus **Upload a file** with class, subject and chapter already picked. **Find a class or chapter** (`GET /admin/taxonomy/find?q=`) jumps to any of them on either tab. The selection is kept in the address. **Groups** (`/content/groups`) adds, renames, reorders and hides the groups and picks which tab each is on; only an empty group you added can be deleted. A hidden group and its classes are not listed to learners. The app reads `GET /exams/levels` and `GET /exams?level=`, so a group with nothing live is not shown. App builds older than this change show only the ten built-in groups; `apps/learner` still has its own fixed list. See `docs/mobile-app.md`.

Daily quizzes need a quiz date (`dailyDate`, India date); the app shows one as the daily quiz on that day only, and past daily quizzes then appear in the normal quiz list.

## P5: Engagement (`features/engage`)
Campaigns (list + editor with live audience count, send now or schedule, delivery stats that refresh while sending), Segments (rule builder), Templates (en/ml/hi), Banners, Ads (AdMob placements, on/off toggle) and Affiliates (click chart per day). `/marketing` and `/monetization` now redirect here; the legacy pages are unused. API and rules: docs/notifications.md "Platform campaigns".

## Classes, materials and banners (2026-12-03)

- One nav item, **Classes & materials**, with tabs Classes, Exams, Study materials and Groups. A new study material's slug is filled from its English title.
- The sidebar is navy in the light theme (`.app-sidebar` in `styles/globals.css`).
- Banner images can be uploaded in the banner dialog. In production this needs `PUBLIC_API_URL` on the API for a permanent image link (see study-materials.md); the local storage driver does not serve uploaded images.

## Tester fixes (2026-12-22)

- **Import & export** (`/content/data`, `modules/data-transfer`): CSV export of all rows and columns, plus template download and import for notes, blogs, news, coupons, subjects and chapters. Import adds drafts, reports failing lines, and takes at most 2000 rows. Taxonomy is matched by `exam_slug` / `subject_slug` / `chapter_slug`. Users export stays at `/admin/users/export`.
- **Auto-translate**: `POST /admin/translate` (English to Malayalam or Hindi) uses the free MyMemory API; set `MYMEMORY_EMAIL` for a larger daily allowance. Staff review the text before saving.
- **Delete forever**: `DELETE /admin/content/:kind/:id/permanent`, only for archived items that nothing else uses.
- **Quiz order**: `quizzes.sort_order`, set by drag-and-drop in the quiz list (`PUT /admin/content/quizzes/order`) and used by the app's quiz list.
- **Blog likes**: counts in the blog list, names in the blog editor (`GET /admin/content/blogs/:id/likes`).
- Editing a note or blog no longer sends `slug` (the update API does not accept it), which caused "Invalid request".
