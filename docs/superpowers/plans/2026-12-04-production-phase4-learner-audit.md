# Phase 4: learner feature audit against the SRS

Date: 2026-12-04. This is a **spot check by code search**, not a full audit: not every one of the
104 "Must" requirements was verified. Treat anything not listed here as unchecked.

## Fixed in this pass

| Requirement | Gap | Fix |
|---|---|---|
| FR-LDR-04 | XP level never went up | `modules/progress/levels.ts` (`awardXp`), migration `20261209100000_xp_levels` backfills levels |
| FR-AUTH-02 | No signed-in devices list in the app | Settings → Signed-in devices (`features/devices`) |

## Apparent gaps still open

| Requirement | Gap |
|---|---|
| FR-AUTH-06 | Managed child profiles and PIN |
| FR-AUTH-08 | API does not reject institute admins signing in from mobile |
| FR-CNT-02 | Premium PDF watermark |
| FR-ASM-01 | Numeric, fill-in, short and long question types |
| FR-ASM-06 | Descriptive self-check and teacher marking |
| FR-LDR-04 | Badges |
| FR-LDR-03, FR-PRF-01 | Avatars |
| FR-NTF-01, FR-PRF-02 | Per-category notification preferences, user quiet hours |
| FR-PRF-02 | Data saver, video quality, download location |
| FR-SUB-02 | In-app Razorpay checkout (needs the owner's Razorpay account) |

## Admin console (phase 5): rebuild done

All platform and CRM pages use the new design in light and dark. `pages/FeaturePages.tsx`,
`styles/legacy.css`, the mock data and the admin demo-data toggle are deleted. Saving forms on the
rebuilt pages has not been clicked through, and the Playwright suite has not been run since.

