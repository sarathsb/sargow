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
- Home: `PartnerCard` below the Today card (partner, stage, streak, shields; before picking, an invitation). `/partner` picks and names. Strings are in English and Malayalam.

## Not built yet (rest of plan step 2)
Parent pause of a streak during exams or illness, Study Promise, Memory Garden, My Study Room, Daily Diary, Parent's Cheer. The partner does not talk or use the AI yet.
