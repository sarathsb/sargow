# Sargow: next steps (13 Nov 2026)

Ranked. Each item gets its own plan when we start it. Source: `docs/PROJECT_REVIEW_AND_ROADMAP.md` §3.2, §5 and §7, checked against the code today.

| # | Step | Why now | Who | Plan |
|---|---|---|---|---|
| 0 | Commit the app icon work (46 files, uncommitted) | It's done and verified | You: say "commit" | — |
| 1 | **Bulk question import (CSV → DRAFT)** | No content, no learners. Editors can't add 200 questions a day one form at a time | Me | [2026-11-13-question-bulk-import.md](2026-11-13-question-bulk-import.md) |
| 2 | Release signing key + Play Console account | Play rejects debug-signed builds; the key can't be changed later | You make the keystore; I wire `key.properties` | to write |
| 3 | Password reset and OTP delivery (email + SMS/WhatsApp provider) | Users get locked out today | You pick a provider (MSG91 / 2Factor / Resend); I build it | to write |
| 4 | In-app payments (`razorpay_flutter`, or a Play Billing decision) | Premium can't be bought from the phone | You decide web checkout vs Play Billing | to write |
| 5 | Push (FCM HTTP v1 + `firebase_messaging`) | Daily quiz and class reminders need it; the legacy FCM key API is shut down | You create a Firebase project | to write |
| 6 | Launch basics: account deletion, privacy policy, DPDP consent screens, Sentry, daily DB backup | Play Store requirements plus the law for under-18 users | Me, plus your policy text | to write |
| 7 | Online classes before launch: recording for minors (self-hosted Jitsi + Jibri), automatic refunds, teacher KYC and payouts | Recording minors' classes is a launch blocker (`docs/live-classes.md`) | Me, plus a server to host Jitsi | to write |
| 8 | Content: Kerala PSC taxonomy seed, PYQ tagging UI, explanations required before publish | Needs step 1 first | Me, plus 2–3 content editors | to write |

Things only you can do: create the signing keystore, the Play Console, Firebase and Razorpay accounts, choose an OTP provider, and recruit content editors.
