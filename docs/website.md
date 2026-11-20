# Public website (sargow.in)

`apps/website` is the public coming-soon site for **https://sargow.in**. People reach it from Instagram and Facebook videos. It says the app is coming, explains what the name Sargow means, and collects early-access sign-ups.

It is a static page (Vite + TypeScript, no framework, about 8 KB of gzipped JS). It has no admin code, no login and no organization ID, and it only calls the endpoints listed below. It builds and deploys on its own, separately from the admin panel and the API.

```
npm run dev:website      # http://localhost:5174
npm run build:website    # tsc + vite build → apps/website/dist
npm run test:website     # vitest: form validation, waitlist client, attribution, i18n keys
```

## What's on the page

| Section | Notes |
|---|---|
| Hero | "Your learning friend, from KG to PG", plus the Android-first coming-soon badge and the Malayalam tagline |
| The name (`#meaning`) | "Sargow means 'friend of learning'" (pitch deck cover note), what the logo shows (star, two learners, open book), and the tagline |
| What's coming (`#features`) | Seven planned features, labelled as planned. No mock screens or numbers presented as live. |
| Made for | Students, parents, teachers, institutions |
| Early access (`#join`) | Waitlist form, plus WhatsApp and social links when configured |
| FAQ | Launch timing, phones, Malayalam, child safety |

- **Copy:** English and Malayalam in `src/i18n.ts`. `index.html` carries the English text so the page works without JS and can be indexed. Elements tagged `data-i18n="key"` are swapped at runtime.
- **Language:** `?lang=ml` opens the page in Malayalam, which is handy for Malayalam posts. Otherwise the site uses the saved choice, then the browser language.
- **Brand:** colours and type follow `docs/design/brand.md`. The logo is **not copied**: a small Vite plugin (`vite.config.ts`) serves `apps/admin/public/favicon.svg` at `/brand/sargow-mark.svg` and writes it into `dist/brand/`. When the designer's master SVG replaces that file, the site picks it up automatically.

## Configuration (`apps/website/.env.example`)

All values are read at build time and are optional. Anything left unset is hidden, never faked.

| Variable | Effect |
|---|---|
| `VITE_WAITLIST_ENDPOINT` | `https://<api host>/api/v1/public/waitlist`. If unset, the button reads "Sign-ups opening soon", stays disabled, and the page asks people to follow the socials. |
| `VITE_ANALYTICS_ENDPOINT` | Existing public `POST /api/v1/analytics/events`. Anonymous events only (see below). |
| `VITE_INSTAGRAM_URL`, `VITE_FACEBOOK_URL`, `VITE_YOUTUBE_URL` | Follow links (https only) |
| `VITE_WHATSAPP_NUMBER` | Shows "Message us on WhatsApp" with a prefilled message in the page language |
| `VITE_CONTACT_EMAIL` | Contact link in the footer |

## Knowing where visitors come from

Tag every link you post with UTM labels, for example:

```
https://sargow.in/?utm_source=instagram&utm_medium=reel&utm_campaign=launch_teaser&utm_content=psc_video_1
https://sargow.in/?lang=ml&utm_source=facebook&utm_medium=video&utm_campaign=launch_teaser
```

- **What's kept:** `src/attribution.ts` stores the first-touch `utm_*` labels and the referrer **host** for the session. When there's no UTM tag, Instagram and Facebook in-app referrers (`l.instagram.com`, `lm.facebook.com`, ...) are mapped to a source.
- **What's dropped:** click IDs (`fbclid`, `gclid`) and full referrer URLs.
- **Sign-ups:** each sign-up carries its attribution, so you can count sign-ups per post.
- **Anonymous events** (only when `VITE_ANALYTICS_ENDPOINT` is set):
  - The events are `website_page_view`, `website_cta_click`, `website_language_changed`, `website_waitlist_joined` and `website_waitlist_failed`.
  - Each event carries `app: "website"` plus the attribution, sent with a random per-tab session ID.
  - Events never include a name, phone or email.
  - Nothing is sent when the browser sends Do Not Track or Global Privacy Control.
  - The endpoint is public and throttled (60/min), and it strips identity keys (`GrowthService.sanitizeAnalyticsProperties`).
- **No ad pixels:** there's no Meta Pixel or other ad tracker, because many visitors are under 18 (DPDP). Measure ad performance with UTM labels instead.
- **CORS:** the API must allow the site's origin. Add `https://sargow.in,https://www.sargow.in` to `CORS_ORIGINS` (Render env).
- **Test API:** the current Render API is a test setup (`NODE_ENV=development`, see `infra/DEPLOY.md`). Only point the analytics endpoint at it if you accept anonymous public events landing in that database.

## Waitlist backend (`apps/api/src/modules/waitlist`)

The waitlist is platform-level: it has no organization and is kept apart from the CRM's tenant-scoped `leads`. The `analytics/events` endpoint never holds contact details.

| Route | Access | What it does |
|---|---|---|
| `POST /api/v1/public/waitlist` | `@Public()`, throttled to 5/min per IP | Adds or refreshes a sign-up. Always returns 201 `{ accepted: true }`, for new and already-listed contacts alike, so it can't be used to check who signed up. |
| `GET /api/v1/admin/waitlist` | `waitlist.read` | Paged list. Filters: `role`, `interest`, `source` (a utm_source label, or `direct`), `contacted=yes\|no`, `search` (name, phone or email). |
| `GET /api/v1/admin/waitlist/summary` | `waitlist.read` | Total, last 7 days, contacted, and counts by source, by source + campaign, by role and by interest |
| `GET /api/v1/admin/waitlist/export` | `waitlist.read` | Streams a CSV with the same filters. Audited as `WAITLIST_EXPORTED`. |
| `PATCH /api/v1/admin/waitlist/:id` `{ contacted }` | `waitlist.manage` | Sets or clears `contactedAt` (audited) |
| `DELETE /api/v1/admin/waitlist/:id` | `waitlist.manage` | Erases a sign-up on request (DPDP). The audit row keeps no contact details. |

Request body sent by the website (`src/waitlist.ts`):

```json
{
  "name": "Anu Mol",
  "phone": "+919876543210",          // or "email"; exactly one
  "role": "student",                 // student | parent | teacher | institution
  "interest": "competitive",         // optional: school | higher-secondary | college | competitive | skills
  "language": "ml",                  // en | ml
  "consent": true,                   // must be the JSON literal true
  "consentVersion": "2026-11-20",    // CONSENT_VERSION in src/waitlist.ts; bump when the consent text changes
  "attribution": {
    "utmSource": "instagram", "utmMedium": "reel", "utmCampaign": "launch_teaser",
    "utmContent": "psc_video_1", "referrerHost": "l.instagram.com", "landingPath": "/"
  }
}
```

**Validation and storage (`WaitlistSignup`, table `waitlist_signups`):**
- **Input checks:**
  - Phones are normalized to `+91XXXXXXXXXX`, and only Indian mobile numbers are accepted. Emails are lower-cased.
  - `name` is cleaned and must be 2–80 characters.
  - Campaign labels can't be longer than 80 characters and only allow `[\w.\-+ ]`. `referrerHost` must be a bare host name.
  - Unknown fields get a 400, from the global `forbidNonWhitelisted`.
- **Uniqueness:** phone and email are each unique. A repeat sign-up updates the name, role and language, plus the interest when one is given. It also re-records consent and adds 1 to `signupCount`. The **first** sign-up's campaign is kept (first touch).
- **Consent:** `consentVersion` and `consentAt` record which consent text the person agreed to, and when.

**Deploying it:**
1. Apply the migration `20261120200000_public_waitlist` with `npx prisma migrate deploy`. Then re-run the seed so admin roles get `waitlist.read` and `waitlist.manage`.
2. Add `https://sargow.in,https://www.sargow.in` to `CORS_ORIGINS`.
3. Set `TRUST_PROXY=1` behind Render. Without it, `req.ip` is Render's load balancer, so every visitor shares one throttle bucket and the form would turn away real people. `render.yaml` already sets it.
4. Build the website with `VITE_WAITLIST_ENDPOINT=https://<api host>/api/v1/public/waitlist`.

The current Render API is a **test** setup (`NODE_ENV=development`, a free Neon database that sleeps when idle). That is fine for a first marketing push, but move the API to a production setup before storing a large list, and keep a regular CSV export as a backup.

## Hosting on Cloudflare (same setup as the admin panel)

`apps/website/wrangler.jsonc` deploys `dist/` as static assets. `public/_headers` adds security headers and a CSP (`connect-src 'self' https:`, so the API endpoints work), and `public/404.html` is the not-found page.

```powershell
npm run build:website      # with the VITE_* values set in apps/website/.env.local
cd apps/website; npx wrangler deploy
```

Then attach the domain:
1. Add `sargow.in` to Cloudflare. Your registrar changes the nameservers to Cloudflare's.
2. In Workers & Pages → `sargow-website` → Settings → Domains & Routes, add the custom domains `sargow.in` and `www.sargow.in`. Cloudflare creates the DNS records and the certificate.
3. Optionally redirect `www` to the apex with a Redirect Rule.

Any other static host (Netlify, Vercel, S3 + CloudFront) works too. Upload `dist/` and carry the headers over from `_headers`.

## Still to do

- A 1200×630 PNG share image (`og:image`) from the designer. Facebook and WhatsApp previews don't render SVG, so links show text-only cards until then.
- A native Malayalam speaker should review `src/i18n.ts`.
- A privacy policy page before the waitlist goes live.
