# Study gaps Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Resume the exact last item, give weak chapters a Read then Practise path, and surface the revision sheet.

**Architecture:** App only. The device remembers one "last item"; the fix sheet and revision button are built from the chapter lists the app already loads.

**Tech Stack:** Flutter, Riverpod, go_router, SharedPreferences.

**Spec:** `docs/superpowers/specs/2026-12-04-study-gaps-design.md`

## Global Constraints

- No API, database or admin change.
- Every new string in English and Malayalam, with `s.t(en, ml)`.
- Demo mode unchanged.
- Existing uncommitted work in these files is kept. Commit only when the owner asks, with no co-author line.
- Done: `cd apps/mobile; flutter analyze; flutter test` pass.

## Review Focus

1. Shared phone: after sign-out, or an expired session, the next student sees no previous item.
2. A stored value from the old format (`vm_last_chapter`) or a damaged value: home still loads.
3. A quiz submitted automatically when time runs out is not offered again.
4. A premium revision sheet or note opens the premium screen as today, never the content.
5. A failed chapter load from the fix sheet shows an error with a way to the chapter, not an empty sheet.

---

### Task 1: Remember and resume the last item

**Files:**
- Modify: `lib/features/learn/data/learn_repository.dart` (`LastChapter`, `LastChapterNotifier`)
- Modify: `lib/features/auth/application/sign_out.dart`
- Modify: `lib/features/study_material/presentation/material_detail_screen.dart`, `viewers/material_opener.dart`
- Modify: `lib/features/quizzes/application/quiz_session_notifier.dart`
- Modify: `lib/features/home/presentation/home_dashboard_screen.dart` (`_ContinueCard`)
- Test: `test/features/learn/last_item_test.dart`

**Interfaces:**
- Produces: `enum LastKind { chapter, material, quiz }`; `class LastItem { LastKind kind; String id; String title; String subject; String? trackSlug; String get route; }`; `lastItemProvider` (`StateNotifierProvider<LastItemNotifier, LastItem?>`) with `remember(LastItem)`, `quizFinished(String quizId)`, `clear()`; `lastChapterProvider` stays, as the chapter fallback.

- [ ] **Step 1: Failing tests:** `route` is `/chapter/<slug>/<id>`, `/materials/<id>`, `/quiz/<id>`; the item survives a new container; damaged JSON gives null and is removed; with only the old `vm_last_chapter` value the card falls back to it; `quizFinished` for the stored quiz returns to the chapter, for another quiz changes nothing; `forgetLearnerDataProvider` removes both keys and resets both providers.
- [ ] **Step 2:** `flutter test test/features/learn/last_item_test.dart` (expected: fails to compile).
- [ ] **Step 3:** Implement. Key `vm_last_item`. Write on: chapter loaded, material loaded or opened, quiz attempt started. Call `quizFinished` after a successful submit, manual or automatic. Not for mock tests or the daily quiz. Not in demo mode.
- [ ] **Step 4:** Card shows title, then "Note", "Quiz" or the subject, and "Continue learning" / "പഠനം തുടരുക".
- [ ] **Step 5:** `flutter test` (expected: pass).

### Task 2: Quick revision button

**Files:**
- Modify: `lib/features/study_material/data/material_kind.dart`, `lib/features/learn/presentation/chapter_screen.dart`
- Test: `test/features/learn/revision_test.dart`

**Interfaces:**
- Produces: `Map<String, dynamic>? revisionSheetOf(List<Map<String, dynamic>> materials)`: first `TOPIC_REVIEW`, else null.

- [ ] **Step 1: Failing tests:** the function picks `TOPIC_REVIEW` and returns null without one; the chapter screen shows "Quick revision" / "വേഗ പുനരവലോകനം" only when present; a tap goes through `openMaterial` (which keeps the premium lock).
- [ ] **Step 2:** Run it (expected: fail).
- [ ] **Step 3:** Implement: an outlined button above the tabs.
- [ ] **Step 4:** `flutter test` (expected: pass).

### Task 3: Fix a weak chapter

**Files:**
- Create: `lib/features/learn/presentation/fix_chapter_sheet.dart`
- Modify: `lib/features/home/presentation/home_dashboard_screen.dart` (`_FocusTopicCard`)
- Test: `test/features/learn/fix_chapter_sheet_test.dart`

**Interfaces:**
- Consumes: `revisionSheetOf` (Task 2), `learnRepositoryProvider.chapterMaterials/chapterQuizzes`.
- Produces: `Future<void> showFixChapterSheet(BuildContext context, {required String trackSlug, required String topicId, required String title})`.

- [ ] **Step 1: Failing tests:** "1. Read" opens the revision sheet, else the first note; "2. Practise" goes to `/quiz/<first quiz id>`; a missing step is absent; with neither, the app goes straight to the chapter; a load error shows a message; "Open full chapter" / "അധ്യായം മുഴുവൻ തുറക്കുക" is shown in every sheet state. Step labels in Malayalam: "വായിക്കുക", "പരിശീലിക്കുക".
- [ ] **Step 2:** Run it (expected: fail).
- [ ] **Step 3:** Implement. A note (`NOTE` kind) opens `/materials/<id>`; other kinds go through `openMaterial`.
- [ ] **Step 4:** `flutter analyze; if ($?) { flutter test }` (expected: pass).
- [ ] **Step 5:** Update `docs/mobile-app.md`. Try the three flows on an emulator against the local API; report what could not be tried.
