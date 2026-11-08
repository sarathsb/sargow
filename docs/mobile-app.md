# Mobile app structure

Built from the design canvas (`docs/design/project/`). Tokens live in `lib/core/theme/app_theme.dart`.

The app is for learners first. The **Institute** tab is an add-on that only students linked to an institute see.
Feature flows with diagrams: `docs/feature-flows/index.html` (published at https://claude.ai/artifact/LPHW6QFx7scFdcwgmV2eiL).

## Navigation

Bottom tabs: **Home · Learn · Practice · Classes · Me**. **Institute** appears only for users linked to an organization (`hasInstituteProvider`).

Pushed over the tabs: `/chapter/:trackSlug/:topicId`, `/feed`, `/ai`, `/leaderboard`, `/mock`, `/progress`, `/planner`, `/bookmarks`, `/settings`, `/premium`.

## How a class connects to content

The levels and classes on Home and Learn come from `lib/core/catalog/education_catalog.dart`. Each one has an `Exam.slug`. **Publishing an exam with that slug in the admin makes the class live.** Until then it shows "Content is on its way".

| Level | Slug pattern | Example |
|---|---|---|
| KG, LP, UP, HS | `ker-scert-<class>-<en\|ml>` | `ker-scert-10-en`, `ker-scert-lkg-ml` |
| HSS | `ker-hse-<1\|2>-<stream>-<en\|ml>` | `ker-hse-2-science-en` |
| UG, PG | `ug-<programme>`, `pg-<programme>` | `ug-bcom` |
| Skills | `skill-<course>` | `skill-german-a1` |
| Competitive | Any published exam (`GET /exams`) | |

Admins create these under **Content → Classes & exams** in the admin panel. Competitive lists published exams with `level = COMPETITIVE`. This is a bridge until the fuller curriculum model in `architecture/DATABASE_ARCHITECTURE.md` §8 ships.

Chapter content comes from `GET /study-materials?topicId=` (a `materialType` of `TEXT` or starting with `NOTE` goes under Notes), `GET /quizzes?topicId=` and `GET /questions/pyq?topicId=` (published questions with an exam year).

## Live data or demo only

| Feature | Signed in | Demo mode |
|---|---|---|
| Home, Practice, quiz player, mock tests, leaderboard, Me, blogs | Live API | Sample data |
| Classes, chapters, notes, materials | Live API (empty until content is published) | Sample data |
| Previous-year questions, news, current affairs, GK, blog likes and comments | Live API (empty until published) | Sample data |
| Online classes and teacher booking (FR-LIV, FR-TCH) | Live API (see `live-classes.md`); paid sessions use a test payment on dev servers | Sample data; nothing is booked |
| Mithru AI (FR-AI) | "Coming soon" | Canned replies |

Never fall back to sample data when an API call fails.

"Continue learning" on Home is the last chapter opened on this device, stored in `shared_preferences`.

## Known backend gaps found in live testing

- **Level stays at 1:** XP adds up, but nothing raises `UserXp.level`.
- **Files can't be opened:** a material with an attached file shows "File attached", but the app has no way to open it yet.

## Streaks and topic progress

Written by `recordAttemptTracking` in `apps/api/src/modules/progress/learner-tracking.ts`, inside the transaction that claims a quiz or mock attempt, so a retried submit can't count twice.

- **Streak:** one study day counts once. Days roll over at midnight IST. An attempt with every question skipped doesn't count. A stored streak shows as 0 once a full day has been missed (`displayStreak`).
- **Topic progress:** answered questions only, per the question's topic. Focus areas list topics under 70% on Home and under 60% on Progress.
