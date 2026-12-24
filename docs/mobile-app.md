# Mobile app structure

Built from the design canvas (`docs/design/project/`). Tokens live in `lib/core/theme/app_theme.dart`.

The app is for learners first. The **Institute** tab is an add-on that only students linked to an institute see.
Feature flows with diagrams: `docs/feature-flows/index.html` (published at https://claude.ai/artifact/LPHW6QFx7scFdcwgmV2eiL).

## Navigation

Bottom tabs: **Home · Learn · Practice · Classes · Me**. **Institute** appears only for users linked to an organization (`hasInstituteProvider`).

Pushed over the tabs: `/chapter/:trackSlug/:topicId`, `/feed`, `/ai`, `/leaderboard`, `/mock`, `/progress`, `/planner`, `/bookmarks`, `/settings`, `/premium`, `/premium/payments`.

## How a class connects to content

**Nothing is built into the app.** The groups, classes, exams, subjects and chapters learners see are all managed in the admin panel under **Content > Classes & materials**, and the app asks the API:

- `GET /exams/levels`: the education levels that have at least one published class or exam, with counts. Home and Learn list every active group (`GET /exams/groups`) and mark the ones that are not in this list as "Coming soon" (faded on Home, a tag on Learn); a group with nothing published opens a "Coming soon" page. If the group list cannot be loaded, only groups with content are shown. The quick-quiz picker still lists only groups with content.
- `GET /exams?level=<LEVEL>`: the published classes or exams under a level, in the order set in the panel (the arrows). Every level works the same way (KG, LP, UP, HS, HSS, VHSE, UG, PG, COMPETITIVE, SKILL).
- `GET /exams/<slug>`: one class with its subjects and chapters.
- Chapter content: `GET /study-materials?topicId=`, `GET /quizzes?topicId=` and `GET /questions/pyq?topicId=`.

Group names, captions and colour keys come from the API (`levelsFromApi` in `lib/core/catalog/education_catalog.dart`); the ten built-in groups keep their own styling and serve as the fallback for pickers and demo mode. A class is one exam in both languages: it has an English name and an optional Malayalam name, and the app shows the learner's language (there are no separate English-medium and Malayalam-medium exams).

To make a class appear: add it in the panel, add its subjects and chapters, and keep its **Live** button on. **Draft** hides it from the app at once. A new class needs no app update.

## Chapter tabs and material viewers

Tabs: **Notes · Videos · Resources · PYQ · Quiz · Write**. Write lists the chapter's short and long answer questions (`GET /written?topicId=`); each opens `/written/:id` (`features/written`): write the answer, compare with the model answer, tick the marking points covered, save, or write again. The marks are self-marks and never reach ranks or leaderboards. Demo mode has no written practice. Materials are grouped by `kind` (`groupChapterMaterials` in `features/study_material/presentation/viewers/material_opener.dart`; older rows without `kind` fall back to `materialType`):

| Tab | Kinds | Opens in |
|---|---|---|
| Notes | `NOTE`, `TOPIC_REVIEW` | note text in the material screen; topic reviews in the PDF viewer |
| Videos | `VIDEO` | `VideoPlayerScreen` (chewie, speeds 0.75–2×, full screen) |
| Resources | `PDF`, `IMAGE`, `INTERACTIVE`, `CONCEPT_MAP` | `PdfViewerScreen` (download + share), `ImageViewerScreen` (pinch zoom), `InteractiveScreen` (web view locked to https GeoGebra/PhET), `ConceptMapScreen` (drawn map) |

`openMaterial()` calls `GET /study-materials/:id/access` every time; a 403 opens the Premium screen. Files served by the API (local storage in dev) get the Bearer token; signed S3 URLs never do. PDFs from signed URLs are cached in the temp folder. Demo mode shows "Sign in to open files". API side: `docs/study-materials.md`.

## Live data or demo only

| Feature | Signed in | Demo mode |
|---|---|---|
| Home, Practice, quiz player, mock tests, leaderboard, Me, blogs | Live API | Sample data |
| Classes, chapters, notes, materials | Live API (empty until content is published) | Sample data |
| Previous-year questions, news, current affairs, GK, blog likes and comments | Live API (empty until published) | Sample data |
| Online classes and teacher booking (FR-LIV, FR-TCH) | Live API (see `live-classes.md`); paid sessions use a test payment on dev servers | Sample data; nothing is booked |
| Mithru AI (FR-AI) | "Coming soon" | Canned replies |

Never fall back to sample data when an API call fails.

"Continue learning" on Home is the last chapter, note/material or unsubmitted quiz opened on this device (`vm_last_item` in `shared_preferences`; the older `vm_last_chapter` is the fallback). Mock tests, the daily quiz and demo mode are not remembered; submitting the quiz or signing out forgets it.

Mithru (`/ai`, `features/ai`) is a helper with no AI model: `GET /search/doubt` matches a doubt's words against published note titles, free note text and previous-year questions (premium note text is never matched; premium explanations are locked). From a chapter it is opened as `/ai?slug=&topicId=`. The doubt can be typed, spoken (`speech_to_text`, microphone asked on first tap; some phones send audio to the phone maker's service) or photographed (printed English only, read on the phone by ML Kit; the picker's copy is deleted). Demo mode still shows the sample chat. AI chat is stage 2 (`docs/superpowers/specs/2026-12-04-mithru-ai-design.md`).

Study coach (`features/progress`, API in `docs/study-plan.md`): Home shows "Focus today" with reasons and "Make my 7-day plan" (falls back to the older Focus areas when there is nothing or the call fails); Progress adds chapters to revise again, subject strength and this week against last week. Hidden in demo mode.

Tapping a Focus area opens a two-step sheet (`learn/presentation/fix_chapter_sheet.dart`): **1. Read** (the chapter's `TOPIC_REVIEW` sheet, else its first note) and **2. Practise** (first chapter quiz); with neither it goes straight to the chapter. A chapter with a `TOPIC_REVIEW` material also shows a "Quick revision" button above its tabs.

## Known backend gaps found in live testing

- **Level stays at 1:** XP adds up, but nothing raises `UserXp.level`.

## Streaks and topic progress

Written by `recordAttemptTracking` in `apps/api/src/modules/progress/learner-tracking.ts`, inside the transaction that claims a quiz or mock attempt, so a retried submit can't count twice.

- **Streak:** one study day counts once. Days roll over at midnight IST. An attempt with every question skipped doesn't count. A stored streak shows as 0 once a full day has been missed (`displayStreak`).
- **Topic progress:** answered questions only, per the question's topic. Focus areas list topics under 70% on Home and under 60% on Progress.

## Avatars and badges

- **Avatars:** 12 preset animals (`core/ui/avatars.dart`, ids match `apps/api/src/modules/users/avatars.ts`), saved as `UserPreference.avatar`. No photo uploads, so minors stay nickname + avatar only (FR-LDR-03). Picked by tapping the circle on Me or "My avatar" on the leaderboard; leaderboards and the daily-challenge ranking return `avatar` next to the name.
- **Badges (FR-LDR-04):** catalogue in `apps/api/src/modules/progress/badges.ts` (quizzes, mocks, longest streak, level, mastered chapters at mastery 80+). `GET /progress/badges` awards anything newly earned and lists all with progress; earned badges are kept. Screen: Me, **My badges** (`/badges`). Badges are awarded when that screen loads, not at submit time. Included in the parent's export and erase.
- **Weekly league and battles (F15, F16):** `features/contests`. Me, **Weekly league** (`/league`: tier, group standings with promote and demote zones, time left) and its **Battles** button (`/battles`: start a battle from an exam, share the 6-character code, join a friend's code, play through the normal quiz screens). Rules, XP and the hidden battle quiz: `docs/leagues-and-battles.md`.

## Share cards

- Every share picture comes from `ShareResult` (`quizzes/presentation/widgets/share_result.dart`): only what it wraps is drawn, so pass nothing that names the learner.
- Quiz and mock results: the score card, plus rank and percentile for mocks, are in the picture.
- Leaderboard: when the learner's own row is in the list (`me: true`, set by `GET /leaderboard` for the caller), the header shows **Share my rank**. The card (`rank_share_card.dart`) has avatar, rank, district if filtered, period, points and the brand line; no name. Learners outside the top 100 see no button.

## Premium and payments

- **Plans.** `/premium` lists plans from `GET /subscription/plans`.
  - Each plan's features come as on/off flags (`{ premiumQuizzes: true, … }`). `planFeatures()` in `features/premium/data/billing_api.dart` turns them into English or Malayalam lines. Older plans that send a plain list still work.
  - The price shows with its period: month, 3 months or year.
- **Pay once:** `POST /subscription/create` with `mode: ONE_TIME`, plus an optional coupon.
  - On a test server (`stub: true`), the app completes a test payment straight away.
  - On a live server, the app says that UPI and card payment inside the app comes in the next update: the Razorpay SDK isn't in the app yet.
- **Auto-pay:** offered only when the plan allows it and is synced to Razorpay. `mode: AUTOPAY` opens Razorpay's approval link (`shortUrl`) in the browser.
  - Premium starts on the first charge, which the server handles by webhook.
  - Test servers never charge, so an auto-pay mandate stays "waiting" there.
  - Learners can stop auto-pay themselves (`POST /subscription/autopay/cancel`). They keep the time they've already paid for.
- **Payments.** `/premium/payments` (`GET /payments/mine`) lists the learner's own payments and refunds. Tapping a receipt downloads `GET /payments/:id/receipt.pdf` and opens the share sheet.
- **Tests that are closed.** Quizzes and mock tests outside their open window can't be started. The server's message ("This test opens on … IST") is shown as-is.
- **Checking it on the web.** Release builds refuse a non-HTTPS API, so build in profile mode:

  ```bash
  flutter build web --profile --dart-define=API_BASE_URL=http://localhost:3100/api/v1
  ```

## Practice tab
Shows today's daily quiz (`GET /quizzes/daily`, India date), then every published platform quiz (`GET /quizzes`, newest first, incl. past daily quizzes), then Mock tests and Leaderboard. Each quiz opens `/quiz/:id`.

## Ads (AdMob)
`lib/core/ads/ads.dart` reads `GET /ads/config` and shows only what the panel switched on, never for premium learners or in demo mode, and only on Android/iOS. Placement keys the app uses: `home_banner` (Home), `practice_banner` (Practice tab), `quiz_result_interstitial` (leaving a quiz result). Daily cap and minimum gap are kept on the device. Under-18s and learners with no birth year get child-directed, non-personalised, G-rated requests. The AdMob app ID comes from `-PADMOB_APP_ID=...` at build time (default: Google's test app ID, which serves only test ads); iOS uses `GADApplicationIdentifier` in Info.plist. `google_mobile_ads` needs Android 7.0+ (minSdk 24).

Settings has "Year of birth" (`PATCH /users/me/preferences {birthYear}`). Tapping a campaign notification with a link opens it and reports a click.

## Roles, family invite and join
`features/family`: `rolesProvider` loads `GET /me/roles` (refetched on login/logout; invalidate after accept, confirm or revoke). `availableRoles` = student / parent / teacher; `activeRoleProvider` stores the chosen role in secure storage (onboarding sets it) and `effectiveRoleProvider` falls back to the first available. `MyRoles.homeRouteFor`: `/home`, `/parent`, `/teach-today`. `/teach-today` (`features/teach_today`) is the teacher Today: org chips (selecting sets the active organisation before loading; every call also sends its own `X-Organization-Id`), a card per batch from `teacherIn` with `GET teacher-today` counts, tap-through to `/teach-today/:orgId/batch/:batchId` (students grouped Stuck, Not started/Overdue, In progress, Done; nudge via `POST teacher-today/nudges`, paused 10 PM-7 AM IST) and the quick-quiz sheet (batch syllabus, or the Learn content tree when the batch has no exam; due times are computed in IST). The `RoleSwitcher` shows in the home shell only with 2+ roles.
- Students create an invite on Me → Family (`/family`) and share `https://sargow.in/join/<code>`; parents open it (`/join/:code`, also by typing the code on the Family screen), consent and accept. A link opened while signed out is kept in `pendingJoinCodeProvider` and resumed after login.
- Consent wording is a placeholder: edit `familyConsentBody`/`familyConsentCheckbox` and `familyConsentVersion` (`2026-11-draft`) in `app_strings.dart` only.
- `needsBirthYear` shows a one-time bottom sheet per session (`BirthYearGate`, never in demo mode); `limited` shows `LimitedModeBanner` on the student home.
- Today and study time (`features/today`): `TodayCard` on the student home shows `GET /me/today` (tasks with a status chip, overdue/due labels in IST, tap goes to the task route; SUGGESTED titles are localised on the device). The done/due fraction is computed once from that task list (due = non-SUGGESTED tasks, done = those marked DONE), the same helper the parent card uses. `StudyTimeTracker` posts `POST /me/study-time {seconds: 60}` once a minute while a chapter screen is the current route, the app is resumed and the user is signed in (never in demo mode).
- Study plan (`features/study_plan`, API in `docs/study-plan.md`; also a focus timer, chapter checklist at `/study-plan/chapters`, re-plan, confidence suggestions, exam-day checklist at `/study-plan/exam-day`, share card and .ics export; parents see `ChildPlanCard` on the parent home): `GET /me/study-plan` (null when none) feeds `studyPlanProvider`; `StudyPlanCard` on home opens `/study-plan` (progress, days to next exam, subjects; menu: change, delete). `/study-plan/new` and `/study-plan/edit` (plan passed as `extra`) are the wizard: class from `GET /exams`, subjects from `GET /exams/:slug`, confidence 1-5 and exam date per subject, hours, days off. Create answers 409 if a plan exists. Hidden in demo mode; errors show a retry, never mock data. The plan has an optional weekly rest day and pause/resume; the home exam countdown takes its date from the plan when there is one.
- Parent home (`features/parent`): `/parent` lists linked children with a `ChildDayCard` (`GET /family/children/:id/today`) and a `WeekStrip` (`.../week`); `/parent/child/:id` opens one child. Push taps from the evening card open `/parent`.
- First launch holds on `/splash` until the session and `GET /me/roles` have loaded, so parent-only users never flash the student home. `/onboarding` asks which role to start in. Signing in rebuilds the router, so the login and sign-up screens cannot navigate themselves: they set `onboardingNeededProvider` and the router sends the user to `/onboarding` (an invite link wins). `/register` (email, name, password) calls `POST /auth/register`, signs in and onboards; `/login` links to it. The parent and teacher homes have an app-bar menu (Family, Settings, Sign out) and are left for `/home` when the role is gone. Sign-in registers the push token (and again on token refresh); sign-out removes it first. Birth year in Settings is write-once (confirm dialog; locked afterwards). Age and consent blocks from the server (`MINOR_PURCHASE_BLOCKED`, `PARENTAL_CONSENT_REQUIRED`) show plain en/ml messages via `AppStrings.ageBlockMessage`.
- Android App Links: `AndroidManifest.xml` has an `autoVerify` filter for `https://sargow.in/join`; the website must serve `/.well-known/assetlinks.json`.

## UI kit and motion

- `lib/core/ui/motion.dart`: `VmMotion` tokens (no bounce, reduced motion respected), `VmPressable` (0.96 press + haptic), `VmReveal` (staggered entrance), `VmCountUp` / `VmStatValue`, `VmSkeleton`, `VmDriftOrb`. Ambient loops must be finite or `pumpAndSettle` never returns.
- `lib/core/ui/nav_bar.dart`: `VmNavBar`, the floating tab bar used by `HomeShell`.
- `core/theme/app_theme.dart`: `VmShadows`, `VmColors.heroGradient`. For a heavier text weight use `GoogleFonts.montserrat(fontWeight: …)`; `copyWith(fontWeight)` keeps the Regular font file.

## Light and dark, toasts

- `VmColors` tokens such as `ink`, `card`, `surface`, `muted` and `line` follow `VmColors.isDark`, so they cannot be used in `const` expressions. `navy`, `white`, `royal` and `cyan` are fixed: use them only on surfaces that look the same in both modes.
- `core/theme/theme_mode.dart`: System / Light / Dark, chosen in Settings and saved on the device.
- `core/ui/toast.dart`: `VmToast.show` / `showOn` replace SnackBar.
- `VmColors.goldGradient` is for paid features only.

## Resilience rules

- Quiz screens are top-level routes, above the tab shell. Never `push` a tab route from a page above the shell.
- Institute exams start on the organisation route. `openExam` loads that response into `quizSessionProvider` and opens `/quiz/:id/play` (or `/result` if the time had already run out): the timer follows the response `endsAt`, there is no instant feedback, and submit sends the `attemptId`, without which the API cannot find an exam attempt.
- Screens that build from raw server maps wrap that part in `VmGuard`.
- Do not give a card a fixed height around text; scale it with `MediaQuery.textScalerOf`.

## Institute homework

Institute → **Homework** (`features/homework`) lists the student's homework with its state (to do, handed in, marked x/y). A homework with a written question shows only the question until the teacher marks it; then the marks, remarks, model answer and covered points appear. Teachers mark from **Mark answers** on a homework task in the batch page (`/teach-today/:orgId/homework/:id`). Calls send the org id in both the path and `X-Organization-Id`. Rules: `docs/learning-management.md`.

## Child profiles (FR-AUTH-06)

Me → **Child profiles** (`/family/children`): add a child aged 2 to 10 (first name, birth year, the parent's consent tick), set the **parent PIN**, **Open** a profile or remove it. Opening syncs waiting offline answers, swaps the stored tokens, clears the phone-local data of the profile left behind and restarts the providers (`core/session/app_restart.dart`), so nothing from one profile shows in the next. In a profile (`roles.managed`) Me hides Family, Teach, Sign out and the account tools, Settings hides devices, account deletion and birth year, and **Back to parent** asks for the PIN. Rules and API: `docs/family-and-daily-loop.md` → Managed child profiles.

## Offline downloads (BR-19)

Me → **Downloads** (`/downloads`, `features/offline`) holds everything kept on the phone: offline answers, quizzes, PDFs and a link to saved notes.

- **Quizzes.** The quiz intro has **Save for offline** (not for mocks, the daily quiz or demo mode). It calls `POST /quizzes/:id/offline` and keeps the questions, never the answer key. `/downloads/quiz/:packId` (`OfflineQuizScreen`) plays them with no network, no instant feedback and no time limit; answers and active time are saved as you go. **Finish** queues the answers and tries to send them at once. If that works, the normal result screen opens; if not, "Answers saved on this phone" shows and the score turns up in Downloads later.
- **Sync.** `OfflineSync.syncAll()` sends each queued attempt to `POST /quizzes/offline/:packId/submit`. It runs when the home shell opens or resumes (`OfflineAutoSync`, signed in and not demo), on Downloads open, on pull-to-refresh and **Sync now**. No network or a 5xx/429 leaves the item queued; any other refusal (expired pack, no premium, no attempts left) keeps it with the server's reason until removed. Scored results stay in Downloads and open the review.
- **PDFs.** The PDF viewer's app bar has a save button. Up to 20 PDFs are kept; a premium PDF is the watermarked copy and is removed after 30 days, so lapsed premium doesn't keep it forever. Saved PDFs open with `PdfViewerScreen.local`.
- **Settings.** Me → Settings → **Data and downloads** (`/settings/data`, `features/settings`): a **Data saver** switch (saved on the phone; videos wait for a tap instead of autoplaying) and the space used by saved quizzes and PDFs with a **Remove** button. Remove keeps answers waiting to be sent and scores. There is no video-quality choice because the API serves one file per video, and no download-location choice because files stay in the app's private storage. Wi-Fi detection would need `connectivity_plus`, which could not be added on this Windows setup without Developer Mode, so data saver does not tell Wi-Fi from mobile data.
- **Storage.** JSON files and PDFs under the app support folder `offline/` (`OfflineStore`): `packs.json`, `progress_<packId>.json`, `queue.json`, `scored.json`, `pdfs.json`, `pdfs/`. Writes are serialized. Expired packs are pruned. Sign-out clears it all.

API rules: `docs/quiz-player.md` → Offline quizzes.

## Visual direction: exam notebook (2026-11-29)

- Near-grey surfaces, one accent (royal blue), no hue gradients, glows or drifting shapes. Weights 600 at most. Radius: controls 10-12, cards 14, panels 18.
- `core/ui/notebook.dart`: `VmNotebookCard` (continue learning, quiz result) and `VmPenMark` (tick, cross, circle, underline). Keep the hand-drawn marks for real progress and answers.
- `heroGradient`, `brandGradient`, `goldGradient` are now flat tones kept for call sites.
- Study calendar reads `studyDays` from `GET /progress`; recent searches stay on the phone and clear on sign-out.
- Method: unslop by Damir Sokolovsky (CC BY 4.0).

- Expired sign-in: `core/network/auth_refresh_interceptor.dart` refreshes once for all requests that fail together and retries each once. The session is cleared only when the server refuses the refresh token, not on a network error.
- Tester fixes (2026-12-03): selected chips are solid royal with a tick; back buttons use `arrow_back_ios_new` (theme `actionIconTheme`); text size is capped at 1.3 including the system setting; home shows panel banners (`features/home/presentation/home_banners.dart`, `GET /banners`, web links and app paths).

## Try without an account
`/try` (from the login screen) plays the public daily set and ends with a link to create an account. District is chosen under Settings; the leaderboard has a district filter.

**Google sign-in** (Android only): the button sends the Google ID token to `POST /auth/google`. It needs `android/app/google-services.json` with a web OAuth client, the SHA-1 of every signing key (debug, upload, Play app signing) added in Firebase, and `GOOGLE_CLIENT_IDS` on the API set to the web client ID. The API does not link to an existing account whose email is unverified.

## Back button
`core/navigation`: dialogs, sheets and earlier pages close first. With nothing left to close, `parentRoute()` walks up (for example `/quiz/:id` to `/quiz`, then the role's dashboard). Only a dashboard, login or onboarding closes the app, on a second press within the toast's 4 seconds. A running quiz asks "Leave quiz?"; result and review go back to the list and the result. Android predictive back is switched off in the manifest, because it closes the app without asking Flutter. Add a new nested section to the table in `back_rules.dart`.

## Loading states
`core/ui/loading.dart`: `VmLoading(shape:)` for pages (`AsyncStateView` shows it and fades the content in), `VmBusy` for a button label (keeps the button's width), `VmDots` for small spots. No bare `CircularProgressIndicator` outside the file viewers; `test/core/loading_test.dart` fails on one.

## Polish pass (2026-12-04)

- Icons are `CupertinoIcons`; the rupee sign is the one Material icon left (no Cupertino match).
- `VmSplash` (`core/ui/splash.dart`) plays for 2 s on every cold start, finished at once under reduced motion; `/splash` shows its still frame while roles load.
- Quiz footer: Next, Finish or Submit is the filled button; Check and Retry are the small text button.
- Text notes use `NoteReader` (notebook page): text size, search, tap-a-sentence highlight, own jottings, share (off for premium notes). Marks are phone-only (`note_marks.dart`) and cleared on sign-out.
- Motion: `vmPageTransitions` (iOS slide everywhere), `vmStagger` for the first six list rows, a small pop on the picked tab icon. All respect reduced motion.
- Home is not a lazy list and shows its skeleton only on the first load, so cards never reload when scrolled back or refreshed. `VmLoadingShape.home` and the row skeleton shimmer with `VmColors.skeleton`/`skeletonShine`.

## Online classes

Not launched yet: the Classes tab and the teacher studio show "Coming soon". Build or run with `--dart-define=LIVE_CLASSES=true` to work on the live screens. The server has its own switch (`LIVE_CLASSES_ENABLED`, see `docs/live-classes.md`). Demo mode still shows sample classes.

## Crash reporting

- `core/diagnostics/crash_reporter.dart` catches framework and uncaught async errors; `reportError` records errors the app recovers from. A failed widget shows a short bilingual message in release builds.
- Reports go to Firebase Crashlytics only when `android/app/google-services.json` is present, on Android and iOS, and not in debug builds. CI builds have no such file, so they report nothing.
- Children use the app (DPDP): never set a Crashlytics user id or custom keys with personal data. Request bodies, query strings and parsed input are removed before sending. Other error messages are sent as thrown, so do not put personal data in exception text.
- Before a public release: declare crash data in Play's Data safety form and the privacy policy.
