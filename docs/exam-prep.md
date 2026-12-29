# Exam prep (PSC and SSLC)

App: Home or Me → **Exam prep** (`/exam-prep`). The learner picks a competitive exam, a high school class or a Plus Two / VHSE class.
Learner web: **Exam prep** opens papers, past-question practice, most-asked chapters, the daily challenge, formula sheets, marks and targets, and the 30-day plan. Course and chapter links can open the matching exam, question filter, or revision deck. Followed exam dates and card review schedules use the same account on web and mobile. Web subject targets are saved in the browser for the signed-in account.
Design: `docs/superpowers/specs/2026-12-04-psc-sslc-design.md`.

## What content staff must add

| Feature | Where in the admin panel |
|---|---|
| SSLC subjects and chapters | Taxonomy (not seeded) |
| Past questions | Questions → import, with `year`, `paper_code`, question number; publish them |
| A previous or model paper | Mock tests → new: set **Exam paper** and year, time and negative mark; Questions → Pick by rules with the paper code (keeps paper order, up to 100 per rule); publish |
| A question paper as a PDF | Study materials → new, type **Question paper (PDF)**: class or exam, subject (or *All subjects*), previous or model, year, file; publish. No chapter |
| Current affairs quiz | Quizzes → type **Current affairs** with a date; shown from that date for 7 days. Leave the exam empty to show it for every exam |
| Exam dates | Exam dates: type from the official notice, tick **Show to learners** |
| Revision cards | Revision cards: pick the chapter and type, paste one card per line (`question \| answer \| Malayalam question \| Malayalam answer`; answer writing may start with the marks), tick **Show to learners** |
| Past question practice | Nothing extra: published past questions with options appear by year |
| Formula sheets | Study materials → kind **Formula and definition sheet** (PDF) |

Mock tests are **premium by default**: untick *Premium only* for free papers. PDF papers are free by default; premium ones carry the learner's watermark.
The app lists timed and PDF papers together under **Previous and model papers**, newest year first; subject chips show that subject's PDF papers (timed papers have no subject). The learner web app lists only timed papers so far.
Upload real papers only after their reuse terms are confirmed.

## API

| Endpoint | Use |
|---|---|
| `GET /mock-tests?paperType=ANY\|PREVIOUS\|MODEL&examSlug=` | papers, newest year first |
| `GET /study-materials?kind=QUESTION_PAPER&examSlug=&subjectId=` | PDF papers with `paperType` and `paperYear`, newest year first |
| mock result and review | now include `subjects[]` (right, wrong, skipped, score, max) |
| `GET /questions/pyq/most-asked?trackSlug=` | chapters by number of past questions |
| `GET /questions/pyq/practice?trackSlug=&year=&topicId=` | up to 100 past questions without answers, plus year counts; premium ones only for subscribers |
| `POST /questions/pyq/:id/check {selectedKeys}` | right or wrong, correct keys, explanation |
| `GET /revision-cards/decks?trackSlug=&kind=FLASH\|ANSWER\|VIVA`, `GET /revision-cards?topicId=&kind=` | published cards of published chapters |
| `/admin/revision-cards` (`content.publish`, audit logged) | add up to 200 at once, show, hide, delete |
| `GET /quizzes/current-affairs?examId=` | latest quiz of the last 7 days, or null |
| `GET /exam-notices?trackSlug=`, `POST/DELETE /exam-notices/:id/follow` | dates and reminders |
| `/admin/exam-notices` (`content.publish`, audit logged) | manage dates |
| `GET /study-materials?kind=FORMULA_SHEET&examId=` | sheets |
| `POST /me/coach/final-plan {trackSlug}` | 30 planner tasks: weak, then most asked chapters; a full paper every 7th day. Running it again replaces unfinished tasks |

Reminders run at 9:00 IST, 3 days and 1 day before a followed date (off when `DAILY_LOOP_CRON_ENABLED=false`).
The A+ target is kept on the phone and compares with quiz accuracy; it is not a grade prediction.

A card marked **Got it** returns after 1, 3, 7, then 30 days; **Again** returns it tomorrow (`POST /revision-cards/:id/review {known}`, `GET /revision-cards/due`). Learners with due cards get one reminder at 18:00 IST.
Wrong past-practice answers go into the mistake book. `GET /questions/pyq/practice` also returns `chapters` for the filter.
Daily challenge: the exam's daily quiz; `GET /quizzes/:id/ranking?district=` ranks first attempts by score then time, nicknames only, with parental consent for children.
The marks calculator runs on the phone: theory marks needed = target % of (theory + CE/practical maximum) − CE/practical marks. Its shared picture carries no name.
