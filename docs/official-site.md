# Official website (sargow.in from 1 January 2027)

`apps/site` replaces the early-access site (`apps/website`). Both deploy to the same Cloudflare Worker, so **deploying this one takes the early-access site down**. Until launch day, only preview it.

```
npm run dev:site      # http://localhost:5176
npm run build:site    # apps/site/dist
npm run test:site     # pages, both languages, links, structured data, join and delete-account pages
```

## Launch day

1. Publish what the site promises. Kerala PSC (LDC) is live; Class 10 was not on 24 December 2026. When it is, build with `$env:VITE_OPEN_LEVELS='COMPETITIVE,HS'`. That list of group codes decides which classes the home page marks open; without `HS` the site says the SSLC chapters are being added.
2. Build with the live settings (PowerShell, from the repo root). Leave out the Play line if there is no listing yet: every button then opens vidhya.sargow.in.
   ```powershell
   $env:VITE_API_BASE_URL='https://api.sargow.in/api/v1'; $env:VITE_ANALYTICS_ENDPOINT='https://api.sargow.in/api/v1/analytics/events'
   $env:VITE_WAITLIST_ENDPOINT='https://api.sargow.in/api/v1/public/waitlist'
   $env:VITE_PLAY_STORE_URL='<Play listing URL>'
   npm run build:site
   ```
3. `Set-Location apps/site; npx wrangler deploy` (Sargow Cloudflare account; check with `npx wrangler whoami`).
4. In Google Search Console and Bing Webmaster Tools, submit `https://sargow.in/sitemap.xml` and request indexing for `/`, `/sslc/`, `/psc/` and their `/ml/` twins.
5. Undo, if needed: deploy `apps/website` again.

The "Ask us to write back" form (`src/client/reply.ts`) saves to the same waitlist as the early-access form, so messages show in the admin panel under Waitlist. Without `VITE_WAITLIST_ENDPOINT` it is switched off and says to email instead. Before launch, export the early-access list (`/admin/waitlist/export`) and tell those people first.

## Design

**Idea:** one line. It writes അ, the first letter a Malayali child writes, leaves the page and comes back as each stage of learning (a boat, numbers, a leaf, a curve, a benzene ring, a pulse, a PSC bubble, a speech bubble), and ends as the Sargow logo.

| Token | Value | Rule |
|---|---|---|
| `--night` `#071b35`, `--royal` `#1255a5`, `--sky` `#16bde0`, `--dusk` `#6a2fb3`, `--paper` `#f5f7fa` | Brand kit | Whole sections take one colour. On sky, text and buttons are navy |
| Type | Anek Malayalam, 430 to 780 | One family drawn for both scripts. A choice for this site; the brand kit still says Montserrat |
| Shape | Buttons 12px, app screens 26px, paper 3px | Paper has square corners |

**The line** (`src/render/line.ts`): every drawing starts and ends at the same height, so neighbours join into one line; a test checks this. To add one, start with `M0 160H` and end with `h300` or `H300`.

**App screens** (`public/screens/*.webp`, 540x1140) are real captures of the mobile app with sample data. Retake them when those screens change.

**Motion** (`src/client/motion.ts`): the hero letter is CSS. After that GSAP draws each line as you reach it, raises the phones and brightens one paragraph. Native scrolling, nothing pinned. It loads when the page is idle, and not at all with reduced motion or Save-Data. Without JavaScript everything is drawn and readable.

**Speed**, measured 24 December 2026 on the built site as a phone on slow 4G with a 4x slower CPU: largest paint 0.7 to 0.9 s (`/`), about 1.05 s (`/ml/`), 0.76 s (`/sslc/`); layout shift 0; scrolling 60 fps. The stylesheet is inline, English pages load one 39 KB font, and the first paint lays out only the first screen (`.laid-out` in `site.css`). These are lab numbers; check Search Console for real visitors.

## Pages and copy

`/`, `/sslc/`, `/psc/`, `/parents/`, `/teachers/`, `/about/`, each with an `/ml/` twin. Copy lives in `src/content/en.ts` and `ml.ts`, and a test fails if one language says more than the other. `/join/`, `/delete-account/` and `/privacy/` are carried over from `apps/website`.

**Exam facts go stale.** The SSLC and PSC pages show their sources and a "last checked" date (`CHECKED` in `src/render/config.ts`). Re-check them before changing that date. **Language claims:** on 24 December 2026 most live questions had no Malayalam text, so the site says the menus are in both languages and the questions mostly in English. Update that answer as translations are published. In doubt when written: the SSLC marks table comes from the 2025 scheme, and no subject-wise 2027 timetable is shown because the published lists disagreed.

## Search and AI answers

- Every page is static HTML with its own title, description, canonical link and `hreflang` pair. Inner-page headings are questions and the first sentence answers them.
- Structured data: Organization, WebSite, WebPage, BreadcrumbList, MobileApplication. No ratings, because there are none. No FAQPage, because Google stopped showing FAQ results in May 2026.
- `robots.txt` allows all crawlers, including the ones AI assistants use. To refuse AI training, disallow `GPTBot`, `ClaudeBot`, `Google-Extended` and `Applebot-Extended`; that does not affect search.
- `llms.txt` is generated because it is free. Studies up to 2026 found no effect on citations.
- What moves rankings from here is outside the code: useful exam pages kept up to date, links from Kerala schools and centres, and a Play listing with real reviews.

**Share images** (`public/brand/og-en.png`, `og-ml.png`) are screenshots of the cards `src/render/og.ts` writes, at 1200x630.
