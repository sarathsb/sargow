# Public website (sargow.in)

`apps/website` is the public coming-soon site for **https://sargow.in**. People reach it from Instagram and Facebook videos. It says the app is coming, explains what the name Sargow means, and collects early-access sign-ups.

It is a static site: Vite + TypeScript with no UI framework, GSAP for scroll animation and Three.js for the 3D scene. It has no admin code, no login and no organization ID, and it only calls the endpoints listed below. It builds and deploys on its own, separately from the admin panel and the API.

```
npm run dev:website      # http://localhost:5174 (also /sslc/, /psc/ and their /ml/ twins)
npm run build:website    # tsc + vite build → apps/website/dist (6 pages: 3 English + 3 Malayalam)
npm run test:website     # vitest: form validation, waitlist client, attribution, i18n keys, Malayalam pre-render
```

## What's on the page

Messaging follows the **"Sargow – Product & Business Plan"** doc (Nov 2026): Kerala's learning network that connects student, parent, tuition teacher and centre in one daily loop; launch on **1 January 2027** (Android); closed beta for tuition centres 1–25 December 2026. Only launch-scope features are presented as launching; later ones carry a "Later in 2027" label. Prices are not shown (the plan says they are still being tested).

| Section | What it says | What moves |
|---|---|---|
| Intro | | Logo pops in, "SARGOW" scrambles in, curtain slides up (~1.5 s) |
| Hero | "Your teacher, your parents and you. On the same page." + launch badge | Headline rises letter by letter; 3D glass star; **live countdown to 1 Jan 2027 IST** (hidden without JS and after launch) |
| 01 Why | Free videos are everywhere; what is missing is one place that ties teacher, parents and practice | Words light up as you scroll |
| 02 The name (`#meaning`) | "Sargow means friend of learning" + reading the logo | Pinned on desktop; the 3D logo assembles |
| 03 How it works (`#how`) | The daily loop (teacher assigns → student practises → parent sees → teacher adjusts) + the four roles at launch | A ring draws itself and lights steps 1–4 |
| 04 Journey | KG → PG and beyond | Pinned horizontal scroll |
| Subjects marquee | | Speed and skew follow scrolling |
| 05 Why different | Own teacher, Pravasi parent view, English/Malayalam (Manglish later), free centre tools, syllabus-mapped, textbook scan (later) | 3D tilt cards |
| 06 Study partner | Pencho, Deepu, Vezhu, Kiran; launch bond features; AI-safety line | Emblems bob gently; cards rise |
| 07 Sargow Care | The six launch Care features + Sunday Care Report | Cards rise |
| 08 Live & Arcade | 8 PM live quiz, Study Squads, the three launch games, 15-minute cap | Pulsing live badge; tilt cards |
| 09 For centres (`#centres`) | Free forever centre tools; December beta; **"Bring your centre" button preselects "Tuition centre" in the form** | Chips rise |
| 10 Promises | No pressure calls, no loans/EMIs, prices upfront, real scores, no ads for children, data in parents' control | Checklist rises |
| 11 Early access (`#join`) | Waitlist form (roles: student, parent, tuition teacher, tuition centre) | Particles gather behind the form |
| 12 FAQ | Launch date, phones (2 GB RAM), free?, parents abroad, Malayalam, child safety, centres joining | |

The partner emblems are simple original line drawings in `index.html`; swap in the brand kit's partner artwork when it exists.

Also: a scroll progress bar, labels that scramble in, magnetic buttons, a custom cursor ring (mouse only) and a static film-grain overlay. The 3D scene dims behind text-heavy sections. Smoothed scrolling (ScrollSmoother) runs only on `high` devices with a mouse; everywhere else the browser scrolls natively, which stays smooth on weak phones.

**Code:**
- `src/scene/sargowScene.ts`: the Three.js scene, rebuilt from the logo's own SVG paths.
- `src/motion.ts`: every GSAP / ScrollTrigger animation. Scroll animations only write numbers into the scene's `state`, and the scene eases toward them every frame.
- `src/main.ts`: language routing, the form and analytics. It loads the scene and motion as separate chunks after the page is usable.

### Performance and fallbacks

| Situation | What the visitor gets |
|---|---|
| Desktop, 8+ cores | `high`: antialiasing, bloom, glass crystals with real transmission, 2,600 particles, pixel ratio up to 2, ScrollSmoother |
| Phone, touch, small screen or ≤4 cores | `low`: no bloom or transmission, 900 particles, pixel ratio up to 1.25, native scrolling |
| Any device that drops under ~45 fps | The frame-rate governor in `sargowScene.ts` steps down every 1.5 s: bloom off → resolution 1x → half the particles and crystals → 3D off (static logo, same layout) |
| No WebGL2, under 2 GB memory, or Save-Data on | Same animations, static logo instead of 3D |
| `prefers-reduced-motion` or Save-Data | No intro, no pinning, no smooth scroll: a normal readable page (`boot.js` leaves out `html.motion`) |
| JavaScript off | Full content in plain HTML; the form needs JS |

- **Bundle:** about 10 KB of gzipped JS loads first. GSAP (~58 KB) and Three.js (~155 KB) are lazy chunks, so the text paints before any of it.
- **Kept cheap on purpose:** no `backdrop-filter` over the 3D canvas (cards use solid translucent fills), no blend modes, no animated grain, no CSS blur in scroll animations, and the crystal ring turns as one group instead of updating 150 instances per frame. Measured at 60 fps (worst frame 17 ms) on a full-page scroll at desktop and phone sizes.
- **Slow loads:** a fail-safe in `boot.js` removes the loader after 4 s. If the animation chunks arrive after that, the hero appears without the intro.
- **Layout:** the pinned name section only pins at 900 px and wider. On phones it scrubs while scrolling past, because the copy wouldn't fit one screen.

## SEO

- **Focus keywords.** Sargow starts with **SSLC** (Class 10, Kerala board) and **Kerala PSC**, so those are the search terms the site targets. Each has its own page, because one homepage can't rank for both.
- **Six real pages.**

  | English | Malayalam | Targets |
  |---|---|---|
  | `/` | `/ml/` | Brand, "SSLC & Kerala PSC preparation app" |
  | `/sslc/` | `/ml/sslc/` | "Kerala SSLC preparation", SCERT notes, previous-year questions, mock tests |
  | `/psc/` | `/ml/psc/` | "Kerala PSC preparation app in Malayalam", daily quizzes, current affairs |

  Malayalam pages are generated at build time by `src/localize.ts` (`PAGES` lists the pages), each with its own title, description, canonical URL, `og:*` tags and `lang="ml"`, and internal links that stay in Malayalam. Every pair lists the other with `hreflang` (`en-IN`, `ml-IN`, `x-default`), and so does `public/sitemap.xml`.
- **Internal links.** The navbar and footer on every page link to SSLC, Kerala PSC, How it works and For centres. The homepage's "First, SSLC and Kerala PSC" cards link to both exam pages, and each exam page has a breadcrumb back to the home page.
- **Language switch.** The switch is a normal link. A saved choice only redirects the home page `/`; an explicit `/ml/` link always opens in Malayalam. Old `?lang=ml` links redirect to `/ml/` and keep their UTM labels. Crawlers always get the page they asked for, because nothing auto-redirects on browser language.
- **Structured data.** The homepage has `Organization` (with `knowsAbout`: Kerala SSLC, Kerala PSC), `WebSite` and `FAQPage`. Exam pages have `WebPage`, `BreadcrumbList` and their own `FAQPage`. FAQ JSON-LD is in English on both language versions.

### Exam pages

`sslc/index.html` and `psc/index.html` are plain HTML. Their header, sign-up form and footer match `index.html`, so change all three pages together. Their forms carry `data-default-interest` (`school` / `competitive`), which preselects the exam. Copy lives in `src/i18n.ts` under `sslc.*`, `psc.*`, `h.*`, `pp*`, `sq*`/`sa*` and `pq*`/`pa*`; page meta under `sslc.meta.*` and `psc.meta.*`. To add another exam page: add it to `PAGES` in `src/localize.ts`, create `<id>/index.html`, add its keys, and add both URLs to the sitemap.

### Helping the pages rank (outside the code)

1. Verify `sargow.in` in Google Search Console and submit `https://sargow.in/sitemap.xml`. Then use **URL inspection → Request indexing** for `/sslc/`, `/psc/`, `/ml/sslc/` and `/ml/psc/`.
2. Link to the exam pages, not only the homepage. Use `sargow.in/sslc/` in SSLC reels and `sargow.in/ml/psc/` in Malayalam PSC posts, with UTM tags as above.
3. Ask partner tuition centres to link to Sargow from their own sites or Google Business profiles. Local links from Kerala education sites count most.
4. After launch, add the Play Store link and real screenshots. New content (an SSLC exam guide or PSC current-affairs posts) gives Google more pages to rank, but only publish what you can keep up to date.
- **Social previews.** `public/brand/og-image.png` (1200×630) is used for `og:image` and `twitter:card=summary_large_image`. It also ships `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` and `site.webmanifest`.
- **Crawlability.** All copy is in the HTML: animations only move it and never inject it. `robots.txt` points to the sitemap.

**Regenerating the share image and icons.** Their sources are `og/og-card.html` and `og/icon.html`. Run `npm run dev:website`, open `/og/og-card.html` at 1200×630 and `/og/icon.html` at 512, 192 and 180 px, then screenshot each into `public/brand/`. They are renders of the master mark. The master SVG still lives only in `apps/admin/public/favicon.svg`.

## Copy and brand

- **Copy:** English and Malayalam in `src/i18n.ts`. Elements tagged `data-i18n="key"` get their text from there; `i18n.test.ts` checks that every key exists in both languages. Malayalam is split by words, never by characters, so conjuncts stay intact.
- **Brand:** colours and type follow `docs/design/brand.md`, in a dark navy theme. The logo SVG is **not copied**: a Vite plugin serves `apps/admin/public/favicon.svg` at `/brand/sargow-mark.svg` and writes it into `dist/brand/`.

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

## Family join page and Android App Links

- **Join page.**  is where a parent without the app lands from a shared family-invite link. Source:  +  (an extra Vite input; deliberately not in , so no SEO twin and no sitemap entry). It is , bilingual client-side (en default; ml via  or a Malayalam browser; EN/മലയാളം toggle), shows the code as  with a Copy button, three install steps, a Play Store button ( in ) and the 7-day expiry note. A missing or malformed code shows a calm "link looks incomplete" state and no code. The code is never sent to analytics, the title or logs. Codes are 8 characters from , matching the API and the app.
- **Routing.** Workers static assets cannot do 200 rewrites, so  302s  (and ) to .  is a real page, so there is no loop; opened alone it shows the incomplete-link state. Checked with 
╭──────────────────────────────╮
│ Did you mean "wrangler dev"? │
╰──────────────────────────────╯

wrangler

COMMANDS
  wrangler docs [search..]        📚 Open Wrangler's command documentation in your browser
  wrangler complete [shell]       ⌨️ Generate and handle shell completions

  wrangler email                  Manage Cloudflare Email services [open beta]

ACCOUNT
  wrangler auth                   🔐 Manage authentication
  wrangler login                  🔓 Login to Cloudflare
  wrangler logout                 🚪 Logout from Cloudflare
  wrangler whoami                 🕵️ Retrieve your user information

COMPUTE & AI
  wrangler agent-memory           🧠 Manage Agent Memory namespaces [private beta]
  wrangler ai                     🤖 Manage AI models
  wrangler ai-search              🔍 Manage AI Search instances [open beta]
  wrangler browser                🌐 Manage Browser Run sessions [open beta]
  wrangler containers             📦 Manage Containers
  wrangler delete [name]          🗑️ Delete a Worker from Cloudflare
  wrangler deploy [path]          🆙 Deploy a Worker to Cloudflare
  wrangler deployments            🚢 List and view the current and past deployments for your Worker
  wrangler dev [script]           👂 Start a local server for developing your Worker
  wrangler dispatch-namespace     🏗️ Manage dispatch namespaces
  wrangler flagship               🚩 Manage Flagship apps and feature flags [open beta]
  wrangler init [name]            📥 Initialize a basic Worker
  wrangler pages                  ⚡️ Configure Cloudflare Pages
  wrangler preview [script]       👀 Create a Preview deployment of the current Worker [open beta]
  wrangler queues                 📬 Manage Workers Queues
  wrangler rollback [version-id]  🔙 Rollback a deployment for a Worker
  wrangler secret                 🤫 Generate a secret that can be referenced in a Worker
  wrangler setup                  🪄 Setup a project to work on Cloudflare
  wrangler tail [worker]          🦚 Start a log tailing session for a Worker
  wrangler triggers               🎯 Updates the triggers of your current deployment [experimental]
  wrangler types [path]           📝 Generate types from your Worker configuration
  wrangler versions               🫧 List, view, upload and deploy Versions of your Worker to Cloudflare
  wrangler vpc                    🌐 Manage VPC [open beta]
  wrangler workflows              🔁 Manage Workflows

STORAGE & DATABASES
  wrangler artifacts              🧱 Manage Artifacts namespaces and repos [open beta]
  wrangler basin                  🏞️ Manage Basin products
  wrangler d1                     🗄️ Manage Workers D1 databases
  wrangler hyperdrive             🚀 Manage Hyperdrive databases
  wrangler k2                     ⛰️ Manage K2 streams [open beta]
  wrangler kv                     🗂️ Manage Workers KV Namespaces
  wrangler r2                     📦 Manage R2 buckets & objects
  wrangler secrets-store          🔐 Manage the Secrets Store [open beta]
  wrangler vectorize              🧮 Manage Vectorize indexes

NETWORKING & SECURITY
  wrangler cert                   🪪 Manage client mTLS certificates and CA certificate chains used for secured connections [open beta]
  wrangler mtls-certificate       🪪 Manage certificates used for mTLS connections
  wrangler tunnel                 🚇 Manage Cloudflare Tunnels [experimental]
  wrangler turnstile              🛡️ Manage Turnstile widgets [alpha]

GLOBAL FLAGS
  -c, --config          Path to Wrangler configuration file  [string]
      --cwd             Run as if Wrangler was started in the specified directory instead of the current working directory  [string]
  -e, --env             Environment to use for operations, and for selecting .env and .dev.vars files  [string]
      --env-file        Path to an .env file to load - can be specified multiple times - values from earlier files are overridden by values in later files  [array]
  -h, --help            Show help  [boolean]
      --install-skills  Install Cloudflare skills for detected AI coding agents before running the command  [boolean] [default: false]
      --profile         Use a specific auth profile  [string]
  -v, --version         Show version number  [boolean]

Please report any issues to https://github.com/cloudflare/workers-sdk/issues/new/choose after a build.
- **App Links.**  lists  with the placeholder fingerprint . **Before release, replace it with the real SHA-256** of the release signing certificate:  (use the  line, colon-separated). If the app uses Play App Signing, use the app-signing key SHA-256 from Play Console → Setup → App signing instead (add the upload key too if you also sideload builds).  serves the file as  with a 1-hour cache. Until the placeholder is replaced, Android will not open the app from the link and the page is shown instead.
- The CSP is unchanged (no inline scripts; the page only uses ).

## Family join page and Android App Links

- **Join page.** `/join/<code>` is where a parent without the app lands from a shared family-invite link. Source: `apps/website/join/index.html` + `src/join.ts` (an extra Vite input, deliberately not in `PAGES`, so no Malayalam twin and no sitemap entry). It is `noindex,nofollow`, bilingual client-side (English by default; Malayalam via `?lang=ml` or a Malayalam browser; an EN / മലയാളം toggle), shows the code as `ABCD 2345` with a Copy button, three install steps, a Play Store button (`PLAY_STORE_URL` in `join.ts`) and the 7-day expiry note. A missing or malformed code shows a calm "link looks incomplete" state and no code. The code is never sent to analytics, the title or logs. Codes are 8 characters from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`, matching the API and the app.
- **Routing.** Workers static assets cannot do 200 rewrites, so `public/_redirects` 302s `/join/:code` (and `/join/:code/`) to `/join/?c=:code`. `/join/` is a real page, so there is no loop; opened alone it shows the incomplete-link state. Verified with `npx wrangler dev` after a build.
- **App Links.** `public/.well-known/assetlinks.json` lists `com.sargow.app` with the placeholder fingerprint `REPLACE_WITH_RELEASE_SHA256`. **Before release, replace it with the real SHA-256** of the release signing certificate: `keytool -list -v -keystore <release.jks>` (use the `SHA256:` line). If the app uses Play App Signing, use the app-signing certificate SHA-256 from Play Console → Setup → App signing instead (list the upload key too if you also install upload-signed builds). `_headers` serves the file as `application/json` with a one-hour cache. Until the placeholder is replaced, Android will not open the app from the link and the join page shows instead.
- The CSP is unchanged: the page has no inline scripts.

## Still to do

- Swap the generated share image for a designer-made one if you have it (same path and size).
- A native Malayalam speaker should review `src/i18n.ts`.
- A privacy policy page before the waitlist goes live.
