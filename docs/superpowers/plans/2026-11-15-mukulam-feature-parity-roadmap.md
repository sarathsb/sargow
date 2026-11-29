# Mukulam Feature Parity — Roadmap Plan

> **For agentic workers:** This is a **roadmap plan** covering several independent subsystems. Do not build from it directly.
> Before starting a phase, write that phase's task-by-task TDD plan (`docs/superpowers/plans/<date>-<phase>.md`) using
> superpowers:writing-plans, then execute it with superpowers:subagent-driven-development or superpowers:executing-plans.

**Goal:** Build every learner and teacher feature that Mukulam (KITE, Govt. of Kerala, https://mukulam.kite.kerala.gov.in)
offers and Sargow lacks, inside Sargow's existing content tree and modules, learner features first.

**Architecture:** Extend the existing modular monolith. No new services. New API modules: `practice`, `ai`, `quests`,
`whiteboard`; extensions to `questions`, `quizzes`/`attempts`, `study-materials`, `lms`, `institute-exams`, `progress`,
`planner`. Mobile gets new screens under `lib/features/<feature>/`. Admin gets new pages under `src/features/<domain>/`.

**Tech Stack:** NestJS 11, Prisma 6, PostgreSQL, BullMQ (AI marking jobs), S3 storage (existing fail-closed service),
Flutter (Riverpod, go_router, Dio), React 19 admin. AI via the Anthropic SDK behind an `AiProvider` interface.

**Spec:** Mukulam public landing page (reviewed 2026-11-15) + `docs/product/SRS.md` (FR-AI-01…08) + CLAUDE.md.

## Global Constraints

- Learners first: phases 1–5 are learner features; teacher/CRM features (phases 6–8) come last and must not reshape learner flows.
- Reuse the content tree: `EducationLevel` → `ExamCategory` (Board) → `Exam` (Track) → `Subject` → `Topic` (Chapter). No parallel taxonomy.
- Scoring, XP, entitlements and AI marking results are computed **server-side only**.
- Learners only see `PUBLISHED` content. New content kinds use the `DRAFT → REVIEW → APPROVED → PUBLISHED → ARCHIVED` lifecycle.
- Localized text is `{ "en": "...", "ml": "..." }`; every new mobile string goes in `app_strings.dart` in en + ml.
- Under-18 users (DPDP): nickname-only on any leaderboard/quest board, no ad tracking, notebook photos and answers are never used for AI training and are retained only as long as the attempt.
- AI and S3 must **fail closed in production**; dev stubs only in dev. No silent fallback to mock data on API failure.
- Every new tenant endpoint gets an IDOR/isolation spec (`common/testing/tenant-idor.harness.ts`).
- DTOs: class-validator, whitelist + forbidNonWhitelisted.
- Before each phase is done: `npm run verify` and `cd apps/mobile && flutter analyze && flutter test`. Update the matching `docs/<domain>.md`.

## Gap Map (Mukulam → Sargow today)

| # | Mukulam feature | Sargow today | Gap | Phase |
|---|---|---|---|---|
| 1 | Videos, lab experiment videos | `StudyMaterial` + `MediaAsset(VIDEO)` exist | Mobile can't open files; no video player; no signed URL endpoint for learners | 1 |
| 2 | Images & diagrams | `MediaAsset(IMAGE)` | No gallery/zoom viewer | 1 |
| 3 | Interactive activities (HTML, GeoGebra) | none | New material type + sandboxed WebView | 1 |
| 4 | Concept maps | none | New material type (image or structured JSON map) | 1 |
| 5 | Topic reviews (downloadable PDF) | PDF materials exist, can't be opened | PDF viewer + download/share | 1 |
| 6 | Targeted / Custom / Snowball / Subject drill practice | Quizzes only; `AttemptType.PRACTICE` unused | `practice` module generating sessions from the question bank | 2 |
| 7 | Mock exam templates (full-length, blueprinted) | `MockTest` with fixed question list | Blueprint-driven mock generation | 2 |
| 8 | XP, levels, milestones | XP adds up, `UserXp.level` never rises | Level curve + milestones | 3 |
| 9 | Goal-oriented daily quests & rewards | none | `quests` module | 3 |
| 10 | Descriptive answers: rich text, maths equations, notebook photo | MCQ-family types only; `AttemptAnswer.selectedKeys` only | New question types + answer fields + photo upload | 4 |
| 11 | Instant AI evaluation of answers | no AI module | `ai` module + async marking job + human override | 4 |
| 12 | AI study plan: diagnose weak topics → quests/learning path → adaptive quizzes | Focus areas (<70%) + manual planner | Plan generator writing `PlannerItem`s + quests | 5 |
| 13 | NEET / JEE / KEAM / CUET tracks | Competitive level exists, no entrance content | Seed tracks + blueprints (content work) | 2 |
| 14 | Exam-day realism: SCERT paper format, cool-off time, full-screen with exit confirmation, question-wise marks | Mock timer only | Cool-off phase, focus mode, per-question marks view | 2 |
| 15 | Single-question assignments with autosave, pending list, subject filter, teacher remarks or AI marking | Institute `Assignment` (free text + file, batch-level) | Question-linked assignments, autosave drafts, AI marking | 6 |
| 16 | Teacher exam builder from question pool + own questions | `ScheduledAssessment` wraps an existing `Quiz` | Paper builder, teacher-authored org questions, mixed marking | 6 |
| 17 | Exam score entry & analytics (offline exams) | none | Marks register + analytics | 7 |
| 18 | Role dashboards (principal / nodal teacher / directorate) | Institute reports exist | Read-only roll-up dashboards | 7 |
| 19 | Samagra Canvas–style whiteboard: drawing, embed resources, phone as wireless pad, multi-slide save/share, AutoDraw AI | none | `whiteboard` module (web) + mobile pad | 8 |

Already at parity or ahead (no work): bilingual en/ml, online quizzes, PYQs, streaks, leaderboards, planner, live classes, tutor marketplace, news/CA/GK.

---

## Phase 1 — Rich learning resources (gap 1–5)

**Done (2026-11-15)** on branch `feature/phase1-rich-resources`; plan: `2026-11-15-phase1-rich-learning-resources.md`. Deferred: video thumbnails (`thumbnailAssetId`), a `LINK`/YouTube kind, presigned direct-to-S3 uploads for files over 100 MB, Android device check of video and interactive activities.

**Why first:** content Sargow already stores is unreachable on mobile today (known gap in `docs/mobile-app.md`).

**Data model** (`apps/api/prisma/schema.prisma`)
- Add `enum MaterialKind { NOTE PDF VIDEO IMAGE INTERACTIVE CONCEPT_MAP TOPIC_REVIEW LINK }` and `StudyMaterial.kind MaterialKind @default(PDF)`; migration backfills from the free-text `materialType` (`TEXT`/`NOTE*` → `NOTE`, else `PDF`). Keep `materialType` until mobile is migrated, then drop.
- `StudyMaterial.durationSec Int?`, `thumbnailAssetId String?` (video), `interactiveUrl String?` (GeoGebra/HTML, allow-listed host), `conceptMap Json?` (`{ nodes:[{id,label}], edges:[{from,to,label?}] }`).

**API** (`modules/study-materials`)
- `GET /study-materials/:id/access` → `{ url, expiresAt, kind }`: short-lived signed URL from the storage service; premium check server-side; 404 for unpublished.
- Allow-list for interactive hosts in config (`INTERACTIVE_ALLOWED_HOSTS`, e.g. `www.geogebra.org`); reject others in the DTO.
- Specs: premium gating, unpublished → 404, host allow-list, signed URL fails closed in production without S3 config.

**Admin** (`features/content`): material form gets a kind picker, file/video upload, interactive URL, concept-map JSON editor with preview.

**Mobile** (`lib/features/study_material/`)
- `presentation/viewers/`: `pdf_viewer.dart`, `video_player_screen.dart` (`video_player` + `chewie`), `image_viewer.dart` (pinch zoom), `interactive_webview.dart` (`webview_flutter`, JS on, navigation locked to allow-listed hosts), `concept_map_view.dart` (simple graph layout; fallback to image).
- Chapter screen groups materials by kind: Notes · Videos · Interactives · Concept maps · Topic reviews · PYQ · Quizzes.
- Download & share for `TOPIC_REVIEW` / `PDF`.

**Done when:** each kind opens on a real device against the live API; `flutter analyze` clean; doc `docs/mobile-app.md` "Files can't be opened" gap removed.

## Phase 2 — Practice engine, mock templates, exam-day mode (gaps 6, 7, 13, 14)

**Data model**
- `enum PracticeMode { TARGETED CUSTOM SNOWBALL SUBJECT_DRILL MOCK_TEMPLATE }`; `Attempt.practiceMode PracticeMode?`, `Attempt.config Json?` (the request that generated it).
- `model MockBlueprint { id, examId, slug, title Json, durationSec, coolOffSec Int @default(0), negativeMark, sections Json /* [{subjectId, topicIds?, count, marksEach, difficultyMix}] */, status ContentStatus }`.
- `MockTest.coolOffSec Int @default(0)`.

**API** — new `modules/practice/`
- `POST /practice/sessions` body `{ mode, examId?, subjectId?, topicIds?, count (5–100), difficulty?, blueprintId? }` → creates `Attempt(type=PRACTICE)` with a server-chosen question set; reuse quiz player endpoints for progress/submit/review (generalise `quizzes` submit to accept practice attempts, or add `POST /practice/sessions/:attemptId/submit` delegating to the shared scoring in `quizzes/scoring.ts`).
- Selection rules (pure functions in `practice/selection.ts`, unit-tested):
  - TARGETED: chosen topics, prefer unseen, then wrong-before.
  - CUSTOM: learner's filters, random.
  - SNOWBALL: 60% current topic, 40% spread over previously practised topics in the same subject weighted by low accuracy and staleness (`UserTopicProgress.lastPracticedAt`).
  - SUBJECT_DRILL: all topics of a subject, proportional to topic size.
  - MOCK_TEMPLATE: fill each blueprint section; fail with 422 if the bank lacks enough PUBLISHED questions.
- Premium limits on session count per day enforced server-side.
- Cool-off: during the first `coolOffSec` of a mock, `progress` and `submit` reject answers (server checks `startedAt + coolOffSec`).

**Admin:** Blueprints page (`features/content/pages/BlueprintsPage.tsx`); seed NEET, JEE Main, KEAM, CUET tracks under `COMPETITIVE` with blueprints (content task, can use `prisma/seed-*.ts` like the PSC seed).

**Mobile:** Practice tab gets a mode picker (`lib/features/practice/`), custom-test builder, and exam-day mode in the player: cool-off countdown with questions readable but locked, `SystemChrome` immersive full-screen, back/exit confirmation dialog, result screen with question-wise marks.

**Done when:** each mode creates a session from seeded data, scoring matches `scoring.ts`, cool-off rejection covered by a spec.

## Phase 3 — XP levels, milestones, daily quests (gaps 8, 9)

**Data model**
- Level curve as a pure function `levelForXp(totalXp): number` in `progress/levels.ts` (e.g. level n needs `100 * n * (n-1) / 2` XP); set `UserXp.level` inside `recordAttemptTracking`.
- `model QuestTemplate { id, code @unique, title Json, kind (ANSWER_N | PRACTICE_TOPIC | MOCK_COMPLETE | STREAK_KEEP | MATERIAL_VIEW), target Int, xpReward Int, active Boolean }`.
- `model UserQuest { id, userId, templateId, date @db.Date, progress Int, completedAt?, claimedAt?, @@unique([userId, templateId, date]) }`.
- `model UserMilestone { userId, code, achievedAt, @@id([userId, code]) }` (first mock, 7-day streak, level 5, 1000 questions…).

**API** — new `modules/quests/`: `GET /quests/today` (assigns 3 quests lazily per IST day), `POST /quests/:id/claim` (idempotent; XP awarded once in a transaction). Quest progress updates from `recordAttemptTracking` and material-view events.

**Mobile:** quests card on Home, level ring + milestones on Me, celebration on level-up.

**Done when:** level rises from attempts; double-claim spec passes; IST day rollover spec passes.

## Phase 4 — Descriptive answers and AI evaluation (gaps 10, 11)

**Data model**
- `QuestionType` add `SHORT_ANSWER`, `LONG_ANSWER`, `NUMERICAL`.
- `Question.modelAnswer Json?` (en/ml), `Question.rubric Json?` (`[{ point, marks }]`), `Question.numericAnswer Decimal?`, `numericTolerance Decimal?`.
- `AttemptAnswer.textAnswer String?` (rich text as Markdown + LaTeX `$…$`), `answerMediaAssetId String?` (notebook photo), `evaluationStatus (NOT_REQUIRED | PENDING | AI_DONE | TEACHER_DONE | FAILED)`, `aiFeedback Json?` (`{ marks, confidence, perPoint:[{point, awarded, comment}], summary }`), `evaluatedByUserId String?`.
- `Attempt.status` gains `EVALUATING` (submitted, waiting for AI/teacher marks).

**API**
- New `modules/ai/`: `AiProvider` interface (`evaluateAnswer(input): Promise<AiEvaluation>`; later `chat`, `generatePlan`), `AnthropicAiProvider` (model from `AI_EVAL_MODEL` config), `StubAiProvider` for dev/test. `production-config.ts` fails boot if AI features are enabled without `ANTHROPIC_API_KEY`.
- Evaluation runs as a BullMQ job (`ai-evaluation` queue in `worker.ts`): photo → read via vision, compare against `modelAnswer` + `rubric`, output strict JSON validated with class-validator; marks clamped to `[0, question marks]`. Retries 3×, then `FAILED` → falls to teacher queue, never auto-zero.
- Numerical answers scored synchronously in `scoring.ts` (tolerance).
- `POST /uploads/answer-photo` (presigned PUT, image/jpeg|png, ≤ 5 MB, owner-only).
- Quotas per plan (FR-AI-06) and PII redaction in logs (FR-AI-05).
- Specs: marks clamping, invalid AI JSON → FAILED, quota exceeded → 429, photo owned by another user → 404, scoring never trusts client marks.

**Admin:** question form supports new types, model answer, rubric editor; "AI marking review" page to sample and override AI marks.

**Mobile:** answer editor with Markdown + maths keyboard (render with `flutter_math_fork`), camera/gallery capture with crop, autosave via existing `progress` endpoint, result screen shows "Evaluating…" then per-point feedback (push notification when done).

**Done when:** an end-to-end attempt with a photo answer gets AI marks in dev (stub) and with a real key on staging; teacher override wins over AI.

## Phase 5 — AI study plan (gap 12)

**Depends on:** phases 2, 3, 4 (`AiProvider`).

**Data model:** `model StudyPlan { id, userId, examId, targetDate @db.Date, status (ACTIVE|DONE|ARCHIVED), diagnosis Json, createdAt }`; `PlannerItem.studyPlanId String?`, `PlannerItem.action Json?` (`{ type: 'PRACTICE'|'MATERIAL'|'MOCK', practiceConfig?, materialId?, blueprintId? }`).

**API** — `modules/planner/study-plan.service.ts`
- `POST /study-plans` `{ examId, targetDate, hoursPerDay }`.
- Diagnosis is **deterministic** (`planner/diagnosis.ts`): topic accuracy, coverage, staleness from `UserTopicProgress` → ranked weak topics. AI only writes the explanation text and orders the week; plan items are validated against real topic/material IDs (drop anything that doesn't exist).
- Weekly re-plan job adjusts from new results. Each plan item launches a Phase 2 practice session (adaptive quiz) and completes a quest.
- Without AI configured in dev, use a rule-based ordering (not mock data).

**Mobile:** "Generate my study plan" (exam: KEAM/NEET/JEE/CUET/PSC/any track), plan timeline with today's quests, progress toward target.

**Done when:** plan only references existing published content; re-plan spec; minor users' data not sent with identifiers to the AI provider.

---

## Phase 6 — Teacher assignments and exam builder (gaps 15, 16) — CRM, admin web

**Data model**
- `Assignment.kind (FILE | QUESTIONS)`; `model AssignmentQuestion { assignmentId, questionId, marks, order }` (a single-question assignment is `kind=QUESTIONS` with one row).
- `AssignmentSubmission.answers Json?` (per-question `{ textAnswer, mediaAssetId, selectedKeys }`), `draftSavedAt DateTime?`, `aiFeedback Json?`.
- `Question.organizationId String?` — org-private teacher questions (null = Sargow global bank). Learner-facing global endpoints must exclude org questions; tenant endpoints scope to `organizationId`.
- `ScheduledAssessment.coolOffSec Int @default(0)`, `fullScreen Boolean @default(false)`, `evaluationMode (AUTO | AI | TEACHER)`.

**API** (`modules/lms`, `modules/institute-exams`, tenant routes with `TenantGuard`)
- Assignment builder: add questions from the pool or create org questions; student autosave `PUT …/submissions/me/draft`; submit; teacher grade with remarks or "AI mark" (reuses Phase 4 job).
- Paper builder: create a quiz from pool + own questions with section marks; schedule it to batches.
- Student: `GET /me/tasks?status=pending&subjectId=` (pending list + subject filter).
- IDOR specs for every new route; branch/batch scope in Prisma `where`.

**Admin:** Assignment builder, Paper builder, Grading queue (teacher marks + AI suggestions side by side).

**Mobile (Institute tab only):** pending tasks with subject filter, answer screen (reuses Phase 4 editor), returned feedback.

## Phase 7 — Exam score entry and analytics (gaps 17, 18) — CRM, admin web

**Data model:** `model OfflineExam { id, organizationId, batchId, title, date, subjects Json /* [{subjectId?, name, maxMarks}] */ }`; `model OfflineExamMark { examId, studentProfileId, subjectKey, marks Decimal?, absent Boolean, @@unique([examId, studentProfileId, subjectKey]) }`.

**API:** marks entry (grid save, CSV import with dry run like `POST /admin/questions/import`), analytics endpoints: class average, subject-wise distribution, toppers, students below threshold, comparison with online assessments. Principal/nodal-teacher role = org permissions `reports.read` scoped by branch.

**Admin:** marks grid (keyboard-first), analytics page with charts, export.

## Phase 8 — Whiteboard (gap 19) — teacher web + mobile pad

**Data model:** `model Board { id, organizationId?, ownerUserId, title, slides Json /* [{ strokes, embeds:[{kind, materialId|url, x,y,w,h}] }] */, sharedWith Json?, updatedAt }`.

**API:** `modules/whiteboard`: CRUD + share link (read-only, signed token); realtime pairing for phone-as-pad via a WebSocket gateway (`@nestjs/websockets`) with a 6-digit pairing code that expires in 5 minutes.

**Admin web:** canvas page (`features/whiteboard`, a library such as Excalidraw embedded) with pens, shapes, highlighter, multi-slide, embed Sargow materials, save/share. AutoDraw-style "clean up sketch" through `AiProvider` (optional, last).

**Mobile:** "Use as drawing pad" screen sends strokes to the paired board. Also usable inside live classes later.

---

## Order and dependencies

```
P1 Resources ─┐
P2 Practice ──┼─> P3 Quests/XP ─┐
              └──────────────────┼─> P5 AI study plan
P4 Descriptive + AI marking ─────┘
P4 ──> P6 Assignments & exam builder ──> P7 Marks & analytics
P8 Whiteboard (independent, last)
```

P1, P2 and P4 do not touch the same files and can run in parallel sessions. P5 needs P2+P3+P4. P6 needs P4.

## Review Focus

1. **Photo answers that are blurry, sideways, multi-page or not an answer at all** → AI must return a low-confidence `FAILED`/teacher-review state, never a confident zero. Test in Phase 4: stub returns `confidence < 0.5` → `evaluationStatus = FAILED`, answer lands in the teacher/admin review queue, no marks shown.
2. **Question bank too small for a requested practice session or blueprint** → 422 with how many were available, not a short or duplicated paper. Test in Phase 2 selection spec.
3. **Learner loses connection mid-answer / app killed during a long answer** → draft survives (autosave every 10 s and on background). Test in Phase 4 mobile widget test + API draft endpoint spec.
4. **Org-private teacher questions leaking into the public bank, or another institute's questions into a paper** → excluded. Test in Phase 6 IDOR spec on question listing and paper builder.
5. **Clock tricks during cool-off or after the deadline** (device time changed) → server time decides. Test in Phase 2 cool-off spec and Phase 6 late-submission spec.

## Open decisions for the product owner

- Whiteboard (Phase 8) is a large teacher-only build; confirm it's wanted before writing its task plan.
- Entrance content (NEET/JEE/KEAM/CUET) needs a question source; Mukulam has ~30K. Licensing or authoring plan required before Phase 2 content seeding.
- AI marking cost: decide free vs premium quota numbers (SRS FR-AI-06 placeholders `[5]/day`, `[100]/day`).
