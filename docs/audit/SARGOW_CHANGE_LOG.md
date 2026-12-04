# Sargow change log

Audit date: 2026-12-04. Branch `master`, commit `76ce190` (same as `origin/master`).

Reconstructed from 166 commits reachable from HEAD. Dates are commit dates as recorded in Git.

## Milestones

| Dates | Change | Commits (date) | Modules | Validation now |
|---|---|---|---|---|
| 2026-11-13 to 11-15 | Rename to Sargow; study material kinds, upload and mobile viewers | `1dba70d` (2026-11-13), `118263e` (2026-11-15), `b410923` (2026-11-15) | api, admin, mobile | Unit tests pass; viewers not run on a device |
| 2026-11-19 | Admin console rebuild P0-P4: shell, users, content workflow, builders, revenue | `8dc69e8` (2026-11-19), `3d717f1` (2026-11-19), `7ca300c` (2026-11-19), `0749759` (2026-11-19), `de0cd45` (2026-11-19), `0b6ddfc` (2026-11-19) | admin, api | Playwright 80/80 |
| 2026-11-20 to 11-21 | Website, waitlist, engagement and ads; tagline change | `15d32ea` (2026-11-20), `6bdf05e` (2026-11-20), `0aea896` (2026-11-20), `9997de3` (2026-11-21) | website, api, admin, mobile | Website tests pass; deployed site lacks the later deletion page |
| 2026-11-22 to 11-25 | FCM HTTP v1, family links and consent, daily loop, care/partner/diary, panel-managed classes | `d8da08c` (2026-11-22), `2771c81` (2026-11-22), `8249eae` (2026-11-22), `2a2c0d4` (2026-11-22), `0235937` (2026-11-24), `a06bdc9` (2026-11-25) | api, mobile, admin, website | Unit tests pass; push and consent not run end to end |
| 2026-11-28 to 11-30 | Mobile redesign, mistake book, quiz player rework, learner web app, tester content | `6197705` (2026-11-28), `c9f57be` (2026-11-29), `ae07096` (2026-11-29), `452b864` (2026-11-29), `2430a86` (2026-11-30) | mobile, api, learner | Tests pass; learner web unverified |
| 2026-12-04 | Question reports, Daily 10, guest play, study plan, private media, Google button | `87b4bd1` (2026-12-04), `7220cfc` (2026-12-04) | api, mobile, admin | Component level |
| 2026-12-04 | Password reset, account deletion, child-safe leaderboard names | `a3abf09` (2026-12-04) | api, mobile, website | Reset and deletion pass locally; web deletion page not live (SG-004) |
| 2026-12-04 | Lockout, password re-entry, roles, sessions, settings, maintenance mode | `830a574` (2026-12-04) | api, admin | Lockout and re-entry exercised; maintenance mode not toggled |
| 2026-12-04 | Remaining admin pages rebuilt, legacy styles and demo data removed, XP levels, devices screen, Devices tab crash fix | `76ce190` (2026-12-04) | admin, api, mobile, docs | Tests and Playwright pass; CRM saves not clicked |

## Migrations

- `20261208090000_leaderboard_nickname`, `20261208100000_otp_purpose`, `20261208110000_account_deletion`, `20261209090000_security_settings`, `20261209100000_xp_levels`: applied locally and, per the owner's terminal output on 2026-12-04, to Neon. The seed run that followed was not confirmed to finish.
- No unfinished migration found locally.

## Superseded or removed

- Admin legacy stylesheet, mock data, demo-data toggle and old feature pages removed in `76ce190`.
- Tagline "Learn Today · Lead Tomorrow" replaced (`9997de3`).
- Old navy/marigold design tokens superseded by brand v2.

## Uncommitted work

Remediation patch of 2026-12-04 (SG-001, SG-002, SG-004, SG-008, SG-009): OTP codes never returned; payment stub limited to isolated local runs; `purchasable` flag and app notice; website deletion link; API lint and spec type cleanup (formatting touches many files); language applied at onboarding and sign-in. Not committed or deployed.

Baseline note:

Only `apps/learner/wrangler.jsonc` and a research video, both untracked. The audit reports themselves are new and uncommitted.

## Limits

- Commit dates were not independently checked; no intent or authorship is inferred.
- Merge commits and squashed pull requests hide intermediate states.
- Reverts were not searched commit by commit.
- Milestones marked component level or unverified above have no end-to-end evidence.
