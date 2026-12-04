# Study coach: design

4 Dec 2026. Six features **approved** by the owner ("Plan all six").

## Why

The app already records quiz results, mistakes and study time. Students should be told what to do next from that, at no cost.

## Approaches

| Option | Trade-off |
|---|---|
| App only | no server change, but the app sees only 20 topics and cannot join mistakes to chapters |
| **One server calculation from existing data (chosen)** | no database change, testable rules |
| AI-written advice | uses the small free allowance and can be wrong |

## Features

1. **Focus today:** up to 3 chapters with the reason (accuracy, mistakes due, days not studied).
2. **7-day mistake plan:** one tap adds one 30-minute task a day to Today. No study plan needed.
3. **Study plan learns from mistakes:** weak chapters get more time when the plan is made or re-planned.
4. **Forgotten chapters:** done well, not practised for 14 days or more.
5. **Subject strength:** strong, average or weak, with chapters practised out of total.
6. **My week:** minutes, questions and accuracy against the 7 days before.

English and Malayalam, including the rest of the Progress screen. A new student sees "Take a quiz to get suggestions".

## Not doing

AI advice, score prediction, new notifications, parent view changes, database changes.
