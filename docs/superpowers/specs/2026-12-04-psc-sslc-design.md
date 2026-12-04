# PSC and SSLC features: design

4 Dec 2026. The owner asked for all suggested features; the testing teams test before 12 Dec, release by 1 Jan.

| # | Feature | How | New data |
|---|---|---|---|
| 1 | Previous and model paper mode | mock tests get a paper type and year; learner "Exam papers" screen; subject-wise score after a paper; builder can pick questions by paper code, in paper order | `MockTest.paperType`, `paperYear` |
| 2 | Most asked chapters | count of published past questions per chapter | none |
| 3 | Daily current affairs quiz | quiz type `CURRENT_AFFAIRS` with a date, written by editors; separate from the Daily 10 | none |
| 4 | Exam dates and last date to apply | admin list; learner list with "Remind me"; reminder 3 days and 1 day before | `ExamNotice`, `ExamNoticeFollow` |
| 5 | Last 30 days plan | 30 daily tasks: weak and most asked chapters first, a full paper every 7th day | none (planner items) |
| 6 | Formula and definition sheets | new study material kind | `MaterialKind.FORMULA_SHEET` |
| 7 | A+ target tracker | target per subject compared with quiz accuracy; kept on the phone | none |

## Approaches

Reuse mock tests, quizzes, planner items and materials (chosen: little new code, already tested) or separate paper and tracker modules (more code, duplicate scoring).

## Rules

- Learners see PUBLISHED content only. A learner reads and changes only their own data.
- English and Malayalam. Errors show a retry, never mock data.
- The tracker shows quiz accuracy, not predicted marks or grades.
- Exam dates are typed by admins from official notices; the app says to check the official notice.

## Content the owner supplies

Past papers with answer keys (question import with `paper_code`), model papers, SSLC subjects and chapters (not seeded), sheets, current affairs questions, exam dates.
