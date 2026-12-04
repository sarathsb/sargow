# Business Requirements Document (BRD)
## Sargow: "Your Learning Friend, from KG to PG"

| Field | Value |
|---|---|
| Document | Business Requirements Document |
| Version | 1.0 (Draft for review) |
| Date | 2026-11-04 |
| Owner | Founder, Sargow |
| Prepared by | Solution Architecture (Claude) |
| Related | `SRS.md`, `../architecture/SYSTEM_ARCHITECTURE.md`, `../architecture/DATABASE_ARCHITECTURE.md`, pitch deck |
| Status | Draft: needs founder sign-off on §12 (open decisions) |

---

## 1. Executive summary

Sargow is a **single, mobile-first learning super-app** for Kerala first, then India. It brings together:

1. **Academic learning from KG to PG**: class-wise subjects, notes, study materials, textbook PDFs, previous-year questions (PYQ), quizzes and online teacher classes.
2. **Competitive exam preparation**: Kerala PSC, SSC, Banking, Railways, UPSC, entrance exams, with coaching programs, mock tests and exam reminders.
3. **Skill and language courses**: English grammar, spoken English, German and other languages, plus career skills.
4. **A live learning marketplace**: verified independent teachers list their qualifications and availability, and students book and attend online classes.
5. **Daily knowledge**: newspaper digest (world, national, local, education), current affairs, general knowledge, and blogs with comments and likes.
6. **Engagement and personalisation**: online quizzes with leaderboards, study planner and reports, favourites, reminders, and an AI study assistant.
7. **Institution CRM** (web-only): coaching centres, tuition centres and schools manage enquiries, admissions, students, batches, attendance, fees and communication, and get Sargow content for their students.

Revenue comes from **student subscriptions**, **marketplace commission on teacher classes**, **course/coaching sales**, and **institution SaaS licences**.

---

## 2. Background and problem statement

| Stakeholder | Problem today |
|---|---|
| **School students (KG–12)** | Notes, PYQs, textbook PDFs and practice are scattered across WhatsApp groups, YouTube and paid guidebooks. Very little is in Malayalam. There's no single place to track progress. |
| **College students (UG/PG)** | University-specific notes and question papers are hard to find. Exam prep is ad hoc. |
| **Competitive aspirants** | They need several paid apps (PSC, bank, SSC), plus separate current-affairs and GK sources. Reminders for notifications and deadlines get missed. |
| **Parents** | They can't see what their child studies, how they perform, or what their tuition centre is doing. Finding a trustworthy home or online tutor is hard. |
| **Independent teachers** | They have no low-cost way to get students, schedule classes, collect fees and build a reputation. |
| **Institutions (coaching / tuition / schools)** | They run enquiries on paper and Excel, chase fees over phone and WhatsApp, and have no student-facing app or content library of their own. |
| **Language / skill learners** | Spoken English and foreign-language courses (e.g. German for nursing and jobs abroad, which is in high demand in Kerala) are expensive and offline. |

**Opportunity:** one trusted, bilingual (Malayalam + English) platform that serves the learner across their whole life (KG → school → college → job exams → skills) and earns from several streams on top of one content and technology base.

---

## 3. Vision, mission, objectives

**Vision:** Every learner in Kerala, and later in India, has a lifelong learning friend ("Sargow") in their pocket.

**Mission:** Give quality, affordable, bilingual learning content, live teachers and smart practice to every student, from KG to PG and on to their career exam, and give institutions the tools to run and grow.

### 3.1 Business objectives (SMART)
| # | Objective | Target | By |
|---|---|---|---|
| BO-1 | Launch MVP on Android (Kerala) | Live on Play Store | Month 4 |
| BO-2 | Learner acquisition | [__] registered learners, [__] MAU | Month 12 |
| BO-3 | Retention | D30 retention ≥ 20% | Month 9 |
| BO-4 | Paid conversion | 3–5% of MAU on a paid plan | Month 12 |
| BO-5 | Marketplace | [__] verified teachers, [__] classes/month | Month 12 |
| BO-6 | Institution SaaS | [__] paying institutions | Month 12 |
| BO-7 | Content coverage | Class 8–12 Kerala syllabus + PSC complete | Month 6 |
| BO-8 | Unit economics | CAC payback < 6 months | Month 18 |

> Bracketed `[__]` values are for the founder to set once a budget and go-to-market plan are fixed.

---

## 4. Scope

### 4.1 In scope (product modules)

#### M1: Home & discovery
- Home page with **education-level categories**:
  - **KG**: LKG, UKG
  - **LP (Lower Primary)**: Class 1, 2, 3, 4
  - **UP (Upper Primary)**: Class 5, 6, 7
  - **HS (High School)**: Class 8, 9, 10
  - **HSS (Higher Secondary)**: Plus One, Plus Two (Science / Commerce / Humanities streams)
  - **VHSE**: Vocational Higher Secondary (optional, phase 2)
  - **UG**: B.A., B.Sc., B.Com., BBA, BCA, B.Tech, etc. (by university and semester)
  - **PG**: M.A., M.Sc., M.Com., MBA, MCA, etc.
  - **Competitive Exams**: Kerala PSC, SSC, Banking, Railways, UPSC, Defence, State/Central TET, KEAM/NEET/JEE
  - **Skill & Language**: English grammar, spoken English, German, Arabic, Hindi, Japanese, IELTS/OET, computer skills
- Personalised home: "Continue learning", today's quiz, upcoming classes, reminders, news highlights, current affairs of the day.
- Global search across content, teachers, courses and news.

#### M2: Academic learning (per class → subject → chapter)
Every class has the right subjects for its **board** (Kerala SCERT, CBSE, ICSE; universities for UG/PG) and **medium** (Malayalam / English). Each subject and chapter offers:
- **Notes** (bilingual, rich text, diagrams, formulas)
- **Study materials** (PDF, mind maps, formula sheets, worksheets)
- **Textbook PDFs** (links to official free textbooks; see the copyright rules in §10)
- **Previous-year question papers** and chapter-wise PYQs with solutions
- **Quizzes** and chapter tests
- **Online teacher classes** (live and recorded)
- **Video lessons** (recorded)

#### M3: Competitive exams & coaching
- Exam catalogue with syllabus, pattern, eligibility, and notifications/updates.
- **PSC / SSC coaching programs**: structured batches with a live/recorded class schedule, study plan, weekly tests and doubt sessions.
- Topic-wise practice, full mock tests in the real pattern (negative marking, sectional timers), PYQ papers, rank prediction.
- **Exam reminders**: notification date, application last date, admit card, exam date, result.

#### M4: Skill & language courses
- Structured courses (modules → lessons → exercises) for **English grammar**, **spoken English**, **German (A1–B2)** and others.
- Speaking practice (record and compare; AI pronunciation feedback in a later phase), vocabulary flashcards, certificates on completion.

#### M5: Online classes
- **Live classes** (one-to-many webinars, batch classes) and **recordings**.
- Class calendar, join from the app, in-class chat and Q&A, attendance, recording playback.
- Free demo classes and paid classes.

#### M6: Teacher marketplace (independent online teachers)
- Teacher onboarding: profile, **qualifications**, experience, subjects/classes taught, languages, demo video, **KYC and verification**.
- **Availability calendar** (weekly slots, exceptions/leave), pricing per session or package.
- Students **search and filter** (subject, class, language, price, rating), view profiles, **book and schedule** 1:1 or small-group classes, pay online.
- Session reminders, rescheduling and cancellation policy, ratings and reviews, teacher earnings and payouts.

#### M7: Knowledge feed
- **Newspaper section**: world, national, Kerala/local (district-wise), and **education news highlights**, each as headline + summary + source link, from licensed sources.
- **Current affairs**: daily (Malayalam + English), monthly PDF compilation, daily CA quiz.
- **General knowledge**: categorised GK bank (Kerala, India, World, Science, Sports...) with "fact of the day" and GK quizzes.
- **Blogs**: articles by the Sargow team and verified teachers, with **comments, likes**, shares and moderation.

#### M8: Quizzes & leaderboards
- Daily quiz, topic quizzes, **live quiz contests** (scheduled, everyone starts together), quiz battles (1v1).
- **Leaderboards**: daily / weekly / monthly / all-time; scoped by class, exam, district, institution and batch.
- XP, badges, streaks, levels.

#### M9: Personal learning space
- **Favourites**: save notes, materials, questions, blogs, teachers and courses into folders.
- **Study planner**: goals, a daily timetable, an auto-generated plan for an exam date, a checklist.
- **Reports**: time spent, chapters completed, quiz accuracy, strong/weak topics, rank trend, weekly report (also to the parent).
- Downloads (offline content).

#### M10: AI assistant ("Mithru AI")
- Chatbot in Malayalam and English for doubt solving, concept explanations and study tips.
- **Snap & solve**: photograph a question and get a step-by-step explanation.
- Answers grounded in Sargow content (notes, question bank), with cited sources.
- Personalised suggestions ("you are weak in Trigonometry — try this 10-question set").
- Safety: age-appropriate answers, no completing graded assignments for the student, usage limits by plan.

#### M11: Profile, settings & subscription
- Profile (education level, class, board, medium, exam goals, institution), avatar, linked parent/child accounts.
- App settings: language, theme (light/dark), notification preferences, download quality, data saver, privacy, logout from all devices, delete account.
- **Subscription**: plans, current plan, renewal, invoices, coupons, referral credits, family plan.

#### M12: Institution CRM (web-only portal)
- **Institutions sign in only through the web portal** (no institution-admin login in the mobile app). Their students, parents and teachers use the mobile app.
- Lead/enquiry management (capture, pipeline, follow-ups, conversion), admissions.
- Students, batches, courses, teachers/staff, parents.
- Attendance, timetable, assignments, exams/results, fees (plans, instalments, online payment, receipts, dues follow-up).
- Announcements and notifications (app push, SMS/WhatsApp).
- Content: assign Sargow content and upload the institution's own private notes.
- Reports and dashboards; branch management; role-based staff access.
- Branding (logo and colours inside the app for their students).

#### M13: Parent experience (inside the mobile app)
- Link one or more children; view progress, reports, attendance, fees and announcements; manage child accounts for KG–LP; book tutors for the child; pay fees.

#### M14: Platform administration (web)
- Content management (taxonomy, notes, questions, PYQs, courses), review/approval workflow, news and CA publishing, blog moderation, teacher verification, subscription/pricing management, coupons and campaigns, support tickets, analytics, audit logs, feature flags.

### 4.2 Additional features proposed by the architect (value-add)

| # | Feature | Why it helps the business |
|---|---|---|
| A1 | **Doubt forum / community Q&A** (moderated, teacher-verified answers) | User-generated content at scale; SEO; retention |
| A2 | **Spaced-repetition revision** ("Revise mistakes", flashcards) | Proven learning gains; daily reason to open the app |
| A3 | **Adaptive practice** (difficulty adjusts to ability) | Better outcomes, which drives word of mouth |
| A4 | **Offline / low-data mode** | Rural Kerala, budget phones |
| A5 | **Audio notes / read aloud** (Malayalam TTS) | Accessibility; learning on the bus |
| A6 | **Career guidance after 10th/12th/UG** (stream selection, courses, colleges, scholarships) | High parent interest; sponsorship revenue |
| A7 | **Scholarship & exam notification tracker** | Strong acquisition hook |
| A8 | **Certificates** (course completion, contest winners), shareable | Virality, perceived value |
| A9 | **Referral & rewards wallet** | Low-cost acquisition |
| A10 | **WhatsApp channel integration** (daily question, CA, reminders, OTP) | Very high WhatsApp usage in Kerala |
| A11 | **Shareable result/rank cards** | Free social marketing |
| A12 | **Teacher content marketplace**: teachers sell notes and courses | Content supply without in-house cost |
| A13 | **Institution white-label**: branded experience for an institute's students | Higher SaaS pricing |
| A14 | **Homework help** (photo upload → teacher or AI) | Daily use by school students |
| A15 | **Parent weekly digest** (WhatsApp/email) | Keeps paying parents engaged |
| A16 | **Mentorship programs** (toppers/rank holders mentor aspirants) | Trust, premium tier |
| A17 | **Mock interview / speaking AI** for spoken English and job interviews | Premium upsell |
| A18 | **Public SEO website** (notes previews, PYQs, CA, blogs) | Organic acquisition |
| A19 | **Gamified leagues** (bronze → diamond weekly leagues) | Engagement |
| A20 | **Accessibility** (large text, screen reader, dyslexia-friendly font) | Inclusiveness; CSR/government partnerships |

### 4.3 Out of scope (v1)
- iOS app (planned for v1.5), desktop apps.
- A school ERP for full government-school administration (transport, payroll, hostel, library).
- Hardware (tablets/SD cards).
- Hosting copyrighted third-party textbooks or guidebooks.
- Non-Kerala state boards (phase 3+).

---

## 5. Stakeholders & user personas

| Persona | Description | Key goals | Channel |
|---|---|---|---|
| **Ammu, 8, Class 3** (via parent) | Kerala-syllabus Malayalam medium | Fun practice, stories, rhymes, worksheets | Mobile (parent-managed) |
| **Arjun, 15, Class 10** | SSLC student, English medium | Notes, PYQs, chapter tests, A+ in all subjects | Mobile |
| **Fathima, 17, Plus Two Science** | KEAM aspirant | Concept classes, PYQs, mock tests, doubt solving | Mobile |
| **Rahul, 20, B.Com Sem 4** | University student | Semester notes, university question papers | Mobile, web |
| **Sreeja, 27, PSC aspirant** | Graduate, preparing for LDC/Degree-level | Daily quiz, CA, GK, mocks, coaching batch, exam reminders | Mobile |
| **Nisha, 24, nurse** | Learning German for a job in Germany | Structured A1–B2 course, speaking practice, live tutor | Mobile |
| **Mr. Joseph, 45, parent** | Two children (Class 4, Class 9) | Monitor progress, find a home tutor, pay fees | Mobile |
| **Anitha, 32, independent teacher** | M.Sc. Physics, B.Ed | Get students, schedule, get paid, build a reputation | Mobile + web |
| **Brilliant Coaching Centre (owner)** | 3 branches, 800 students | Enquiry → admission, fees, attendance, parent communication | **Web only** |
| **Content author / reviewer** | Teacher-employee or freelancer | Create and review notes/questions | Web (admin) |
| **Platform admin** | Sargow operations | Moderation, verification, pricing, analytics | Web (admin) |

---

## 6. Business process overview (to-be)

### 6.1 Learner journey
```
Install → choose language → choose role (Student / Parent / Teacher / Aspirant)
→ choose level & class (or exam / course) → personalised home
→ learn (notes, videos) → practise (quiz, PYQ) → track (reports, planner)
→ engage (leaderboard, contests, streaks) → upgrade (subscription / book teacher / join coaching)
```

### 6.2 Teacher marketplace journey
```
Teacher signs up → profile + qualifications + KYC → admin verification
→ sets availability & pricing → listed in search
→ student books slot → pays → reminder → live session (in-app video)
→ rating/review → earnings credited → weekly payout (minus commission)
```

### 6.3 Institution journey (web-only)
```
Institution requests demo → onboarded (organization, branches) → subscription
→ captures enquiries → follow-ups → admission (student + parent accounts, batch, fee plan)
→ daily ops: attendance, classes, assignments, tests, fee collection, announcements
→ students/parents use the mobile app → institution reviews dashboards
```

### 6.4 Content operations
```
Author drafts (notes / questions / PYQ / course) → reviewer checks → approve → publish
→ learners report errors → author fixes → re-publish (versioned)
```

---

## 7. Revenue model

| Stream | Model | Example pricing (to be validated) |
|---|---|---|
| **Learner subscription** | Freemium; paid plans per level/class or "All access" | Free · Class Pass ₹[__]/yr · Exam Pass ₹[__]/yr · All Access ₹[__]/yr |
| **Coaching programs** (PSC/SSC etc.) | One-time course fee per batch | ₹[__] per program |
| **Skill & language courses** | Per course or bundled | ₹[__] per level |
| **Teacher marketplace** | Commission on each booked class | [15–25]% platform fee |
| **Institution SaaS** | Per active student per month, tiered | ₹[__]/student/month, minimum ₹[__] |
| **Teacher pro plan** | Featured listing, lower commission, analytics | ₹[__]/month |
| **Sponsorships & partnerships** | Scholarships, colleges (career section), clearly labelled | Case by case |
| **Ads** (free tier, **adults only**) | Non-intrusive; **none for users under 18** | — |

Users under 18 never see targeted ads, as DPDP requires (see §10).

---

## 8. Success metrics (KPIs)

| Area | KPI |
|---|---|
| Acquisition | Installs, sign-ups, CAC by channel, referral share |
| Activation | % completing onboarding, % finishing first quiz within 24 h |
| Engagement | DAU/MAU, minutes per day, quizzes per user per week, streak length |
| Retention | D1 / D7 / D30 retention by level |
| Learning outcome | Accuracy improvement over 30 days, chapters completed |
| Monetisation | Free→paid conversion, ARPU, LTV, churn, marketplace GMV, take rate |
| Marketplace health | Teacher utilisation %, booking completion rate, average rating, refund rate |
| Institution | # institutions, students on the platform per institution, fee collected online, NPS |
| Quality | Content error-report rate, crash-free sessions ≥ 99.5%, API p95 latency |

---

## 9. High-level business requirements

| ID | Requirement | Priority |
|---|---|---|
| BR-01 | Learners can browse education categories (KG → PG, Competitive, Skills) from the home page. | Must |
| BR-02 | Each class shows board- and medium-appropriate subjects with notes, materials, textbook links, PYQs, quizzes and classes. | Must |
| BR-03 | All learner-facing content and UI are available in Malayalam and English. | Must |
| BR-04 | Competitive exam section with mock tests, PYQs, coaching programs and exam reminders. | Must |
| BR-05 | Skill and language courses with structured lessons and completion certificates. | Should |
| BR-06 | Online live classes with scheduling, joining, recording and attendance. | Must |
| BR-07 | Independent teachers can list qualifications and availability; students can book and pay. | Must |
| BR-08 | Newspaper, current affairs and GK sections updated daily. | Must |
| BR-09 | Blogs with comments and likes, moderated. | Should |
| BR-10 | Online quizzes with leaderboards at several scopes. | Must |
| BR-11 | Favourites, study planner and progress reports. | Must |
| BR-12 | AI chatbot for doubt solving in Malayalam and English. | Should (v1.1) |
| BR-13 | Profile, settings and subscription management in the app. | Must |
| BR-14 | Institution CRM available **only via web**; covers enquiry → admission → operations → fees → reports. | Must |
| BR-15 | Parents can monitor children and pay fees. | Must |
| BR-16 | Platform admins can manage content with a review workflow, verify teachers, and moderate. | Must |
| BR-17 | Payments via UPI/cards/net banking; teacher payouts. | Must |
| BR-18 | Children's data handled under the DPDP Act 2023 (parental consent, no tracking or targeted ads). | Must |
| BR-19 | Works on low-end Android phones and poor networks; offline downloads. | Must |
| BR-20 | Push, SMS and WhatsApp notifications for reminders and announcements. | Must |

Detailed functional and non-functional requirements are in `SRS.md`.

---

## 10. Legal, compliance & policy

| Area | Requirement |
|---|---|
| **DPDP Act 2023 (India)** | Anyone under 18 is a child: verifiable parental consent, no behavioural tracking or targeted advertising, purpose limitation, data-principal rights (access, correction, erasure), grievance officer, breach notification. |
| **Google Play policies** | Families policy if targeting under-13s; account deletion in-app and on the web; billing policy for digital goods (Play Billing vs. external payments must be checked per item: subscriptions, courses, live 1:1 tutoring); data safety form. |
| **Payments** | RBI-compliant gateway (Razorpay); marketplace split payouts via Razorpay Route; teacher KYC (PAN, bank); GST invoices; TDS on teacher payouts where applicable. |
| **Copyright** | Original notes and questions only; link to official free textbooks (SCERT/NCERT/KITE) rather than re-host unless licence permits; PYQ reuse checked against the source's terms; news shows **headline + short summary + link** from licensed feeds/APIs, never full articles. |
| **Content safety** | Moderation of blogs, comments, forum and chat; profanity filter; reporting; teacher background verification; child-safe live classes (recorded, no private contact details shared). |
| **Accessibility** | WCAG 2.1 AA target for web; Android accessibility guidelines. |
| **Tax** | GST registration, e-invoicing thresholds. |

---

## 11. Assumptions, constraints, dependencies, risks

### 11.1 Assumptions
- Android-first (most of the target market); iOS follows.
- Kerala SCERT syllabus, Malayalam + English medium first; CBSE next.
- The founder will build a content team (teachers/authors) and a teacher-onboarding team.

### 11.2 Constraints
- Small engineering team (1–3 developers + AI assistance) in year 1.
- Budget-sensitive infrastructure (managed services, pay-as-you-go).

### 11.3 Dependencies
Razorpay, video provider (LiveKit/100ms/Agora), Firebase Cloud Messaging, SMS/WhatsApp provider (MSG91/Gupshup/Meta), email (SES/Resend), LLM provider, news API/licensed feeds, object storage + CDN (Cloudflare R2), Play Console.

### 11.4 Key risks
| Risk | Impact | Likelihood | Mitigation |
|---|---|---|---|
| Scope too wide for the team | High | High | Phased rollout (§13); MVP focus on HS/HSS + PSC + marketplace + CRM pilots |
| Content volume (KG–PG is thousands of chapters) | High | High | Prioritised coverage, teacher marketplace content, AI-assisted drafting with human review |
| Teacher quality / child safety in live classes | High | Medium | KYC, verification, recorded sessions, rating system, reporting, no personal contact exchange |
| Competition from large national players | Medium | High | Malayalam-first, Kerala syllabus depth, institutions + local teachers network |
| Payment policy changes (Play Billing) | Medium | Medium | Early legal review; web checkout for allowed categories |
| News/content copyright claims | Medium | Medium | Licensed feeds, summary + link only, takedown process |
| AI giving wrong answers | Medium | Medium | Grounded in vetted content, citations, "report answer", disclaimers, human escalation |

---

## 12. Open decisions for the founder
1. Brand: confirm "Sargow" spelling and the "Mithru AI" assistant name.
2. Boards at launch: Kerala SCERT only, or + CBSE?
3. Which universities for UG/PG at launch (e.g. Kerala, MG, Calicut, Kannur, KTU)?
4. Price points for each plan (§7).
5. Marketplace commission rate and payout cycle.
6. Video provider (cost vs. quality): LiveKit Cloud, 100ms or Agora.
7. Whether ads appear at all in the free tier for adults.
8. Launch districts for local news and institution pilots.

---

## 13. Release roadmap (business view)

| Release | Timeline | Scope |
|---|---|---|
| **R0: Foundation** | Month 0–1 | Platform hardening, curriculum data model, content studio |
| **R1: MVP** | Month 2–4 | Home categories, HS (8–10) + HSS (+1/+2) content, PSC section, quizzes + leaderboards, CA/GK/news, blogs, favourites, planner/reports, subscription, institution CRM pilot (web), parent view |
| **R2: Live** | Month 5–6 | Online classes (live + recorded), teacher marketplace with booking and payouts, PSC/SSC coaching programs, exam reminders, AI chatbot (beta) |
| **R3: Expand** | Month 7–9 | KG, LP, UP content; spoken English and German courses; live quiz contests; doubt forum; snap & solve; WhatsApp integration; iOS |
| **R4: Scale** | Month 10–12 | UG/PG (selected universities), CBSE, career guidance, teacher content marketplace, white-label for institutions, SEO website |

Practice features added on 4 Dec 2026 (question reporting, past papers with sources, automatic daily quiz, guest play and others) are phased in `docs/superpowers/plans/2026-12-04-practice-features.md`.

---

## 14. Approval

| Role | Name | Signature | Date |
|---|---|---|---|
| Founder / Product owner | [__] | | |
| Technical lead | [__] | | |
| Content lead | [__] | | |
