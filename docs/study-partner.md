# Study partner and streak shields

Plan step 2, first slice (see the Sargow product plan). Every learner picks one of four study partners and names it. The partner grows with the learner's streak, and streak shields protect the streak on a missed day.

## Study partner
- Four partners: Pencho the Pencil, Deepu the Lamp, Vezhu the Hornbill, Kiran the Kite (`PartnerKind`). The server stores the kind; the app draws it. The drawings are emoji placeholders until the artwork exists.
- `GET /me/partner` returns `{ partner | null, kinds, streak, longestStreak, shields, maxShields, shieldEveryDays }`. `PUT /me/partner { kind, nickname }` picks or renames (one partner per learner, table `study_partners`).
- **Nickname rules** (`modules/partner/nickname.ts`, checked on the server, never trusted from the app): 1 to 12 letters, English or Malayalam, single spaces between words. No digits, symbols, links or phone numbers. A blocked-word list (English and Malayalam, matched after removing spaces and punctuation) refuses rude names. Errors: 400 with code `NICKNAME_EMPTY`, `NICKNAME_TOO_LONG`, `NICKNAME_BAD_CHARACTERS` or `NICKNAME_NOT_ALLOWED`. The list is a first filter: extend `BLOCKED` as moderators find more. The nickname is shown only to the learner (a squad will see it later), never on a public board.
- **Growth** has five stages from the longest streak: 0, 3, 7, 14 and 30 days. The partner never shrinks when a streak breaks.

## Streak shields
- Earned by studying, never bought: one shield each time the streak reaches a multiple of 7 days, up to 3 held (`SHIELD_EVERY_DAYS`, `MAX_STREAK_SHIELDS` in `progress/learner-tracking.ts`; column `user_streaks.shields`).
- A shield covers one missed day. Studying after a gap of N missed days keeps the streak going only if the learner holds at least N shields; they are used up automatically. Too few shields: the streak restarts at 1 and the shields are kept.
- The streak shown (`displayStreak`) already counts shields: a streak that shields can still cover is shown as alive.
- `nextStreakWithShields` is the one function that moves a streak (the only streak writer is `advanceStreak`).

## App
- **Floating partner** (`features/partner/presentation/floating_partner.dart`, drawn over the home tabs in `HomeShell`, never over the quiz player): the partner bobs and tilts while idle, hops every ~11 s (squash on landing), grows a little with each stage, and shows a streak badge. Drag it and it settles on the nearer screen edge (position kept on the phone as `partner_float_pos`); tap it and it hops and says something true to the streak, with Open (goes to `/partner`) and Hide (hidden until the app restarts). It hides while the keyboard is open, in demo mode, before a partner is picked and when the call fails, and it stands still when the phone asks for reduced motion.
- Home: `PartnerCard` below the Today card (partner, stage, streak, shields; before picking, an invitation). `/partner` picks and names. Strings are in English and Malayalam.

## Result celebrations
`features/celebration/result_celebration.dart`: one full-screen pop-up for the end of a quiz or game, with the learner's own partner (the painted `Mascot`) reacting. A win has turning light rays, falling confetti, a bouncing partner, a score ring that counts up and stars that pop in one by one. A loss is gentle: soft rain, a sad partner with a tear, and a kind line in the partner's voice. It always has a primary button and an optional secondary one, and tapping a button returns `CelebrationChoice`.
- Wired into: the quiz and mock result screen (outcome and stars from the share of marks), Daily Brain Knot, Vallam Race (win or lose, Row again), Path (reached the nest, Next place) and the end of Word Pairs, Spell It and Balloon Pop.
- Stands still (no motion, final values at once) when the phone asks for reduced motion. `celebrationsEnabledProvider` switches it off in tests.
- Not yet: the async battle result (shown in the battle list only) and XP on the quiz pop-up, because the submit response does not carry XP.

## Study Promise
- An if-then plan made once: "When I get home from school / from tuition, after my evening snack, before dinner, I study with <partner> for 5, 10, 15, 20 or 30 minutes." Picked from lists, never typed, so nothing unsafe can be entered (`study_promises`, `PUT` / `DELETE /me/promise`; the promise also comes back in `GET /me/partner`).
- The app shows it on the partner card and edits it on `/partner`. The reminder at that moment and the weekly "did it work" check are not built yet.

## Daily Diary
- Three short prompts a day (what I learned, what was hard, one good thing), up to 300 letters each, one page per India day, only today and yesterday editable (`diary_entries`, `GET /me/diary`, `PUT` / `DELETE /me/diary/:date`).
- **Private by design:** only the learner's own routes exist. No parent, teacher or admin route reads a diary, and the parent privacy dashboard shows only how many pages exist.
- The app keeps a 4-digit PIN on the phone (salted SHA-256 in secure storage, 5 wrong tries lock it for a minute, forgotten at sign-out). It keeps a sibling out of the diary; the server rule above is the real protection.
- The partner answers a saved page kindly with a fixed message (no AI). Spotting a child in distress is not built; the plan requires a counsellor-reviewed flow first.

## Sargow Care in the app
Eye care tint (off / evenings 6 PM-6 AM IST / always), text size (normal, large, larger) and the 20-20-20 eye break (every 20 minutes on a chapter, skippable) are in Settings; choices are kept on the phone. Night Quiet (no pushes 10 PM-7 AM IST) is enforced by the server.

## Not built yet (rest of plan step 2)
Parent pause of a streak during exams or illness, Parent's Cheer, and the reminder for the Study Promise.

## Memory Garden, My Study Room, Sunday Care Report

- **Memory Garden** (`GET /me/garden`, `modules/garden`): one plant per practised, published chapter (`UserTopicProgress`). Review interval from mastery: <30 → 1 day, <50 → 3, <70 → 7, <85 → 14, else 30 (IST days). HEALTHY until due, THIRSTY when due, WILTING a full interval overdue. Any quiz on the chapter updates `lastPracticedAt`, which waters it. Open `/garden` in the app or learner web panel, then select a plant to open the chapter.
- **My Study Room** (`/room` in the app and learner web panel): items unlock at longest streak 0/3/7/14/21/30/60. The desktop Study Partner page links to the room and Memory Garden.
- **Sunday Care Report** (`DailyLoopScheduler.sendWeeklyReports`, cron `0 18 * * 0` IST, off with `DAILY_LOOP_CRON_ENABLED=false`): one push + in-app row per parent per week with each ACTIVE child's days studied, minutes and tasks from the last 7 `DailyStudyLog` days. Skips quiet hours; idempotent via advisory lock + `week:` key. Eye breaks are device-only and not included.
