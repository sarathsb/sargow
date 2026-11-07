# Vidhyamithru: Unified App Plan (School + Competitive Exams + Institute CRM)

> **Superseded (2026-11-04)** by the full specs: `product/BRD.md`, `product/SRS.md`, `architecture/SYSTEM_ARCHITECTURE.md`, `architecture/DATABASE_ARCHITECTURE.md`. This file is kept for history. Its schema ideas are folded into `DATABASE_ARCHITECTURE.md`.

**Date:** 2026-11-03 · **Replaces the sequencing in** `docs/PROJECT_REVIEW_AND_ROADMAP.md` §5. That doc's findings (C1–C5, H1–H8, M1–M10) still apply.

## 1. Product vision

**One app, one login, many roles.**

| Who | What they get |
|---|---|
| **School student (Std 1–10)** | Chapter-wise notes, study materials, chapter quizzes, previous-year questions, progress, class leaderboard |
| **Higher secondary (+1 / +2)** | The same, per stream (Science / Commerce / Humanities), plus public-exam previous-year papers and model papers |
| **Competitive aspirant** | Kerala PSC (later SSC, Banking, RRB, entrance exams): daily quiz, mock tests, PYQ, current affairs |
| **Parent** | Child's progress, attendance, fees, announcements; manages accounts for young children |
| **Teacher** | Attendance, assigns notes/quizzes/homework, grades, sees batch performance |
| **Institute owner/admin** | CRM (enquiries → admissions), students, batches, fees, timetable, reports. Mobile "lite" view, full console on the web admin |

The Flutter app is **already one app**: it has learner tabs and an Institute tab. We keep that and add the **curriculum layer** (Board → Class → Subject → Chapter) and the **CRM layer** (enquiries/admissions).

---

## 2. Key design decision: one content tree for everything

Today the content tree is `ExamCategory → Exam → Subject → Topic`. Every quiz, mock test, study material, question and leaderboard already hangs off it. **Don't build a second tree for schools.** Generalize the one we have:

| Existing model | New meaning (UI label) | School example | Competitive example |
|---|---|---|---|
| `ExamCategory` | **Board / Category** | Kerala State (SCERT), CBSE, ICSE | Kerala PSC, SSC, Banking |
| `Exam` | **Track** ("Class" or "Exam") | Class 10 · Kerala · English medium | Kerala PSC LDC |
| `Subject` | **Subject** | Physics | Indian Polity |
| `Topic` | **Chapter / Topic** | Ch 3: Electromagnetic Induction | Fundamental Rights |

This means quizzes, mocks, materials, bookmarks, progress, search, leaderboards and entitlements **all work for school classes with no new engines**.

### 2.1 Schema changes (Prisma)

```prisma
enum TrackType { SCHOOL  HIGHER_SECONDARY  COMPETITIVE  ENTRANCE  SKILL }
enum Stream    { SCIENCE  COMMERCE  HUMANITIES }

model ExamCategory {            // = Board / Category
  // + kind        TrackType
  // + boardCode   String?      // KERALA_SCERT | CBSE | ICSE | KPSC ...
}

model Exam {                    // = Track (a class or an exam)
  // + trackType   TrackType    @default(COMPETITIVE)
  // + classLevel  Int?         // 1..12 (11 = Plus One, 12 = Plus Two)
  // + stream      Stream?      // only for 11/12
  // + medium      String?      // "ml" | "en"
  // + academicYearLabel String? // syllabus revision, e.g. "2024 revised"
  // code example: KER-SCERT-10-EN, KER-HSE-12-SCI-EN, KPSC-LDC
}

model Topic {                   // = Chapter
  // + chapterNo   Int?
  // + termNo      Int?         // Term 1/2/3 for school
}

// Notes: extend StudyMaterial instead of a new model
enum MaterialType { NOTE PDF VIDEO MINDMAP FORMULA_SHEET SOLUTION PYQ_PAPER MODEL_PAPER }
model StudyMaterial {
  // materialType String → MaterialType
  // + body        Json?        // rich-text blocks (headings, lists, images, LaTeX, tables) per locale
  // + readMinutes Int?
}

// Previous-year & model papers
enum PaperKind { PUBLIC_EXAM MODEL_EXAM TERM_EXAM PSC_EXAM IMPROVEMENT }
model QuestionPaper {
  id String @id @default(uuid()) @db.Uuid
  examId String @db.Uuid          // track
  subjectId String? @db.Uuid
  kind PaperKind
  year Int
  session String?                 // "March", "Sept", "Model"
  title Json
  durationSec Int?
  totalMarks Int?
  pdfAssetId String? @db.Uuid     // scanned original paper
  answerKeyAssetId String? @db.Uuid
  status ContentStatus @default(DRAFT)
  items QuestionPaperItem[]
}
model QuestionPaperItem { paperId, questionId, questionNo String, marks Decimal, section String? }

model Question {
  // + sourceType  String @default("ORIGINAL")  // ORIGINAL | PYQ | TEXTBOOK_EXERCISE | MODEL_PAPER
  // + sourceYear  Int?
  // + marks       Decimal?       // 1/2/3/4/5-mark questions in school exams
  // + modelAnswer Json?          // for descriptive questions
  // + markingScheme Json?        // key points to award marks
}
// QuestionType gains: SHORT_ANSWER, LONG_ANSWER, FILL_BLANK, NUMERIC
```

> **Important:** SSLC and Plus One/Two papers are mostly **descriptive** (1–5 mark written answers), not MCQ. The plan supports three modes:
> 1. **MCQ / numeric / fill-blank:** auto-scored (existing engine)
> 2. **Self-check:** the student writes or thinks an answer, reveals the model answer and marking points, and self-rates it (this feeds revision, not the leaderboard)
> 3. **Teacher-graded:** inside institutes, using the existing Assignment/Submission + grading flow (photo upload of the written answer)

### 2.2 Learner ↔ track enrollment
```prisma
model UserTrack { userId, examId, isPrimary Boolean, medium String?, createdAt  @@unique([userId, examId]) }
```
A user can follow several tracks (e.g. a Plus Two student who also prepares for KEAM, or a parent with two children).

### 2.3 Leaderboard scopes
```prisma
model LeaderboardEntry {
  // + scopeType  String  @default("GLOBAL")  // GLOBAL | DISTRICT | ORG | BATCH
  // + scopeId    String?                     // orgId / batchId / district code
  // examId now means "track"
}
```
Leaderboards: **Class 10 Kerala (all students)**, **my district**, **my institute**, **my batch**, plus weekly/monthly/all-time. The existing scheduler computes them.

### 2.4 Linking institutes to the shared curriculum
- `Course` / `Batch` + `examId` (track) and optional `subjectId`, so a batch "Class 10 A – Maths" points at the global tree.
- `LearningMaterial.subject/topic` (free text today) → `subjectId` / `topicId` foreign keys.
- Teachers can **assign global notes and quizzes** to a batch, and can also upload **their own** (tenant-private) notes into the same chapter. Students see both, labelled "From your teacher" and "Vidhyamithru".

### 2.5 Institute CRM (new)
```prisma
enum LeadStatus { NEW CONTACTED FOLLOW_UP VISIT_SCHEDULED DEMO_CLASS ADMITTED LOST }
model Lead {
  id, organizationId, branchId?, studentName, parentName?, phone, email?,
  classInterested (examId?), source (WALK_IN | PHONE | WHATSAPP | WEBSITE | REFERRAL | CAMPAIGN),
  status LeadStatus, assignedToStaffId?, nextFollowUpAt?, lostReason?, convertedStudentProfileId?
}
model LeadActivity { id, leadId, type (CALL | NOTE | WHATSAPP | SMS | VISIT | STATUS_CHANGE), body, byUserId, createdAt }
```
CRM features: enquiry capture (form + QR code + web link), pipeline board, follow-up reminders (BullMQ), assignment to counsellors, **one-click "Admit"** (creates User + StudentProfile + BatchEnrollment + FeeAssignment), conversion reports, and fee-due follow-up lists.

### 2.6 Children & privacy (must-have, not optional)
India's **DPDP Act 2023** treats everyone **under 18** as a child. That covers every user in Std 1 to Plus Two.
- `User` + `dateOfBirth`, `guardianUserId`, `guardianConsentAt`, `isManagedAccount`.
- Under 18: verifiable parental consent at signup (OTP to the parent's phone), **no targeted ads, no behavioural tracking for marketing**, leaderboards show **nickname + avatar only** (no real name, school or photo).
- Std 1–4: **parent-managed profile**, a simplified kid UI, no chat or open text.
- Account deletion and data export (Play Store requirement too).

---

## 3. App experience (single Flutter app)

### 3.1 Onboarding
1. Language: **മലയാളം / English**
2. "Who are you?" → Student · Parent · Teacher · Institute · Competitive-exam aspirant
3. Student: Board → Class (1–12) → Stream (11/12) → Medium. Aspirant: pick exams.
4. Optional: "Join your institute" by code or QR (existing `DEMO-INST`-style codes).
5. Under 18 → parent phone OTP consent.

### 3.2 Navigation (bottom tabs adapt to role)

| Tab | Student / Aspirant | Parent | Teacher |
|---|---|---|---|
| **Home** | Today: continue chapter, daily quiz, streak, assigned homework, announcements | Children cards: progress, attendance, fees due | Today's classes, attendance to mark, pending grading |
| **Learn** | Track → Subject → Chapter → **Notes · Materials · Quiz · PYQ · Flashcards** | Child's learn view (read-only) | Browse and assign content to batches |
| **Practice** | Chapter tests, PYQ papers, model papers, mock tests, revise mistakes | – | Create a test from the question bank |
| **Institute** (only if a member) | Timetable, attendance, fees, exams, inbox | Same, for the child | Batches, attendance, homework, results; CRM lite (enquiries, follow-ups) |
| **Me** | Progress, leaderboard, bookmarks, downloads, premium, settings | Settings, children | Profile, settings |

There's a **context switcher** at the top: "Me (Class 10)", "Child: Anu (Class 4)", "Institute: ABC Tuition". It reuses the existing org-context mechanism.

### 3.3 Chapter screen (the heart of the app)
```
Class 10 › Physics › Ch 3 Electromagnetic Induction
[ Notes ]  [ Materials ]  [ Quiz ]  [ PYQ ]  [ Flashcards ]
 ├ Notes: rich text, diagrams, formulas (LaTeX), Malayalam/English toggle, offline download
 ├ Materials: PDFs, mind-maps, formula sheet, videos (YouTube unlisted links)
 ├ Quiz: 10/20-question chapter quiz → score → leaderboard XP
 ├ PYQ: questions from this chapter in past SSLC papers (year-tagged), model answers
 └ Progress ring: notes read %, quiz best score, PYQ covered
```

---

## 4. Content strategy (the biggest piece of work)

Std 1 to Plus Two across Kerala Syllabus, two media and three streams adds up to **1,000+ chapters**. That's a content operation, not a coding task. Plan it as its own workstream.

### 4.1 Priority order (by demand and willingness to pay)
1. **Class 10 (SSLC), Kerala syllabus, English + Malayalam medium**
2. **Plus Two:** Science, then Commerce, then Humanities
3. **Plus One:** same streams
4. **Kerala PSC LDC / LGS / Degree-level prelims**
5. **Class 8–9**
6. **Class 5–7**
7. **Class 1–4** (mostly parent-driven; lighter content: activities, worksheets)
8. CBSE Class 10/12 (larger market, more competition)

### 4.2 Per-chapter content kit (definition of "done")
| Item | Target per chapter |
|---|---|
| Notes (original, not copied from the textbook or guides) | 1 note, en + ml |
| MCQ / objective questions | 30+ |
| Descriptive questions with model answers and marking points | 10+ |
| PYQ tagged to the chapter | all available in the last 5–10 years |
| Flashcards / key points | 15–25 |
| Formula sheet / mind-map | where relevant |

Class 10 alone is about 8 subjects × ~10 chapters = **~80 chapter kits**. With 4–5 teacher-authors plus 1 reviewer, budget **6–8 weeks**.

### 4.3 Content studio (admin web)
- Roles: **Author** (teacher), **Reviewer**, **Subject Lead**, **Publisher**. These map onto the existing permissions and the DRAFT→REVIEW→APPROVED→PUBLISHED workflow.
- Rich notes editor with Malayalam input, LaTeX (KaTeX), images and tables, saved as block JSON.
- **Bulk import:** CSV/Excel for taxonomy (classes, subjects, chapters) and questions; a PDF upload for PYQ papers plus an item-by-item tagging screen.
- Author dashboard: chapters assigned, kit completeness %, items waiting for review.
- Later: AI-assisted drafting (questions from a chapter note); a human always approves.

### 4.4 Copyright rules
- Write **original** notes and questions. Don't copy SCERT/NCERT textbook text or private guide books.
- **Link** to official free textbooks (SCERT/KITE portals) instead of re-hosting them.
- Public-exam previous-year papers: use official sources and confirm reuse terms before hosting scans. Re-typed questions with your own solutions are safer.

---

## 5. Monetization (single app, three revenue lines)
1. **Student premium** per track per year (e.g. a "Class 10 Pass" or "Plus Two Science Pass"): unlimited chapter tests, full PYQ solutions, model papers, offline downloads. The free tier keeps notes and a limited set of quizzes, which drives growth.
2. **Competitive exam passes** (PSC LDC Pass, etc.) and mock-test series.
3. **Institute SaaS:** per active student per month. Includes CRM, attendance, fees, timetable and parent app, **plus all Vidhyamithru content for their batches**. That bundle is the differentiator over plain ERP tools.

Institute students can get premium automatically through the institute's plan (an entitlement rule: org membership + active plan → premium on linked tracks).

---

## 6. Phased plan (1 developer + AI assistant; content team in parallel)

### Phase 0: Foundation (week 1)
- Git: first commit, `main` branch, private GitHub repo, CI on Postgres.
- Android release fixes: INTERNET permission, final `applicationId`, signing, ungitignore `gradlew`.
- Gate demo mode out of release builds.
- **Exit:** green CI; a release APK hits a staging API.

### Phase 1: Curriculum data model (weeks 2–3)
- Migrations from §2.1–2.4: TrackType/classLevel/stream/medium, chapters, MaterialType + body, QuestionPaper, new question types, UserTrack, leaderboard scopes, batch↔track links.
- Admin: taxonomy screens relabelled Board / Class / Subject / Chapter; filters by class, medium and stream.
- CSV import for taxonomy plus a **seed of the Kerala SCERT Std 1–12 subject/chapter skeleton**.
- API: `GET /tracks`, `/tracks/:id/subjects`, `/subjects/:id/chapters`, `/chapters/:id` (notes, materials, quiz, PYQ counts, my progress).
- Tests: unit specs for the new services, a migration test in CI.
- **Exit:** an admin can create Class 10 → Physics → Ch 1–10 and the API serves it.

### Phase 2: Content studio + notes (weeks 3–5) · *content team starts here*
- Rich notes editor (blocks + Malayalam + KaTeX + images), versioned via `MaterialVersion`.
- Question CSV import, descriptive questions with model answers and marking scheme.
- PYQ paper upload + item tagging; "play paper as test".
- Author/reviewer dashboard with kit completeness per chapter.
- **Exit:** authors produce Class 10 chapter kits without developer help.

### Phase 3: Learner experience in the app (weeks 5–8)
- Onboarding (§3.1) with child-consent flow.
- Learn tab → chapter screen (§3.3): notes renderer (offline cache), materials, chapter quiz, PYQ by chapter, flashcards.
- Practice tab: chapter tests, PYQ/model papers (MCQ auto-scored + descriptive self-check), mock tests, "revise mistakes".
- Leaderboards: class/district/institute/batch scopes, nickname-only for minors.
- Progress per chapter/subject, streaks, XP. **Full Malayalam UI.**
- Remove every remaining demo fallback from these screens.
- **Exit:** closed beta with 100 Class 10 students (via 2–3 friendly schools/tuition centres).

### Phase 4: Institute CRM + teacher/parent in the same app (weeks 8–11)
- CRM: Lead + LeadActivity, pipeline board (admin web), enquiry form/QR, follow-up reminders, **Admit → student + batch + fees**.
- Teacher mode in the app: mark attendance, assign global or own notes/quizzes to a batch, homework with photo submissions, grading, batch analytics.
- Parent mode: multiple children, progress/attendance/fees/announcements, pay fees (Razorpay).
- Institute leaderboard and batch reports; institute-plan entitlements.
- Admin web: split `FeaturePages.tsx`, adopt react-query (review M1/M2).
- **Exit:** 1–3 pilot tuition centres running admissions, attendance and fees on Vidhyamithru.

### Phase 5: Production launch (weeks 11–13)
- Hosting (staging + prod, India region), R2/S3 media + CDN, Redis + worker.
- Razorpay live; Play Billing vs web checkout decision for digital content.
- FCM HTTP v1 + `firebase_messaging` (homework, test reminders, fee dues, streaks).
- OTP (SMS/WhatsApp) and password reset; parent consent OTP.
- Sentry, product analytics (no marketing tracking for minors), backups + restore drill, uptime alerts.
- Privacy policy (DPDP), terms, account deletion, Play Store listing (Malayalam + English; the "Families"/teacher-approved policies apply if you target under-13s).
- **Exit:** public launch for Class 10 + Plus Two + PSC LDC.

### Phase 6: Expand and grow (month 4+)
- More classes per §4.1, CBSE track, entrance exams (KEAM/NEET/JEE basics).
- Weekly live contests, shareable rank cards, referral program, WhatsApp daily question.
- AI: doubt solver grounded in your notes (Malayalam-capable), AI question drafting for authors, personalized revision plans.
- SEO website (Next.js) with public chapter notes previews and PYQ pages.

---

## 7. Timeline at a glance
```
Week:      1   2   3   4   5   6   7   8   9  10  11  12  13
Phase 0    ██
Phase 1        ████████
Phase 2                ████████████
Phase 3                        ████████████████
Phase 4                                    ████████████
Phase 5                                                ████████████
Content          ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ (continuous)
```

## 8. Risks
| Risk | Mitigation |
|---|---|
| Scope is huge (school + PSC + CRM) | Strict launch scope: Class 10 + Plus Two + PSC LDC + CRM for pilots only. Everything else waits for Phase 6. |
| Content production speed | Paid teacher-authors, per-chapter kit checklist, bulk import, AI drafting later |
| Child data / DPDP compliance | Built into Phase 1/3 (consent, nickname leaderboards, no ad tracking) |
| Descriptive answers can't be auto-scored | Self-check mode + teacher grading; MCQ-only items go to the leaderboard |
| Play Store billing rules | Decide in Phase 5. Institute fees (real-world services) can use Razorpay; digital content may need Play Billing. |
| Single developer bottleneck | Keep the modular monolith, reuse the existing engines, avoid new infra |

## 9. Next 5 actions
1. Phase 0: commit to git and fix the Android release blockers.
2. Approve the schema direction in §2 (generalize `Exam` into a Track).
3. Write the Phase 1 migration + taxonomy CSV import + Kerala SCERT chapter skeleton seed.
4. Recruit 4–5 teacher-authors for Class 10 (Physics, Chemistry, Biology, Maths, Social Science, English, Malayalam, Hindi/IT).
5. Line up 2–3 tuition centres as CRM pilots and beta-tester sources.
