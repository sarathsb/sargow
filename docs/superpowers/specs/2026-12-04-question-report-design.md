# Report a wrong question: design

4 Dec 2026. Item 1 of `docs/superpowers/plans/2026-12-04-practice-features.md` (FR-CNT-08, questions only; FR-ADM-05).

## Why

Much of the early content is AI-written. Learners need a way to flag a wrong question, and editors need to see and clear those flags before and after the 1 January launch.

## Goals

- A signed-in learner reports a question from quiz review and from a chapter's PYQ card.
- Editors find reported questions in the question bank and close the reports.

## Non-goals

- Reporting notes, videos or other content.
- Hiding a question automatically. **A reported question stays live until an editor acts** (decided).
- Telling the reporter the outcome.
- Re-scoring past attempts after a correction.
- Buttons in the learner web app, mock tests or the mistake book.

## Approaches

| Option | Trade-off |
|---|---|
| **A. "Reported" filter in the question bank (chosen)** | Least to build; fixes happen where editors already work. Questions only. |
| B. Separate Content > Reports page | Own history and filters, extends to other content; another screen, and editors still go to the question bank to fix. |
| C. Report system for all content | Covers all of FR-CNT-08; too large before launch. |

## Behaviour

### Learner (Flutter app)

- A "Report" action on each quiz review card and PYQ card opens a bottom sheet: one reason (wrong answer, wrong explanation, typo, outdated, broken, other) and an optional note of up to 500 characters.
- Success shows "Thanks, we'll check it". A second report while the first is open shows that it was already reported. A failure shows an error and keeps what was typed.
- Strings in English and Malayalam. Hidden in demo mode.

### API

- `POST /questions/:id/reports` `{ reason, details? }`, signed in, throttled. Uses the existing `Report` table (`entityType` = `Question`, `questionId` set).
- Only published, non-deleted questions; otherwise 404.
- One open report per learner per question, enforced in the database. A repeat returns the existing report. After it is closed, the learner may report again.

### Editors (admin panel)

- Question list: a **Reported** filter and a count of open reports on each row. With the filter on, most-reported first.
- Question preview: open reports (reason, note, date) with **Mark resolved** and **Reject**. Each closes all open reports on that question and writes an audit log entry.
- Seeing reports needs `question.read`; closing them needs `question.update`.

## Unpublished questions in quizzes and mock tests

Added while planning (decided). Quiz and mock attempts did not check question status. New attempts now include only published, non-deleted questions. Attempts already in progress or submitted keep the set they started with. Changing the correct answer still does not re-score, so an old review can show the new answer beside the old mark.

## Fixing a reported question

Published questions cannot be edited today: the editor unpublishes, edits, approves and publishes again. This design keeps that flow. Editing does not close reports; the editor marks them resolved.

Checked while planning: past answers are stored by option letter, so replacing options does not break them.

## Privacy

- The panel does not show who reported. The reporter is stored only for the one-open-report rule.
- The free-text note may come from a child: staff-only, never shown to other learners.
- Reports are included in the family data export and removed by erase (`modules/privacy`), and by account deletion wherever that removes learner data.

## Tests

- API: create, duplicate, unpublished question (404), filter and counts, closing, permissions, privacy export and erase.
- Flutter: sheet submits, duplicate and error states.
- `docs/question-bank.md` updated.

## Left to the builder

Layout of the sheet and admin rows, endpoint names for the admin side, and the form of the database uniqueness rule.
