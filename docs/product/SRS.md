# Software Requirements Specification (SRS)
## Sargow Learning Platform

| Field | Value |
|---|---|
| Version | 1.0 (Draft) |
| Date | 2026-11-04 |
| Standard | Structure follows IEEE 830 / ISO/IEC/IEEE 29148 |
| Related | `BRD.md`, `../architecture/SYSTEM_ARCHITECTURE.md`, `../architecture/DATABASE_ARCHITECTURE.md` |

---

## 1. Introduction

### 1.1 Purpose
This SRS defines the functional and non-functional requirements of the Sargow platform: the learner/parent/teacher **mobile app**, the **institution CRM web portal**, the **platform admin web console**, the **public website**, and the **backend services**. It is the reference for design, development, testing and acceptance.

### 1.2 Scope
See BRD §4. The software delivers academic learning (KG–PG), competitive exam prep, skill/language courses, live classes, a teacher marketplace, a knowledge feed (news, current affairs, GK, blogs), quizzes and leaderboards, personal learning tools, an AI assistant, subscriptions, and an institution CRM.

### 1.3 Definitions
| Term | Meaning |
|---|---|
| **Level** | Education category: KG, LP, UP, HS, HSS, VHSE, UG, PG, COMPETITIVE, SKILL |
| **Board** | Curriculum authority: Kerala SCERT, CBSE, ICSE, a university, an exam body (Kerala PSC, SSC...) |
| **Track** | A learnable unit a user enrols in: a class (e.g. Class 10 · SCERT · English medium), a semester programme (B.Com Sem 4 · Calicut Univ.), an exam (Kerala PSC LDC) or a course (German A1) |
| **Subject / Chapter** | Content hierarchy below a Track (for courses: Module / Lesson) |
| **PYQ** | Previous-year question / paper |
| **Org / Tenant** | An institution using the CRM |
| **Teacher (independent)** | A marketplace teacher not tied to an org |
| **Staff teacher** | A teacher who belongs to an org |
| **Minor** | A user under 18 (DPDP Act) |
| **Entitlement** | A user's right to premium content/features from a subscription, purchase or org licence |

### 1.4 References
DPDP Act 2023; Google Play Developer Policy; Razorpay API & Route docs; WCAG 2.1; OWASP ASVS 4.0; existing repository docs (`docs/architecture.md`, `docs/multi-tenancy.md`, etc.).

---

## 2. Overall description

### 2.1 Product perspective
This extends the existing monorepo (NestJS API + PostgreSQL, React admin, Flutter app) into the system shown in `SYSTEM_ARCHITECTURE.md`. It reuses the existing auth, RBAC, multi-tenancy, question bank, quiz engine, payments, notifications, queue and storage modules.

### 2.2 Client applications
| App | Users | Platform |
|---|---|---|
| **Sargow mobile app** | Students, parents, independent teachers, staff teachers, aspirants | Android (v1), iOS (v1.5), Flutter |
| **Institution CRM portal** | Org owners, admins, counsellors, accountants, staff teachers (web view) | Web (React), **institution admin roles are web-only** |
| **Platform admin console** | Sargow admins, content authors/reviewers, moderators, support | Web (React) |
| **Teacher web studio** (optional) | Independent teachers: calendar, earnings, course builder | Web (React), same codebase as the portal |
| **Public website** | Anonymous visitors (SEO) | Web (Next.js, SSR) |

### 2.3 User classes and roles
| Role | Where | Key permissions |
|---|---|---|
| Guest | App, website | Browse free previews, news, CA, blogs |
| Learner (student/aspirant) | App | All learner features within entitlements |
| Minor learner | App | As learner, with parental controls, nickname-only public identity, no ads |
| Parent | App | Linked children: view, manage, pay |
| Independent teacher | App + web studio | Profile, availability, sessions, courses, earnings |
| Staff teacher | App (+ portal view) | Batches, attendance, assignments, grading |
| Org owner / admin | **Portal only** | Full tenant administration |
| Org counsellor | Portal only | Leads, admissions |
| Org accountant | Portal only | Fees, receipts, refunds |
| Content author / reviewer / publisher | Admin console | Content workflow |
| Moderator | Admin console | Blogs, comments, forum, reports |
| Platform admin / super admin | Admin console | Everything; audited |

### 2.4 Operating environment
- Android 8.0+ (API 26+), 2 GB RAM devices, 3G/4G networks; app size target < 40 MB.
- Modern evergreen browsers (Chrome, Edge, Safari, Firefox; last 2 versions).
- Cloud hosting in the India region (Mumbai/Hyderabad).

### 2.5 Design & implementation constraints
- Backend: NestJS (TypeScript) modular monolith, PostgreSQL 16 (+ pgvector), Redis, BullMQ, S3-compatible storage.
- Mobile: Flutter (Riverpod, go_router, Dio). Web: React + Vite; public site Next.js.
- REST/JSON API under `/api/v1`, OpenAPI documented; WebSocket for live features.
- Every user-visible text field is localised (`{en, ml}` JSON or i18n keys).

### 2.6 Assumptions & dependencies
See BRD §11. External services: Razorpay (+ Route), FCM, a video SFU provider, SMS/WhatsApp, email, an LLM API, a news feed API, Cloudflare (CDN/WAF/R2).

---

## 3. Functional requirements

Notation: **FR-<MODULE>-<NN>**. Priority: **M** = Must (MVP), **S** = Should, **C** = Could (later).

### 3.1 Identity, onboarding & accounts (AUTH)
| ID | Requirement | Pri |
|---|---|---|
| FR-AUTH-01 | Users register/login with mobile number + OTP (SMS/WhatsApp), email + password, or Google sign-in. | M |
| FR-AUTH-02 | JWT access token (≤15 min) + rotating refresh token; sessions are listed in settings and can be revoked one by one or all at once. | M |
| FR-AUTH-03 | Password reset via email link or OTP; tokens are single-use and expire in ≤15 min. | M |
| FR-AUTH-04 | Onboarding collects language, role (student / parent / teacher / aspirant), level, class/track, board, medium and goals. Fields can be skipped and edited later. | M |
| FR-AUTH-05 | Date of birth is collected. If under 18, a **parental consent** flow (OTP to the parent's mobile) is required before personal data processing beyond account creation. | M |
| FR-AUTH-06 | Parents can create **managed child profiles** (KG–LP) without a separate login; a PIN switches profiles. | M |
| FR-AUTH-07 | A user may hold several roles (e.g. parent + learner, teacher + learner); the app has a role/context switcher. | M |
| FR-AUTH-08 | **Org admin roles cannot sign into the mobile app's admin features**; the API rejects tenant-admin permissions from mobile clients (client type claim + permission policy). | M |
| FR-AUTH-09 | In-app and web **account deletion** with a 30-day grace period, then a hard delete or anonymisation. | M |
| FR-AUTH-10 | Rate limits and lockout on OTP/login abuse; device fingerprint + IP throttling. | M |

### 3.2 Catalogue & home (CAT)
| ID | Requirement | Pri |
|---|---|---|
| FR-CAT-01 | The home page shows **level categories**: KG, LP, UP, HS, HSS, (VHSE), UG, PG, Competitive Exams, Skill & Language, Online Classes. Admin-configurable order, icons and visibility. | M |
| FR-CAT-02 | Selecting a level lists its **classes/programmes**: KG → LKG, UKG; LP → 1–4; UP → 5–7; HS → 8–10; HSS → Plus One, Plus Two (+ stream); UG/PG → programme → university → semester. | M |
| FR-CAT-03 | Each class lists **subjects** for the user's board and medium; the user can switch board/medium. | M |
| FR-CAT-04 | Each subject lists **chapters** (ordered, term-wise). The chapter page has tabs: Notes · Materials · Textbook · PYQ · Quiz · Classes · Videos. | M |
| FR-CAT-05 | Personalised home widgets: continue learning, today's plan, daily quiz, upcoming classes/bookings, reminders, CA of the day, news highlights, recommended teachers/courses, streak. | M |
| FR-CAT-06 | A user can follow several tracks; one is primary. | M |
| FR-CAT-07 | Banners and promotions per level/track (admin-managed), never targeted by behaviour for minors. | S |

### 3.3 Academic content (CNT)
| ID | Requirement | Pri |
|---|---|---|
| FR-CNT-01 | **Notes**: rich content blocks (headings, paragraphs, lists, tables, images, LaTeX formulas, callouts) per locale, with version history. | M |
| FR-CNT-02 | **Study materials**: PDF, image, mind map, formula sheet, worksheet; preview + download (entitlement-checked); watermark with user id on premium PDFs. | M |
| FR-CNT-03 | **Textbook**: link to official sources, or host only where the licence allows; open in an in-app viewer. | M |
| FR-CNT-04 | **PYQ**: papers by board/class/subject/year/session; view the original (PDF) and solved, question-level version; chapter-wise PYQ list. | M |
| FR-CNT-05 | **Videos**: recorded lessons (HLS streaming via CDN, or unlisted YouTube for MVP), with resume position. | S |
| FR-CNT-06 | Every content item has a status lifecycle: DRAFT → REVIEW → APPROVED → PUBLISHED → ARCHIVED. Learners see PUBLISHED only. | M |
| FR-CNT-07 | Free vs premium per item; locked items show a preview + upgrade CTA. | M |
| FR-CNT-08 | "Report an error" on any content → moderation queue → author fix → re-publish. | M |
| FR-CNT-09 | Offline download of notes/materials/quizzes (encrypted local storage, expiry tied to entitlement). | S |
| FR-CNT-10 | Read-aloud (TTS) for notes in Malayalam and English. | C |
| FR-CNT-11 | **Question provenance**: a PYQ stores paper code, question number, exam date, answer-key status (provisional / final) and official source links; quiz review and PYQ show them. | M |
| FR-CNT-12 | **Public question pages** on the website, by paper and topic, indexable, published content only. | C |

### 3.4 Assessment: quizzes, tests, PYQ practice (ASM)
| ID | Requirement | Pri |
|---|---|---|
| FR-ASM-01 | Question types: MCQ single, MCQ multiple, true/false, fill-in-blank, numeric, match-the-following, assertion-reason, short answer, long answer. | M |
| FR-ASM-02 | Quiz kinds: daily quiz, chapter quiz, topic quiz, subject test, full mock test, PYQ paper attempt, live contest, 1v1 battle. | M (battle: S) |
| FR-ASM-03 | Server-side timing and scoring with negative marking and sectional timers; the client never decides the score. | M |
| FR-ASM-04 | Resume an in-progress attempt after app kill / network loss (server-held state; autosave every answer). | M |
| FR-ASM-05 | Results: score, accuracy, time per question, topic-wise breakdown, rank/percentile, solutions with explanations. | M |
| FR-ASM-06 | Descriptive questions: **self-check** mode (reveal model answer + marking points, self-rate) and **teacher-graded** mode (photo upload, rubric). | M |
| FR-ASM-07 | "Revise mistakes": wrong/flagged questions go into a spaced-repetition queue. | S |
| FR-ASM-08 | Adaptive practice: next-question difficulty adjusts to recent accuracy. | C |
| FR-ASM-09 | Anti-cheat for contests: one active attempt, question order shuffled, time-bound tokens, anomaly flags (impossible speed). | M |
| FR-ASM-10 | **Automatic daily quiz**: a worker creates a 10-question quiz per exam each day (IST) from published questions, avoiding recent repeats; a quiz set by an editor takes precedence. | M |
| FR-ASM-11 | **Guest play**: one daily quiz without sign-in, scored server-side; sign-in is asked to save it. No ads, tracking or leaderboard entry for guests. | S |
| FR-ASM-12 | **Share result**: share a daily quiz score (e.g. to WhatsApp) with no personal data beyond what the learner chooses. | C |

### 3.5 Leaderboards & gamification (LDR)
| ID | Requirement | Pri |
|---|---|---|
| FR-LDR-01 | Leaderboards per quiz/contest and aggregated per track; periods daily, weekly, monthly, all-time. | M |
| FR-LDR-02 | Scopes: global (track), district, institution, batch, friends. | M (friends: S) |
| FR-LDR-03 | Minors appear by **nickname + avatar only**; adults choose display name or nickname. | M |
| FR-LDR-04 | XP for activities, levels, badges (streaks, mastery, contests), daily streak with a streak-freeze. | M |
| FR-LDR-05 | Weekly leagues (promotion/demotion). | C |
| FR-LDR-06 | Leaderboards are computed asynchronously (worker) and cached; near-real-time for live contests via Redis sorted sets. | M |

### 3.6 Competitive exams & coaching (EXM)
| ID | Requirement | Pri |
|---|---|---|
| FR-EXM-01 | Exam catalogue: body (Kerala PSC, SSC, IBPS, RRB, UPSC...), exam, posts, syllabus, pattern, eligibility, official links. | M |
| FR-EXM-02 | Exam **notifications tracker**: notification date, last date to apply, admit card, exam date, answer key, result; users subscribe to exams. | M |
| FR-EXM-03 | **Exam reminders**: push + optional SMS/WhatsApp at configurable offsets (e.g. 7 d, 1 d, same day). | M |
| FR-EXM-04 | **Coaching programmes** (PSC/SSC...): a paid batch with a schedule of live/recorded classes, a study plan, weekly tests, doubt sessions and progress tracking. | M |
| FR-EXM-05 | Mock tests in the official pattern; rank prediction against all attempts. | M |

### 3.7 Skill & language courses (CRS)
| ID | Requirement | Pri |
|---|---|---|
| FR-CRS-01 | Course → Module → Lesson → Activity (video, note, exercise, quiz, speaking task). | S |
| FR-CRS-02 | Catalogue: English grammar, spoken English, German A1–B2, plus admin-added courses. | S |
| FR-CRS-03 | Speaking practice: record audio, play back, compare with a model; AI pronunciation score (phase 3). | S / C |
| FR-CRS-04 | Vocabulary flashcards with spaced repetition. | S |
| FR-CRS-05 | Completion certificate (PDF, unique verification URL/QR). | S |
| FR-CRS-06 | Courses can be authored by Sargow or by verified teachers (revenue share). | C |

### 3.8 Online classes (LIV)
| ID | Requirement | Pri |
|---|---|---|
| FR-LIV-01 | Class types: 1:1 session, small group (≤10), batch class, webinar (≤500 viewers). | M |
| FR-LIV-02 | Schedule, calendar view, add to device calendar, reminders (24 h, 1 h, 10 min). | M |
| FR-LIV-03 | In-app join via the video provider SDK (WebRTC SFU); audio-only fallback on weak networks. | M |
| FR-LIV-04 | In-class chat, raise hand, polls, screen share and whiteboard (teacher). | S |
| FR-LIV-05 | Automatic attendance (join/leave times). | M |
| FR-LIV-06 | **All sessions involving minors are recorded** and kept for [90] days for safety; recordings are available to enrolled students per policy. | M |
| FR-LIV-07 | Free demo classes and paid classes; entitlement checked at join. | M |
| FR-LIV-08 | Post-class rating and feedback. | M |

### 3.9 Teacher marketplace (TCH)
| ID | Requirement | Pri |
|---|---|---|
| FR-TCH-01 | Teacher onboarding: personal details, photo, bio, qualifications (degree, B.Ed/TET/NET with document upload), experience, subjects × levels × boards, languages, demo video. | M |
| FR-TCH-02 | KYC (PAN, bank account/UPI via the payout provider); admin verification workflow (PENDING → VERIFIED / REJECTED), with a "Verified" badge. | M |
| FR-TCH-03 | **Availability**: recurring weekly slots, date exceptions, buffer time, max sessions per day, time zone. | M |
| FR-TCH-04 | **Pricing**: per-session price by duration, packages (e.g. 8 sessions), free trial toggle. | M |
| FR-TCH-05 | **Search & filter**: subject, class/level, board, language, price range, rating, availability (today/this week), gender preference (optional). | M |
| FR-TCH-06 | Teacher profile page: qualifications, rating, reviews, sessions taught, next available slots. | M |
| FR-TCH-07 | **Booking**: pick slot → confirm → pay → booking CONFIRMED; slot locked atomically (no double booking). | M |
| FR-TCH-08 | Reschedule/cancel per policy (e.g. free > 24 h, partial refund < 24 h, teacher no-show = full refund + penalty). | M |
| FR-TCH-09 | Earnings ledger; platform commission; weekly payouts via Razorpay Route; downloadable statements. | M |
| FR-TCH-10 | Ratings & reviews (only by students who attended), moderation, response by teacher. | M |
| FR-TCH-11 | Contact details are never exchanged directly; chat is in-app and moderated. | M |
| FR-TCH-12 | Teacher dashboard: upcoming sessions, requests, earnings, rating trend. | M |

### 3.10 Knowledge feed (NEWS / CA / GK / BLOG)
| ID | Requirement | Pri |
|---|---|---|
| FR-NEWS-01 | Newspaper section with tabs: World, India, Kerala (district filter), Education, Sports, Science/Tech. | M |
| FR-NEWS-02 | Items are ingested from licensed feeds/APIs; shown as headline + summary (≤60 words) + source + link; editors can pin, edit summaries, and write original summaries. | M |
| FR-NEWS-03 | "Education news highlights" carousel on home (exam results, admissions, scholarships). | M |
| FR-CA-01 | Current affairs: daily posts (en/ml) by category, tagged to exams; monthly compilation PDF. | M |
| FR-CA-02 | Daily CA quiz (auto-built from CA posts' questions); weekly CA test. | M |
| FR-GK-01 | GK bank by category; fact of the day; GK quizzes; bookmark facts. | M |
| FR-BLOG-01 | Blogs by staff and verified teachers; categories, tags, cover image, reading time. | M |
| FR-BLOG-02 | **Likes** (one per user), **comments** with one level of replies, comment likes, report, delete own. | M |
| FR-BLOG-03 | Moderation: profanity filter, auto-hide after N reports, moderator queue, comments disabled for minors' public visibility settings as configured. | M |
| FR-BLOG-04 | Share to WhatsApp and social; SEO pages on the public website. | S |

### 3.11 Personal learning space (ME)
| ID | Requirement | Pri |
|---|---|---|
| FR-ME-01 | **Favourites**: save notes, materials, questions, PYQs, blogs, CA, teachers, courses; user folders; offline access for saved notes. | M |
| FR-ME-02 | **Study planner**: goals (exam/date), weekly timetable, tasks linked to content, auto-generated plan from syllabus + exam date + hours/day; mark done; carry-over of missed tasks. | M |
| FR-ME-03 | **Reports**: study time, content completed, quiz accuracy trend, topic strength heatmap, rank trend, weekly summary; exportable PDF; shared with the linked parent. | M |
| FR-ME-04 | **Reminders**: study reminders, exam reminders, class reminders, custom reminders. | M |
| FR-ME-05 | Downloads manager. | S |

### 3.12 AI assistant (AI)
| ID | Requirement | Pri |
|---|---|---|
| FR-AI-01 | Chat in Malayalam/English with conversation history. | S |
| FR-AI-02 | Retrieval-augmented answers grounded in Sargow content (notes, questions, CA), citing the sources used. | S |
| FR-AI-03 | **Snap & solve**: image input → recognise the question → explanation. | S |
| FR-AI-04 | Context actions: "Explain this", "Give me 5 practice questions", "Summarise this chapter", "Make a study plan". | S |
| FR-AI-05 | Guardrails: age-appropriate system policy, refuse off-topic/unsafe requests, no full solutions to active graded assignments/contests, PII redaction in logs. | M (when AI ships) |
| FR-AI-06 | Quotas per plan (e.g. free: [5]/day; premium: [100]/day); per-user token accounting. | M (when AI ships) |
| FR-AI-07 | Feedback (👍/👎, report) feeds quality review. | S |
| FR-AI-08 | Authoring assist (admin): draft questions/notes from a chapter; output always enters DRAFT for human review. | S |

### 3.13 Profile, settings, subscription (PRF / SUB)
| ID | Requirement | Pri |
|---|---|---|
| FR-PRF-01 | Profile: name, photo/avatar, nickname, DOB, level/class/board/medium, goals, institution, linked parent/children. | M |
| FR-PRF-02 | Settings: language, theme, notification categories and quiet hours, data saver, video quality, download location, privacy (leaderboard visibility), sessions/devices, delete account, help & support, legal. | M |
| FR-SUB-01 | Plans: Free, Class/Track Pass, Exam Pass, All Access, Family; monthly/annual; trial. | M |
| FR-SUB-02 | Checkout (UPI, cards, net banking, wallets) via Razorpay, or Play Billing where policy requires; coupons; referral credits; GST invoice. | M |
| FR-SUB-03 | Manage: current plan, renewal date, auto-renew toggle, upgrade/downgrade (proration), cancel, invoices. | M |
| FR-SUB-04 | Entitlements computed server-side from subscriptions, one-time purchases (courses, coaching), and **org licences** (an institution's students get premium on linked tracks). | M |

### 3.14 Institution CRM: web portal only (ORG)
| ID | Requirement | Pri |
|---|---|---|
| FR-ORG-01 | Org onboarding: profile, logo, branches, academic years, subscription plan; owner invited by email. | M |
| FR-ORG-02 | Staff roles: owner, admin, branch manager, counsellor, accountant, teacher; fine-grained permissions. | M |
| FR-ORG-03 | **Leads/enquiries**: capture (manual, web form, QR, WhatsApp click-to-chat, import CSV), source tracking, pipeline (New → Contacted → Follow-up → Visit → Demo class → Admitted / Lost), assignment, follow-up reminders, activity log (calls, notes, messages). | M |
| FR-ORG-04 | **Admission**: convert a lead into student + parent accounts, batch enrolment, fee plan; send app invite (SMS/WhatsApp). | M |
| FR-ORG-05 | Courses, batches, subjects, teacher assignment; batches linked to platform tracks (e.g. "Class 10 – SCERT – EN"). | M |
| FR-ORG-06 | Timetable, attendance (staff marks in the app; portal reports), leave requests. | M |
| FR-ORG-07 | Assignments, exams (online via the quiz engine or offline mark entry), results, report cards (PDF). | M |
| FR-ORG-08 | Fees: plans, instalments, discounts/scholarships, online payment links, receipts, dues list, automated reminders, refunds, collections report. | M |
| FR-ORG-09 | Communication: announcements to org/branch/batch/students/parents via app push, SMS, WhatsApp templates; message log. | M |
| FR-ORG-10 | Content: assign platform notes/quizzes to batches; upload private org content (visible only to that org). | M |
| FR-ORG-11 | Dashboards: enquiries funnel, admissions, attendance %, fee collection vs dues, performance by batch; CSV/PDF export. | M |
| FR-ORG-12 | Branding: logo/colours shown in the app for the org's students; custom subdomain for the enquiry page. | S |
| FR-ORG-13 | Data isolation: every tenant query is scoped to `organizationId` (and branch scope); cross-tenant access returns 404. | M |
| FR-ORG-14 | Audit log of all admin actions. | M |

### 3.15 Parent features (PAR)
| ID | Requirement | Pri |
|---|---|---|
| FR-PAR-01 | Link children (invite code from the child's account or the institution). | M |
| FR-PAR-02 | Child dashboard: study time, progress, reports, attendance, upcoming classes/tests, fees due. | M |
| FR-PAR-03 | Pay institution fees and marketplace bookings for the child. | M |
| FR-PAR-04 | Controls: screen-time limit, allowed sections, AI chat on/off, comment visibility. | S |
| FR-PAR-05 | Weekly digest via push/WhatsApp/email. | S |

### 3.16 Notifications (NTF)
| ID | Requirement | Pri |
|---|---|---|
| FR-NTF-01 | Channels: in-app inbox, push (FCM), SMS, WhatsApp, email; per-category user preferences and quiet hours. | M |
| FR-NTF-02 | Templates with localisation and variables; delivery status tracking; retries; invalid-token cleanup. | M |
| FR-NTF-03 | Scheduled and event-driven notifications via queues (reminders, bookings, results, fee dues, streaks). | M |

### 3.17 Platform administration (ADM)
| ID | Requirement | Pri |
|---|---|---|
| FR-ADM-01 | Taxonomy management: levels, boards, tracks, subjects, chapters; bulk CSV import/export. | M |
| FR-ADM-02 | Content studio: notes editor, question editor, bulk question import, PYQ paper builder, course builder; review/approval queues; version history. | M |
| FR-ADM-03 | News/CA/GK publishing desk; feed ingestion monitoring. | M |
| FR-ADM-04 | Teacher verification queue; marketplace dispute resolution; refunds. | M |
| FR-ADM-05 | Moderation queue (blogs, comments, forum, reviews, AI reports). | M |
| FR-ADM-06 | Plans, pricing, coupons, campaigns, banners, feature flags. | M |
| FR-ADM-07 | Users & roles, institution management, support tickets, audit log viewer. | M |
| FR-ADM-08 | Analytics dashboards (acquisition, engagement, revenue, content performance). | S |
| FR-ADM-09 | **Answer-key review queue**: AI or learner disagreements with an answer key are reviewed internally; a correction is shown to learners only after a teacher confirms it. | S |

### 3.18 Community: doubt forum (COM), phase R3
| ID | Requirement | Pri |
|---|---|---|
| FR-COM-01 | Post a doubt (text/image) tagged to track/subject/chapter; answers by peers and teachers; teacher-verified answer badge; upvotes. | C |
| FR-COM-02 | Moderation and minor-safety rules as in FR-BLOG-03. | C |

---

## 4. External interface requirements

### 4.1 User interfaces
- Material 3 design, bilingual, minimum touch target 48dp, supports system font scaling to 200%.
- Bottom navigation (mobile): **Home · Learn · Practice · Classes · Me**; the Institute tab appears when the user is linked to an org.
- Portal and admin: responsive web, left navigation, data tables with filter/sort/export.

### 4.2 Software interfaces
| System | Purpose | Protocol |
|---|---|---|
| Razorpay (Orders, Subscriptions, Route, Webhooks) | Payments, recurring, teacher payouts | REST + HMAC webhooks |
| Google Play Billing | In-app digital purchases where required | Play Billing Library |
| Firebase Cloud Messaging (HTTP v1) | Push | REST (OAuth service account) |
| Video SFU (LiveKit / 100ms / Agora) | Live classes, recording | SDK + REST + webhooks |
| SMS / WhatsApp (MSG91 / Gupshup / Meta Cloud API) | OTP, reminders, announcements | REST |
| Email (SES / Resend) | Receipts, digests, resets | REST/SMTP |
| LLM API (e.g. Anthropic Claude) + embeddings | AI assistant, authoring assist | REST |
| OCR / vision (LLM vision) | Snap & solve | REST |
| News API / licensed RSS | Newspaper section | REST/RSS |
| Cloudflare R2 + CDN | Media storage and delivery | S3 API |
| Sentry, PostHog | Errors, product analytics | SDK |

### 4.3 Communication interfaces
HTTPS (TLS 1.2+) only; HSTS; WebSocket (WSS) for live contests, chat and notifications; HLS for video.

---

## 5. Non-functional requirements

### 5.1 Performance
| ID | Requirement |
|---|---|
| NFR-PERF-01 | API p95 latency ≤ 300 ms for read endpoints and ≤ 800 ms for writes, at target load. |
| NFR-PERF-02 | App cold start ≤ 3 s on a 2 GB RAM device; screen transitions ≤ 300 ms. |
| NFR-PERF-03 | Live contest: support [10,000] concurrent participants with leaderboard updates ≤ 2 s. |
| NFR-PERF-04 | Video join time ≤ 5 s on 4G; adaptive bitrate; audio-only fallback below 150 kbps. |
| NFR-PERF-05 | Home feed payload ≤ 100 KB; images served via CDN in WebP/AVIF with responsive sizes. |

### 5.2 Scalability & capacity (year-1 planning targets)
| Metric | Target |
|---|---|
| Registered users | [500k] |
| Peak concurrent app users | [25k] |
| Quiz attempts/day | [1M] answers |
| Content items | [200k] questions, [20k] notes/materials |
| Institutions | [500] tenants, [100k] institution students |

Horizontal scaling of stateless API pods; worker pool sized by queue depth; read replica for reports.

### 5.3 Availability & reliability
- 99.5% monthly availability (MVP) → 99.9% (scale).
- RPO ≤ 15 min (PITR backups), RTO ≤ 4 h; quarterly restore drills.
- Graceful degradation: if AI/news/video providers are down, the rest of the app keeps working.
- Idempotent payment and webhook processing; at-least-once job execution with idempotency keys.

### 5.4 Security
| ID | Requirement |
|---|---|
| NFR-SEC-01 | OWASP ASVS L2 controls; OWASP Mobile Top 10 for the app. |
| NFR-SEC-02 | Passwords hashed with bcrypt (cost ≥ 12) or argon2id; OTPs hashed; refresh tokens stored hashed. |
| NFR-SEC-03 | RBAC + tenant isolation on every request; deny by default; IDOR test coverage for every tenant endpoint. |
| NFR-SEC-04 | Web portal: httpOnly secure SameSite cookies for refresh, CSRF protection, strict CSP. |
| NFR-SEC-05 | Encryption in transit (TLS) and at rest (DB, storage); KYC documents in a private bucket with signed short-lived URLs. |
| NFR-SEC-06 | Secrets in a secret manager; no secrets in the repo; production boot refuses placeholder secrets (existing control). |
| NFR-SEC-07 | WAF + rate limits (Redis-backed); bot protection on OTP. |
| NFR-SEC-08 | Audit logs for admin, payment and data-access actions, kept for [1] year. |
| NFR-SEC-09 | Annual third-party penetration test before scale-up. |

### 5.5 Privacy & compliance
- DPDP Act 2023: consent manager records, parental consent for minors, no behavioural tracking/targeted ads for minors, data-principal requests (export/erase) within 30 days, breach notification process, grievance officer.
- Data residency: primary data stored in India.
- Retention: deleted accounts purged after 30 days (financial records kept per tax law, anonymised).

### 5.6 Usability & accessibility
- Malayalam and English throughout (UI + content); Malayalam typography (Noto Sans Malayalam / Manjari).
- WCAG 2.1 AA (web), TalkBack support (app), colour-contrast ≥ 4.5:1.
- Simplified kid mode for KG–LP (large icons, audio prompts, no text input).

### 5.7 Maintainability & quality
- Modular monolith with domain modules; each module owns its tables and exposes services.
- Test coverage: ≥ 70% on domain services; IDOR/permission tests mandatory; E2E smoke for critical flows (login, quiz, payment, booking, live join).
- CI/CD: lint, test, build, migrate, deploy to staging automatically; production via approval.
- API versioning `/api/v1`; breaking changes go to `/v2`.

### 5.8 Observability
Structured JSON logs with request id; metrics (RED per endpoint, queue depth, job failures); tracing (OpenTelemetry); Sentry for crashes; uptime checks; alerting on SLO burn.

### 5.9 Localisation
All strings externalised; content fields `{en, ml}`; date/number formats per locale; adding Hindi/Tamil needs no schema change.

### 5.10 Offline & low bandwidth
Cached home and last-viewed content; download queue; attempt answers queued offline and synced (for practice quizzes; contests require online).

---

## 6. Data requirements (summary)
See `DATABASE_ARCHITECTURE.md` for the full ER model. Key data domains: Identity & Access, Catalogue & Curriculum, Content, Assessment, Engagement & Gamification, Live Classes & Marketplace, Commerce, Knowledge Feed & Community, Institution (Tenant) CRM/ERP, Notifications, AI, Platform/Audit.

---

## 7. Key use cases

### UC-01: Student takes a chapter quiz
**Actor:** Learner · **Pre:** logged in, track selected
1. Learner opens Learn → Class 10 → Physics → Ch 3 → Quiz.
2. System checks entitlement and creates an attempt (server time starts).
3. Learner answers; each answer autosaves.
4. Learner submits (or time expires → auto-submit).
5. System scores on the server, updates progress/XP/streak, and queues a leaderboard update.
6. System shows the result + solutions.
**Alt:** network lost → answers queued, resume on reconnect; attempt expired → auto-submitted with saved answers.

### UC-02: Student books an independent teacher
1. Learner searches "Physics · Plus Two · Malayalam" and filters by rating and availability.
2. Opens a teacher profile, picks a slot, chooses single session or package.
3. System places a **temporary hold** (10 min) on the slot and creates a payment order.
4. Learner pays (UPI). The webhook confirms → booking CONFIRMED → both get notified; calendar invite.
5. Reminders at 24 h / 1 h / 10 min. At start time, both join the in-app video room (recorded if the learner is a minor).
6. After the session: attendance captured, rating prompt, teacher earnings credited (minus commission), payout in the next cycle.
**Alt:** payment fails → hold released; teacher cancels → full refund + reschedule offer; no-show policies per FR-TCH-08.

### UC-03: Institution converts an enquiry into an admission (web portal)
1. Counsellor adds an enquiry (or it arrives from the web form/QR).
2. The system assigns it and schedules a follow-up reminder.
3. Counsellor logs calls and moves it through the pipeline; books a demo class.
4. Counsellor clicks **Admit** → selects batch + fee plan → the system creates student and parent users (or links existing ones), enrolment and fee instalments, and sends app invites.
5. Parent installs the app, sees the child's batch, timetable and fee dues, and pays online.

### UC-04: Aspirant gets exam reminders
1. Aspirant follows "Kerala PSC – LDC".
2. Admin publishes a notification with key dates.
3. Scheduler creates reminder jobs at the configured offsets; the user receives push/WhatsApp.

### UC-05: Learner asks Mithru AI
1. Learner opens a chapter note → taps "Ask Mithru" → types in Malayalam (or snaps a photo).
2. System checks quota and safety, retrieves relevant chunks (pgvector), calls the LLM with a grounded prompt, and streams the answer with source links.
3. Learner rates the answer; a 👎 goes to review.

### UC-06: Parent monitors a child
Parent opens the app → switches to the child context → sees the weekly report, attendance and fees → sets screen-time limits → pays the instalment.

---

## 8. Acceptance criteria (MVP release gate)
1. All **M** requirements implemented with passing automated tests; IDOR suites green.
2. Critical-flow E2E tests pass on staging (signup with OTP, onboarding, chapter → notes → quiz → result, subscription purchase, teacher booking + live join, institution enquiry → admission → fee payment, parent view).
3. Performance tests meet NFR-PERF-01/02 at 2× the expected launch load.
4. Security: no open High/Critical findings from SAST/DAST/dependency scan; pen-test findings triaged.
5. DPDP checklist complete; privacy policy, terms and account deletion live; Play data-safety form complete.
6. Content: launch scope (BRD R1) fully published and reviewed.
7. Crash-free sessions ≥ 99.5% in closed beta for 2 weeks.

---

## 9. Traceability (BRD → SRS)
| BRD | SRS sections |
|---|---|
| BR-01, BR-02 | 3.2 CAT, 3.3 CNT |
| BR-03 | 5.6, 5.9 |
| BR-04 | 3.6 EXM, 3.4 ASM |
| BR-05 | 3.7 CRS |
| BR-06 | 3.8 LIV |
| BR-07 | 3.9 TCH |
| BR-08, BR-09 | 3.10 NEWS/CA/GK/BLOG |
| BR-10 | 3.4 ASM, 3.5 LDR |
| BR-11 | 3.11 ME |
| BR-12 | 3.12 AI |
| BR-13 | 3.13 PRF/SUB |
| BR-14 | 3.14 ORG, FR-AUTH-08 |
| BR-15 | 3.15 PAR |
| BR-16 | 3.17 ADM |
| BR-17 | 3.13 SUB, 3.9 TCH-09, 3.14 ORG-08 |
| BR-18 | FR-AUTH-05/06, FR-LDR-03, 5.5 |
| BR-19 | 5.1, 5.10 |
| BR-20 | 3.16 NTF |
