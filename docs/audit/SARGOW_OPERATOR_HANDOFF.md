# Sargow operator handoff (2026-12-04)

Patch state: uncommitted changes on top of `master` `76ce190`. Nothing was deployed, rotated or changed in any hosted service.

Render deploys `master` automatically, so pushing the patch deploys the API.

## Before you deploy

- **Email:** the hosted API has no SMTP settings in `render.yaml`. After this patch, password reset, email OTP and web account deletion answer 503 "Email is not configured" until `SMTP_HOST` is set.
- **Purchases:** buying premium and paid class bookings answer 503 until Razorpay keys are set. The learner web app (`apps/learner`, not edited) still expects the stub and will show an error.
- **OTP sign-in is now real:** with SMTP set, `/auth/otp/request` mails a code that signs in (or creates) the account for that address, staff included, without the password. No client calls it today. Decide whether to keep it open.
- **Local testing:** add `ALLOW_PAYMENT_STUB=true` to your `apps/api/.env`. The stub is now off unless set, and needs a local database.

## SG-001 and SG-002: settings to inspect on Render

| Setting | Safe state |
|---|---|
| `ALLOW_OTP_DEBUG` | Delete it. The patched code ignores it. **Until the patch is live, set it to `false` now.** |
| `ALLOW_PAYMENT_STUB` | `false`. Until the patch is live this is what closes the stub. |
| `RENDER` | Set by Render itself; the patch relies on it. Do not override. |
| `DATABASE_URL` | Remote Neon host (also keeps the stub off). |
| `NODE_ENV` | `production` before real users (needs the other production settings, see `infra/DEPLOY.md`). |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Set to a real sender with a verified domain. |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Empty (free beta) or real test keys. |

Clean up what the open state may have allowed:

1. Change all staff passwords and revoke all sessions. Review accounts for resets or sign-ins you do not recognise.
2. Look for payments whose provider order id starts with `order_stub_`. Subscriptions they created **stay active** after the patch; decide whether to end them.

Checks after deploy, with your own test account: forgot password returns only `sent: true` and the code arrives by email; `/subscription/plans` shows `purchasable: false` (free beta); creating a subscription returns 503.

## SG-003: rotate the Neon credential

Places that hold it:

| Holder | Setting |
|---|---|
| Render service `sargow-api` | `DATABASE_URL` (pooled) |
| Your PC, root `.env.local` (gitignored, per `infra/DEPLOY.md`) | `DATABASE_URL`, `DATABASE_URL_UNPOOLED` |
| Your PC, any shell where you set `$env:DATABASE_URL`, plus its history and scrollback | pooled or direct string |

The admin panel, website and app do not connect to the database. CI configuration holds no database string. Check the Neon console for any other integration.

Order:

1. Note the current Render value location; plan for a short API outage.
2. Reset the database role password in the Neon console.
3. Update Render `DATABASE_URL` with the new pooled string and redeploy.
4. Update or delete the local `.env.local` values; close old terminals and clear their history.
5. Confirm: `/api/v1/health/ready` reports the database ok, a test sign-in works, and the old string no longer connects.

If step 5 fails, recheck the Render value (pooled host, `pgbouncer=true`). Never paste the string into chat or reports.

## SG-004: close the hosted 404

Deploy the **website** (Cloudflare Worker `sargow-website`), not the API:

1. Build with `VITE_API_BASE_URL=https://<api host>/api/v1` set, plus your usual website variables. Without it the page loads but says the form is not available.
2. `npx wrangler deploy` from `apps/website`.
3. On Render, add `https://sargow.in` and `https://www.sargow.in` to `CORS_ORIGINS`.
4. Needs the patched API and SMTP. Then check `https://sargow.in/delete-account/` returns 200 and a test account can be scheduled for deletion.

## SG-005: privacy policy and terms (open)

No approved text exists in the repository. The owner must supply, with legal review (users include minors, DPDP): privacy policy, terms, grievance contact. Publish at `sargow.in/privacy/` and `sargow.in/terms/` (proposed paths), link them from the website footer, app sign-up and the Play listing. Keep open until approved and live.

## SG-007: durable media (open, suspected)

Not changed. `render.yaml` sets no `STORAGE_DRIVER`, so uploads go to the container disk. Needed: an S3 or R2 bucket, the `S3_*` settings, then upload a file, redeploy, and open it again.

## Evidence still needed

| Area | Evidence |
|---|---|
| Android | Sign-up, Malayalam at onboarding and after app restart, Home, Learn, Settings, quiz, premium notice, deletion, on a phone or emulator |
| Hosted auth and email | Reset and OTP mail received; no code in any response or Render log; old sessions rejected |
| Deletion | Public page returns 200; request scheduled; removal job runs after 30 days (queues are off on this deployment, so confirm what runs it) |
| Media | File survives a redeploy |
| Real payments | Provider sandbox purchase, failure, pending and webhook cases on a device (SG-006) |
| CI | Green run on the pushed revision |
