# Mithru Stage 1 (smart helper) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (or subagent-driven-development) to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Replace "Mithru is coming soon" with a free helper: ask a doubt by typing, voice or photo, and get notes, past questions and shortcuts.

**Architecture:** One new signed-in API endpoint that matches a doubt's words against published content. Everything else is app code over screens and data that exist. No AI model.

**Tech Stack:** NestJS, Prisma, PostgreSQL; Flutter, Riverpod, go_router; `speech_to_text`, `image_picker`, `google_mlkit_text_recognition` (free, on device).

**Spec:** `docs/superpowers/specs/2026-12-04-mithru-ai-design.md` (Stage 2 gets its own plan).

## Global Constraints

- No cost: no paid service, key or plan.
- Only PUBLISHED, not deleted content. Premium text is never matched or returned.
- Every new string in English and Malayalam with `s.t(en, ml)`.
- Demo mode unchanged. No mock data when a call fails: show an error with retry.
- No bare spinners (`VmSkeleton` from `core/ui/motion.dart`).
- No database migration. Commit only when the owner asks, with no co-author line.

## Review Focus

1. A doubt of only filler words, emoji or 2,000 characters: clear "no matches" or trimmed input, never a server error.
2. `%`, `_` and quotes in a doubt are plain text, not wildcards or SQL.
3. Microphone or camera permission refused: typing still works, with a short message.
4. A photo with no readable text (or Malayalam print): says so, searches nothing.
5. No results: still offers practice and the chapter, not an empty page.

---

### Task 1: Doubt search API

**Files:**
- Create: `apps/api/src/modules/search/doubt.util.ts`, `doubt.service.ts`, `doubt.util.spec.ts`, `doubt.service.spec.ts`, `dto/doubt-query.dto.ts`
- Modify: `search.controller.ts`, `search.module.ts`, `docs/mobile-app.md`

**Interfaces (produces):**
- `doubtTerms(q: string): string[]`: lower-cased words of 3+ characters (Malayalam words kept), English filler words dropped, unique, at most 8.
- `likePattern(term: string): string`: escapes `\ % _` and wraps in `%`.
- `GET /api/v1/search/doubt?q=<1..500 chars>&topicId=<uuid, optional>` (signed in) returns
  `{ terms, materials: [{id, title, kind, isPremium, topicId}], questions: [{id, stem, year, explanation, locked, topicId}] }`, at most 8 of each. `title`, `stem`, `explanation` are `{en, ml}` JSON.

**Rules:** rank by number of distinct terms matched, then same `topicId` first, then newest. Materials match on title for all, and on the current version's note body only when not premium. Questions: previous-year only (`year` set), matched on stem; `explanation` null and `locked` true for premium without access (same rule as `listPyq`). Parameterised SQL (`$queryRaw` with `Prisma.sql`), `ILIKE`.

- [ ] Failing specs: `doubtTerms` and `likePattern` cases (filler only gives `[]`, Malayalam kept, `50%_x` escaped); service returns empty without querying when there are no terms; premium explanation is hidden without access and shown with it; DTO rejects 501 characters and a bad `topicId`.
- [ ] `npm run test:api` (expected: new specs fail).
- [ ] Implement; keep SQL in `doubt.service.ts`.
- [ ] `npm run test:api; if ($?) { npm run build:api }` (expected: pass).
- [ ] Run the endpoint against the dev database: a published note found by a body word, a draft not found, a premium note not found by a body word. Report results.

### Task 2: Helper screen

**Files:**
- Create: `apps/mobile/lib/features/ai/data/doubt_api.dart`, `presentation/mithru_helper.dart`, `test/features/ai/mithru_helper_test.dart`
- Modify: `presentation/ai_screen.dart`, `core/config/app_router.dart`, `learn/presentation/chapter_screen.dart`

**Interfaces:**
- `class DoubtResults { List<Map<String,dynamic>> materials; List<Map<String,dynamic>> questions; }`; `DoubtApi.search(String q, {String? topicId})`; `doubtApiProvider`.
- Route `/ai?slug=<track>&topicId=<id>`; `AiScreen({String? trackSlug, String? topicId})`. "Ask Mithru" on a chapter passes both.
- `MithruHelper` keeps its text in one controller, with `void ask(String text)` for Tasks 3 and 4.

**Screen:** doubt box and Search; note results open `/materials/<id>`; question results expand to the explanation (or open `/premium` when locked), each with `ReadAloudButton`. Shortcuts: with a chapter, "Practise this chapter" (`/chapter/<slug>/<id>`) and "Summarise" (the `revisionSheetOf` file through `openMaterial`, hidden without one); always "Weak chapters" (`/progress`) and "Study plan" (`/planner`). One line says answers come from Sargow's notes, not an AI.

- [ ] Failing widget tests: results shown and open the right place; locked question opens premium; empty state keeps shortcuts; error shows retry; Summarise hidden without a topic review; Malayalam labels; demo mode shows today's sample chat.
- [ ] `flutter test test/features/ai` (expected: fail), implement, `flutter analyze; if ($?) { flutter test }` (expected: pass).

### Task 3: Speak the doubt

**Files:** Create `features/ai/data/voice_input.dart`, `test/features/ai/voice_input_test.dart`; modify `mithru_helper.dart`, `pubspec.yaml`, `AndroidManifest.xml`, `ios/Runner/Info.plist`.

**Interfaces:** `abstract class VoiceInput { Future<bool> available(); Future<String?> listen(String localeId); Future<void> stop(); }`; `voiceInputProvider`. Locale `ml_IN` when the app is in Malayalam, else `en_IN`.

- [ ] Failing tests with a fake: mic hidden when unavailable; heard text fills the box and searches; refusal or silence shows a message and leaves the box.
- [ ] `flutter pub add speech_to_text`, add the record-audio permission and iOS usage texts, implement, run analyze and tests.

### Task 4: Photo of a printed question

**Files:** Create `features/ai/data/photo_reader.dart`, `test/features/ai/photo_reader_test.dart`; modify `mithru_helper.dart`, `pubspec.yaml`, `Info.plist`, `docs/mobile-app.md`.

**Interfaces:** `abstract class PhotoReader { Future<String?> read({required bool camera}); }` (null: cancelled; empty: nothing readable); `photoReaderProvider`.

- [ ] Failing tests with a fake: read text fills the box for editing before search; empty text shows "Could not read English text in this photo"; cancel does nothing; button hidden on web.
- [ ] `flutter pub add image_picker google_mlkit_text_recognition`, implement (Latin script only; delete the temporary image after reading).
- [ ] `flutter analyze; if ($?) { flutter test }`; `flutter build apk --release` and record the size before and after.
- [ ] Try voice and photo on a real phone; report what could not be tried. Note for the Play data safety form: microphone, and photos processed on device.
