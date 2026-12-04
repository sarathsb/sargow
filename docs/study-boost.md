# Study boost features (2026-11-29)

## Scope

| Feature | Where | Rules |
|---|---|---|
| Mistake book | API `me/mistakes`, app `/mistakes` | A wrong answer on a platform quiz or mock test makes a card. Never from institute or scheduled assessments (their keys may still be secret). |
| Revision | same table | Right answer on a due card moves it 1 → 7 → 30 days; a fourth right answer clears it. Wrong answer: back to the start, due tomorrow. Early practice does not advance. |
| Daily 5 | Home card | First five due cards. |
| Exam countdown | Home card | Name and date, kept on the phone, cleared on sign-out. |
| Resume quiz | quiz player | Answers are saved to the server as chosen and restored on re-entry. The server already resumed attempts. |
| Share result | quiz result | Image of the score only: no name, school or avatar. |
| Read aloud | text materials, saved notes | `flutter_tts` (MIT). Voice follows the script of the text; a missing voice is explained. Not on videos or PDFs. |
| Save offline | text materials | Title and text kept on the phone; cleared on sign-out. PDFs and videos are not covered. |

Privacy: parents' export and erase include mistake cards.

## Instant feedback
Ordinary platform quizzes (daily and timed included) check one answer at a time: pick, Check, see the right key and the explanation. `POST /quizzes/:id/check` with `{attemptId, questionId, selectedKeys}` locks the first answer; later calls and the final submit keep it. `start` returns `instantFeedback`, and verdict fields only for locked answers. Mock tests, institute quizzes and scheduled assessments never get this (403). Rules: `modules/quizzes/answer-check.ts`.

## Not built

- Doubt photo to teacher: needs image upload, a teacher inbox and moderation.
- WhatsApp parent summary: needs a paid provider and parent consent flow.
- Push reminders and release signing: need the owner's Firebase file and keystore.
