# Sargow: status, pending work and gaps (7 Dec 2026)

Checked against: `docs/UNIFIED_APP_PLAN.md`, `docs/product/BRD.md` and `SRS.md`, every file in `docs/superpowers/plans` and `specs`, `docs/live-classes.md`, the Prisma schema, the module folders and `git log` (184 commits, last `09d7c3f`). Code search only; nothing was run. Launch target: 1 Jan 2027.

Note: the `- [ ]` boxes in `docs/superpowers/plans/*.md` were never ticked, so they say nothing about status. `docs/PROJECT_REVIEW_AND_ROADMAP.md` §4–§7 is out of date (no git, no password reset, and so on are long fixed).

## 1. What is built

**Learner app:** sign-up, login, Google sign-in (API), password reset, account deletion, devices list · onboarding with levels/classes from the API · Learn: class → subject → chapter with notes, materials, quiz, PYQ, revision cards · daily quiz, Daily 10 (automatic, guest play, share), mock tests with rank and percentile · mistake book, spaced card revision, daily challenge with district rank · exam prep for PSC, SSLC and Plus Two (papers, most asked, current affairs, exam dates, 30-day plan, formula sheets, targets, marks calculator) · study coach (focus chapters, 7-day mistake plan, weekly summary) · study plan, planner, exam checklist, countdown · Mithru stage 1 helper (doubt search, voice, photo, read aloud) · dictionary, lookups, study tools, scholarship and fee alerts · leaderboards (nickname-only for minors), XP levels, streaks · blogs and feed, PIB headlines as current-affairs drafts · arcade games with a daily limit · family links, consent, parent care report, privacy dashboard, diary, study promise, eye care · notifications inbox, push (`firebase_messaging`) · premium via Razorpay auto-pay · offline saved notes · light/dark, English/Malayalam · crash reporting and structured API logs.

**Admin web:** rebuilt console (light/dark), content studio with bulk question import and bulk publish, question reports queue, waitlist, roles, sessions, lockout, re-auth, settings, maintenance mode, audit log, revenue, analytics, all institutes, CRM pages.

**Institute (CRM, web):** organizations, branches, batches, students, staff, parents, attendance, fees with Razorpay, timetable, LMS, assessments, institute exams, leads, reports.

**Live classes and teacher booking:** module built (Jitsi rooms, bookings, overlap blocked), switched off (`LIVE_CLASSES_ENABLED=false`, app shows "Coming soon").

## 2. Pending work from existing plans

| # | Item | Source | Blocked by |
|---|---|---|---|
| P1 | Real Kerala PSC PYQs (LDC, LGS first); import columns ready | practice-features #2 | Reuse terms + paper files (owner) |
| P2 | Google sign-in button in the app | practice-features #6 | OAuth client IDs, native setup (owner) |
| P3 | Staff-raised flag on an answer key (only a reason filter today) | practice-features #9 | Nothing |
| P4 | Public question pages by paper and topic | practice-features #10 | Real content; key leakage for live quizzes |
| P5 | In-app UPI/card checkout (`razorpay_flutter` not in the app; only auto-pay) | FR-SUB-02, live-classes.md | Razorpay account (owner) |
| P6 | Mithru stage 2: AI chat on Cloudflare Workers AI, behind a switch | mithru-ai-design | Cloudflare terms for under-18s, 30-question quality check |
| P7 | Live classes: recording of minors' classes (Jibri), chat, polls, whiteboard | FR-LIV-04/06 | Self-hosted Jitsi |
| P8 | Teacher KYC and documents, rescheduling, session packages, 24 h/10 min reminders, calendar export, in-app chat with teachers | FR-TCH-02/04/08/11, FR-LIV-02 | Nothing for most |
| P9 | Automatic Razorpay refunds and teacher payouts (Route) | FR-TCH-09 | Razorpay Route account |
| P10 | Admin: click through form saves on rebuilt pages, run the Playwright suite | phase4 audit | Nothing |
| P11 | Admin TOTP two-factor | admin plan P6 backlog | Nothing |
| P12 | Full SRS audit: only a spot check was done; most of the 104 "Must" items are unverified | phase4 audit | Nothing |

## 3. Features you can build now (no phase gate, no owner input)

Ordered by value to learners first; CRM last per CLAUDE.md.

| # | Feature | Requirement | Size |
|---|---|---|---|
| F1 | **Badges** (first quiz, 7-day streak, 100 PYQs, chapter mastered...) with a badge shelf on Me | FR-LDR-04 | M |
| F2 | **Avatars** (preset cartoon set; no photo upload for minors) on profile and leaderboards | FR-LDR-03, FR-PRF-01 | S |
| F3 | **More question types**: numeric, fill-in-the-blank, short/long answer | FR-ASM-01 | L |
| F4 | **Descriptive answers**: model answer + marking points, self-check mode, teacher marking for batches | FR-ASM-06 | L (after F3) |
| F5 | **Notification preferences** per category + user quiet hours | FR-NTF-01, FR-PRF-02 | M |
| F6 | **Offline downloads** of chapter quizzes and PDFs, with an attempt sync queue (today only saved notes) | BR-19, A4 | L |
| F7 | **Settings**: data saver, video quality, download location | FR-PRF-02 | S |
| F8 | **Managed child profiles with PIN** (KG–LP, parent-run) | FR-AUTH-06 | M |
| F9 | **Reject institute-admin logins from mobile** at the API | FR-AUTH-08 | S |
| F10 | **Premium PDF watermark** (user id + time on downloaded PDFs) | FR-CNT-02 | S |
| F11 | **Referral codes and rewards** (free premium days; coupons already exist). **Done 9 Dec 2026** (`docs/leagues-and-battles.md`) | A9 | M |
| F12 | **Shareable result/rank cards** for mocks and leaderboard rank (Daily 10 share exists) | A11 | S |
| F13 | **Certificates** with QR verification URL (contest winners, plan completed, course done). **Partly done 9 Dec 2026**: league champion and Diamond certificates with QR; plan and course certificates not wired | A8, FR-CRS-05 | M |
| F14 | **Live quiz contests**: scheduled, everyone starts together, live rank | M8 | L |
| F15 | **Weekly leagues** (bronze → diamond) built on existing XP. **Done 9 Dec 2026** (`docs/leagues-and-battles.md`) | A19 | M |
| F16 | **1v1 quiz battles** (async first: same 10 questions, compare scores). **Done 9 Dec 2026** (join by code; live real-time play is not built) | M8 | M |
| F17 | **GK bank + fact of the day** (no GK model exists; reuse question bank tags). **Partly done 9 Dec 2026**: fact of the day with staff import API; no admin page, no seeded facts | M7, BR-08 | M |
| F18 | **Parent weekly digest by email** (Sunday care report exists in-app only). **Done 9 Dec 2026** (email; needs SMTP) | A15 | S |
| F19 | **Skill courses**: Course → Module → Lesson for spoken English / grammar (learner `Course` model is institute-only today) | FR-CRS-01..05 | XL |
| F20 | **Doubt forum** with teacher-verified answers and moderation | A1, FR-COM | L |
| F21 | **Career guidance** after 10th/12th (streams, courses, scholarships; tracker exists) | A6 | M (mostly content) |
| F22 | Teacher-booking items in P8 that need no provider | FR-TCH-04/08, FR-LIV-02 | M |

Suggested first batch before 1 Jan: F9, F2, F1, F5, F12, F10 (all small/medium, no external service), then F3 → F4.

**Done 7 Dec 2026:** F9 (mobile sessions refused web-only admin actions), F2 (preset avatars), F1 (badges), F5 (notification categories and quiet hours). See `docs/security.md`, `docs/notifications.md`, `docs/mobile-app.md`. F12 (share cards for mock rank and leaderboard rank) done the same day. F10 (premium PDF watermark) done too. F3 partly done: NUMERIC and FILL_BLANK questions end to end (admin form, CSV import, quiz, mock, mistake book, guest play; see `docs/question-bank.md`). Short and long answers move to F4, since they need self-check or teacher marking. F4 self-check done: SHORT_ANSWER and LONG_ANSWER with model answer and marking points, a Write tab in each chapter, self-marks kept out of every quiz and ranking. F4 teacher marking done: institute homework can carry a written question, teachers mark by ticking points on mobile or the admin panel, students see marks and the key once marked (`docs/learning-management.md`). F6 done: chapter quizzes and PDFs can be saved for offline; offline answers queue on the phone and are scored on the server when back online (`docs/quiz-player.md`, `docs/mobile-app.md`). F8 done: parents add child profiles (ages 2 to 10) with no login and switch with a parent PIN (`docs/family-and-daily-loop.md`). F7 done in part: data saver (no video autoplay) and a downloads size with Remove; video quality needs several renditions per video on the API, and Wi-Fi-only rules need `connectivity_plus`.

## 4. Gaps found

**Launch blockers needing the owner:** Razorpay live keys (and in-app checkout), SMTP for reset/deletion codes, SMS provider (phone-only accounts cannot reset; parent consent OTP), production hosting per `docs/production-checklist.md`, OAuth client IDs, real PSC/SSLC content with reuse rights, Play data safety form (voice recognition, crash reporting, AI provider), self-hosted Jitsi before live classes launch.

**Product gaps:** badges and avatars added 7 Dec; quiz engine had no numeric or fill-in answers (added 7 Dec) and has descriptive answers with self-check since 7 Dec; teacher marking of written homework added 7 Dec; offline quizzes and PDFs added 7 Dec (videos still online only); no GK section; no learner skill courses; no referral; Mithru answers only by search; notification settings are all-or-nothing.

**Engineering and docs gaps:**
- CLAUDE.md says "`nestjs-pino` is installed but not wired": stale, it is wired since `09d7c3f`.
- Playwright admin suite not run since the console rebuild; form saves not clicked through.
- Plan checkboxes never ticked; `PROJECT_REVIEW_AND_ROADMAP.md` roadmap is outdated. Consider marking them historical.
- An untracked `.mp4` sits in `research_notes/` at the repo root; add `research_notes/` to `.gitignore` so it is never committed.
- SRS "Must" coverage was spot-checked only (phase 4 audit); a full pass is still owed.
