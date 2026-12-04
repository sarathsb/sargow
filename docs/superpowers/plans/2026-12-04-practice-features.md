# Sargow: practice features (4 Dec 2026)

Source: comparison with PSC Rank (psc.dhilber.com, public pages only), checked against Sargow's code and docs. "Today" means what a code search found; Sargow was not run, so confirm each gap when its design starts. Each item gets its own design and plan.

## Before launch (1 Jan 2027)

| # | Feature | Today | Requirement |
|---|---|---|---|
| 1 | Report a wrong question from quiz review and PYQ, with an admin queue | `Report` table only; no question endpoint or button found | FR-CNT-08, FR-ADM-05 |
| 2 | Real Kerala PSC previous-year questions, LDC and LGS first | Tester packs are AI-written practice questions | FR-CNT-04 |
| 3 | Source and key status on every past question | `year` and `source` fields only | FR-CNT-11 |
| 4 | Automatic Daily 10 per exam | No job found that creates the daily quiz | FR-ASM-02, FR-ASM-10 |

Before item 2: confirm the reuse terms for Kerala PSC papers and keys, and have a person check the imported answers. Item 3 should land first, so imports carry their source.

## Next

| # | Feature | Requirement |
|---|---|---|
| 5 | Guest Daily 10 before sign-up | FR-ASM-11 |
| 6 | Google sign-in | FR-AUTH-01 |
| 7 | Mock test rank and percentile | FR-ASM-05 |
| 8 | District leaderboard, optional to join; nickname only for under-18s | FR-LDR-02, FR-LDR-03 |
| 9 | Internal answer-key review queue | FR-ADM-09 |

## Later

| # | Feature | Requirement |
|---|---|---|
| 10 | Public question pages by paper and topic | FR-CNT-12 |
| 11 | Share a Daily 10 score | FR-ASM-12 |

Not planned: an automatic public "AI disagrees with the official key" page.

## Status (4 Dec 2026, uncommitted)

| # | State |
|---|---|
| 1, 3, 4, 5, 7, 8, 11 | Built |
| 6 | API only; app button needs OAuth client IDs and native setup |
| 9 | Reason filter on reported questions; no staff-raised flag |
| 2 | Not done: needs confirmed reuse terms and the paper files. Import columns are ready |
| 10 | Not done: needs real content, and publishing answers would leak keys of questions used in live quizzes |
