# Quiz redesign, back button, loading states

Status: waiting for approval. Branch: `feature/quiz-redesign`.

## Intent

Make the quiz section friendly and good looking, make Android back behave (the app closes only from the dashboard), and show animated loading everywhere.

## Goals and non-goals

- Goals: instant right/wrong on ordinary quizzes; a calmer player; predictable back; shaped, animated loading.
- Not now: new question types, offline quizzes, sounds, changes to scoring, marks or leaderboard rules.
- Anti-goals: an answer key on the phone before the learner commits; feedback on institute or scheduled papers; learners losing answers.

## Approaches (feedback)

| Option | Trade-off | |
|---|---|---|
| 1. All ordinary platform quizzes, daily and timed too | One behaviour. Daily answers can be shared a little sooner | **Chosen by owner** |
| 2. Learner picks Practice or Exam | Extra step, two kinds of score | |
| 3. Untimed topic quizzes only | Daily quiz gets nothing new | |

## Server

- New `POST /quizzes/:id/check` `{attemptId, questionId, selectedKeys[]}` returns `{questionId, correct, selectedKeys, correctKeys, explanation}`.
- Allowed only for: the caller's own `IN_PROGRESS` attempt, not expired, no `scheduledAssessmentId`, quiz with no `organizationId`, question in that quiz, at least one valid key. Others: 404 (not theirs), 403 (exam style), 409 (expired).
- **Lock:** `attemptAnswer.isCorrect` not null during `IN_PROGRESS`. No migration. First check wins (atomic conditional update); later calls return the stored verdict.
- `progress` never changes keys of a locked answer (the flag may change). `submit` takes locked answers from the database, whatever the phone sends.
- `start` adds `instantFeedback: boolean`; for locked answers only, `savedAnswers` carry the verdict, so resume looks the same.
- Mock tests, institute and scheduled papers: unchanged. Installed older apps keep working.

## Quiz screens

Look: the existing exam notebook (neutral surfaces, royal blue, hand-drawn tick and cross). Options look like an answer sheet: letter bubble, large tap area.

```
 ✕   ▮▮▮▯▯▯▯▯▯▯        04:12   ▦
 Question 4 of 10 · 1 mark
 Which article abolishes untouchability?

 (A)  Article 14
 (B)  Article 17        ✓ drawn
 (C)  Article 21        ✕ if picked wrong
 ┌ Right ──────────────────────┐
 │ Article 17 abolishes ...    │  slides up
 └─────────────────────────────┘
 [⚑]                      [ Next ]
```

- **Practice list:** daily quiz card on top, quizzes below, then Mistake book, Mock tests, Leaderboard.
- **Instructions:** facts and one **Start** button. The extra "Start quiz?" dialog goes.
- **Player, instant:** pick, then **Check** (so a stray tap locks nothing), verdict panel, **Next**; **Finish** on the last. Progress segments turn green or red. Moving on without checking keeps the picked answer; nothing is erased. "Skip" button goes.
- **Player, exam style:** same layout, **Back**, flag, **Next**; **Submit** on the last question and in the question grid.
- Questions with several correct answers allow several picks (today only one can be picked).
- Check fails (no network): message with **Retry**; the pick stays and is saved as an ordinary answer.
- Timer reaching zero submits, also while a verdict is open.
- **Result:** circled score, right/wrong/skipped bar, **Review answers**, **Revise mistakes** when any, share, **Done**.
- **Review:** filters All, Wrong, Skipped.
- New words in English and Malayalam.

## Back button

Dashboard: student `/home`, parent `/parent`, teacher `/teach-today`.

Order, first that applies:
1. Close an open sheet, dialog or keyboard.
2. Go back to the previous page.
3. No previous page and not on the dashboard: go to the parent page (chapter list, tab root), finally the dashboard.
4. On the dashboard: toast "Press back again to exit"; a second press within 2 s closes the app.

- Signed out: sign-up goes back to sign-in; sign-in and onboarding use rule 4.
- Leaving a running quiz asks first: "Leave quiz? Answers are saved. The timer keeps running." Mock tests start saving answers too, so the same holds.
- App-bar back arrows follow the same rules as the hardware button.

## Loading

- Page loads: skeletons shaped like the page (list, detail, grid, profile), a light sweep, then a short fade to content.
- Buttons while working: label swaps for three dots; the button keeps its width.
- Submitting a quiz: a pen tick being drawn, "Marking your answers".
- All full-page and button spinners are replaced. Video and PDF viewers keep their own progress.
- Reduced motion: still shapes, no sweep. No bounce, exits shorter than enters.

## Testing and checks

Windows blocks `flutter test` on the owner's PC and CI stops at `flutter analyze`. First piece of work: get CI's Flutter job to run tests (likely cause: it takes the newest Flutter, the app uses 3.44.4). Without that the app changes cannot be tested. API tests run locally.

Tests: server lock and permission cases; player flow; back-button rules per dashboard; loading shown then replaced.

## Left to the builder

Skeleton shapes, exact timings within the existing motion tokens, file layout.

## Calls made without asking

Pick-then-Check; no "Start?" dialog; Skip removed; double back to exit; multi-pick for several-answer questions; mock tests save progress; CI fix included.

## Release

One database change: none. Merging deploys the server. The app part needs a new APK (Actions tab, "Android APK").
