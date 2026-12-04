# Quiz, Back Button, Loading Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Instant-feedback quizzes with a new quiz UI, Android back that closes the app only from the dashboard, and animated loading everywhere.

**Architecture:** One new API endpoint checks and locks an answer using the existing `attemptAnswer.isCorrect` column. The app keeps `quizSessionProvider` as the single quiz state, adds verdicts to it, routes all back handling through one widget with a parent-route function, and replaces spinners with three shared loading widgets.

**Tech Stack:** NestJS 11, Prisma 6, Jest; Flutter 3.44.4, Riverpod, go_router, Dio.

**Spec:** `docs/superpowers/specs/2026-11-30-quiz-navigation-loading-design.md`

## Global Constraints

- Branch `feature/quiz-redesign`. Work from `apps/api` or `apps/mobile` inside this checkout.
- No database migration. No change to marks, negative marking or leaderboard rules.
- Scoring and answer keys stay server-side. Never send a key for an unlocked answer.
- Every new UI string in English and Malayalam through `appStringsProvider` (`s.t(en, ml)`).
- Look: existing tokens in `core/theme/app_theme.dart`, weights 600 at most, no gradients or glows; marks via `VmPenMark`. Motion via `VmMotion`; honour `VmMotion.reduced(context)`.
- Installed older apps must keep working against the new API.
- Windows blocks `flutter test` and `flutter build` on the owner's PC. Do not work around it; app tests run in CI. `flutter analyze` works locally.
- Commits end without Claude co-author lines. Commit and push only if the owner agreed when choosing how to execute.

## Review Focus

1. Two quick **Check** taps or a retry after a lost reply: one verdict, the first answer wins (Task 2 test).
2. Phone submits different keys for a checked question: stored keys are scored (Task 2 test).
3. Timer reaches zero while a check is in flight or a verdict is open: submits once, no crash (Task 3 test).
4. App reopened on a half-done quiz: checked questions show their verdict and stay locked (Tasks 2, 3).
5. Back pressed on a screen opened by a push notification (nothing underneath): goes to parent or dashboard, never closes the app (Task 7 test).

---

### Task 1: CI runs the Flutter tests

**Files:** Modify: `.github/workflows/ci.yml` (job "Flutter analyze")

- [ ] **Step 1:** Under `subosito/flutter-action@v2` add `flutter-version: 3.44.4` and `cache: true`; rename the job `Flutter analyze & test`.
- [ ] **Step 2:** Commit `CI: pin Flutter to the version the app uses`, push the branch, open a draft pull request.
- [ ] **Step 3:** Read the run. Expected: `flutter test` step runs. If analyze or tests still fail, fix the cause shown in the log before any other task (logs need a signed-in GitHub; ask the owner to paste them if they cannot be read).

### Task 2: API: check and lock an answer

**Files:**
- Modify: `apps/api/src/modules/quizzes/quizzes.controller.ts`, `quizzes.service.ts`
- Create: `apps/api/src/modules/quizzes/answer-check.ts`
- Test: `apps/api/src/modules/quizzes/answer-check.spec.ts`

**Interfaces — Produces:**
- `POST /quizzes/:id/check` body `{attemptId: uuid, questionId: uuid, selectedKeys: string[] (1..10)}` → `{questionId, correct: boolean, selectedKeys: string[], correctKeys: string[], explanation: Json|null}`
- `start` response gains `instantFeedback: boolean`; each locked `savedAnswers[]` item gains `correct, correctKeys, explanation`.
- `answer-check.ts`: `allowsInstantFeedback(quiz: {organizationId: string|null}, attempt: {scheduledAssessmentId: string|null}): boolean`; `mergeLocked(client: SubmitAnswer[], saved: SavedRow[]): SubmitAnswer[]` where `SavedRow = {questionId, selectedKeys, markedForReview, isCorrect: boolean|null}`.
- `QuizzesService.checkAnswer(userId, quizId, attemptId, questionId, selectedKeys)`.

- [ ] **Step 1: Failing tests** in `answer-check.spec.ts` (mocked Prisma, as in `mistakes.spec.ts`):

```ts
it('locks the first answer; a second call returns the same verdict', ...)
  // first: ['A'] wrong -> {correct:false, selectedKeys:['A']}; then ['B'] -> {correct:false, selectedKeys:['A']}
it('404 for another learner\'s attempt', ...)
it('403 for a scheduled or institute quiz', ...)
it('409 once the attempt has expired', ...)
it('400 for keys that are not options of the question', ...)
it('submit scores the locked keys, not the ones sent', () =>
  expect(mergeLocked([{questionId:'q', selectedKeys:['B']}], [{questionId:'q', selectedKeys:['A'], markedForReview:false, isCorrect:false}])[0].selectedKeys).toEqual(['A']))
it('saveProgress leaves a locked answer\'s keys alone but updates the flag', ...)
it('start returns no correctKeys for an unlocked saved answer', ...)
```

- [ ] **Step 2:** `npx jest answer-check` → FAIL (module missing).
- [ ] **Step 3: Implement.** Lock atomically: `attemptAnswer.createMany({data:[row], skipDuplicates:true})`, then `updateMany({where:{attemptId, questionId, isCorrect:null}, data:{selectedKeys, isCorrect, answeredAt}})`, then read the row and answer from it. `submitAttempt` applies `mergeLocked` after its existing on-time/late merge. Compare keys with `sameKeys` from `mistakes.ts`. Error codes: not the caller's `IN_PROGRESS` attempt 404; exam style 403; expired 409; bad keys 400; question not in quiz 404.
- [ ] **Step 4:** `npx jest quizzes answer-check scoring` → PASS; `npx jest` → all pass; `npx tsc --noEmit -p tsconfig.build.json` clean (a missing `google-auth-library` in a worktree is environmental: add `--modulePaths` for Jest as before).
- [ ] **Step 5:** Commit `API: check and lock a quiz answer for instant feedback`.

### Task 3: App: verdicts in quiz state

**Files:**
- Modify: `lib/features/quizzes/data/quiz_models.dart`, `data/quiz_repository.dart`, `application/quiz_session_notifier.dart`, `core/demo` quiz data if present
- Test: `test/features/quizzes/quiz_session_notifier_test.dart`, `quiz_models_test.dart`

**Interfaces — Produces:**
- `class AnswerVerdict {String questionId; bool correct; List<String> selectedKeys; List<String> correctKeys; String? explanation; factory fromJson}`
- `QuizStartPayload.instantFeedback` (default false), `.verdicts: Map<String, AnswerVerdict>`
- `QuizRepository.checkAnswer({required String quizId, required String attemptId, required String questionId, required List<String> selectedKeys}) → Future<AnswerVerdict>`
- State: `bool instantFeedback`, `Map<String,AnswerVerdict> verdicts`, `bool isChecking`, `String? checkError`, getter `bool isLocked(String questionId)`
- Notifier: `Future<void> check()`; `selectOption` toggles for `MULTIPLE_CORRECT`, replaces otherwise, ignores locked; `skip()` and `clearSelection()` removed.
- `_keep` also saves for mock attempts via the mock progress route.

- [ ] **Step 1: Failing tests:** `check locks the question and stores the verdict`; `selectOption does nothing on a locked question`; `multi-correct question keeps several picks`; `failed check keeps the pick, sets checkError, stays unlocked`; `two check() calls send one request`; `resume restores verdicts from savedAnswers`; `timeout during a pending check submits once`; `mock attempt saves progress`. Remove the old skip test; add `saveProgress`/`checkAnswer` to the fake.
- [ ] **Step 2:** Implement. `_FakeQuizRepository.checkAnswer` uses a `Completer` for the pending cases.
- [ ] **Step 3:** `flutter analyze` clean; push; CI tests pass.
- [ ] **Step 4:** Commit `App: quiz verdicts, locking and multi-pick`.

### Task 4: Player screen

**Files:**
- Rewrite: `presentation/quiz_player_screen.dart`
- Create: `presentation/widgets/answer_option.dart`, `verdict_panel.dart`, `quiz_progress_bar.dart`, `marking_overlay.dart`
- Delete: `OptionTile` from `widgets/quiz_widgets.dart` (keep navigator sheet, `formatDuration`)
- Test: create `test/features/quizzes/quiz_player_test.dart`; update `quiz_widgets_test.dart`

**Interfaces — Produces:**
- `AnswerOption({required String letter, required String text, required AnswerMark mark, VoidCallback? onTap})`, `enum AnswerMark {none, picked, right, wrong}`
- `VerdictPanel({required AnswerVerdict verdict})`, `QuizProgressBar({required int current, required List<bool?> results})`, `MarkingOverlay()`

- [ ] **Step 1: Failing widget tests:** `instant: pick shows Check; after check shows Right and the explanation, then Next`; `last question shows Finish`; `exam style shows no Check, Submit only on last`; `no Skip button`; `verdict is announced (Semantics liveRegion)`; `320x568 at 1.3 text scale has no overflow`.
- [ ] **Step 2:** Implement the spec's wireframe. Header: close, segments, timer pill (colour change under 30 s), grid. Options enter staggered with `VmReveal`; verdict panel slides up with `VmMotion.enter`; marks drawn with `VmPenMark`; haptic success/medium. Check failure: inline message with Retry. `MarkingOverlay` while submitting. Close button calls the Task 7 leave dialog (`Navigator.maybePop`).
- [ ] **Step 3:** analyze; CI tests pass. Commit `App: new quiz player`.

### Task 5: Practice list and instructions

**Files:** Modify `presentation/quizzes_screen.dart`, `quiz_intro_screen.dart`; Test `test/features/quizzes/quiz_intro_test.dart`

- [ ] **Step 1: Failing tests:** `Start begins without a confirm dialog`; `premium quiz shows the upgrade message`; `list shows daily card, quizzes, Mistake book, Mock tests, Leaderboard`.
- [ ] **Step 2:** Implement: notebook card for daily quiz; quiz rows with question count and time; facts as three tiles; one Start button pinned at the bottom. Remove `_confirmStart`'s dialog and the intro's own `PopScope`.
- [ ] **Step 3:** analyze; CI. Commit `App: practice list and quiz instructions`.

### Task 6: Result and review

**Files:** Modify `presentation/quiz_result_screen.dart`, `quiz_review_screen.dart`; Test `test/features/quizzes/quiz_result_test.dart`

- [ ] **Step 1: Failing tests:** `result shows right, wrong, skipped`; `Revise mistakes appears only when wrong > 0 and the attempt is not exam style`; `review filter Wrong shows only wrong items`; `Done returns to the list`.
- [ ] **Step 2:** Implement: circled score (`VmNotebookCard`, `VmPenMark.circle`), one stacked bar, buttons Review answers, Revise mistakes (`/daily-five`), Share (`ShareResult`, score only), Done. Review: `VmPillTabs` All / Wrong / Skipped.
- [ ] **Step 3:** analyze; CI. Commit `App: result and review screens`.

### Task 7: Back button

**Files:**
- Create: `lib/core/navigation/back_rules.dart`, `back_guard.dart`
- Modify: `lib/main.dart` or `core/config/app_router.dart` (wrap pages), app bars that call `context.go` as "back"
- Test: `test/core/back_rules_test.dart`, `test/core/back_guard_test.dart`

**Interfaces — Produces:**
- `String? parentRoute(String path, {required String dashboard})` — null means "this is the dashboard or an exit root".
- `BackGuard({required Widget child, Future<bool> Function()? onLeave})`

- [ ] **Step 1: Failing unit tests (exact table):**

```dart
parentRoute('/home', dashboard:'/home') == null
parentRoute('/learn', dashboard:'/home') == '/home'
parentRoute('/learn/level/HS', dashboard:'/home') == '/learn'
parentRoute('/quiz', dashboard:'/home') == '/home'
parentRoute('/quiz/q1', dashboard:'/home') == '/quiz'
parentRoute('/quiz/q1/result', dashboard:'/home') == '/quiz'
parentRoute('/mock-test/m1', dashboard:'/home') == '/mock'
parentRoute('/classes/live/x', dashboard:'/home') == '/classes'
parentRoute('/institute/fees', dashboard:'/home') == '/institute'
parentRoute('/settings', dashboard:'/home') == '/home'
parentRoute('/home', dashboard:'/parent') == '/parent'
parentRoute('/parent', dashboard:'/parent') == null
parentRoute('/teach-today', dashboard:'/teach-today') == null
parentRoute('/register', dashboard:'/home') == '/login'
parentRoute('/login', dashboard:'/home') == null
parentRoute('/onboarding', dashboard:'/home') == null
```

- [ ] **Step 2: Failing widget tests** (drive with `tester.binding.handlePopRoute()`, count `SystemNavigator.pop` on the platform channel): tab → dashboard; deep link → parent; open dialog closes first; dashboard shows "Press back again to exit"; second press within 2 s calls exit once; after 2 s it does not; running quiz asks "Leave quiz?" and Stay keeps the player.
- [ ] **Step 3:** Implement. One `BackButtonListener`/`PopScope` at the shell and on top-level pages: `if (router.canPop()) pop; else if (parent != null) go(parent); else double-press`. Dashboard comes from `effectiveRoleProvider` via `homeRouteFor`. Quiz player passes `onLeave`.
- [ ] **Step 4:** analyze; CI. Commit `App: back button exits only from the dashboard`.

### Task 8: Loading states

**Files:**
- Create: `lib/core/ui/loading.dart`
- Modify: `core/ui/async_state_view.dart`, `core/ui/motion.dart` (`VmSkeleton` sweep) and every file returned by `grep -rn CircularProgressIndicator lib` except under `study_material/presentation/viewers/`
- Test: `test/core/loading_test.dart`

**Interfaces — Produces:**
- `enum VmLoadingShape {list, detail, grid, profile}`
- `VmLoading({VmLoadingShape shape = VmLoadingShape.list})`, `VmDots({Color? color})`
- `AsyncStateView(... VmLoadingShape shape = VmLoadingShape.list)`

- [ ] **Step 1: Failing tests:** `AsyncStateView shows VmLoading then the child`; `reduced motion: nothing animates (pumpAndSettle returns)`; `VmDots keeps a button's width`; `VmLoading is labelled "Loading" for screen readers`; a repo test asserting no `CircularProgressIndicator` remains outside the viewers.
- [ ] **Step 2:** Implement and replace. Content fades in over `VmMotion.base`.
- [ ] **Step 3:** Fix tests that relied on a spinner; analyze; CI. Commit `App: animated loading states`.

### Task 9: Docs and release

**Files:** Modify `docs/mobile-app.md`, `docs/study-boost.md`

- [ ] **Step 1:** Add: check endpoint and locking rule; back rules; use `VmLoading`/`VmDots`, never a bare spinner. Commit `Docs: quiz feedback, back rules, loading`.
- [ ] **Step 2:** API `npx jest` all pass; app `flutter analyze` clean; CI green on the pull request.
- [ ] **Step 3:** Owner merges, runs Actions → "Android APK", and checks on a phone: one instant quiz, one mock, back from every tab, loading on a slow network.
