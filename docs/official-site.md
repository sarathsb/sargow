# Official website (sargow.in from 1 January 2027)

`apps/site` replaces the early-access site (`apps/website`). Both deploy to the same Cloudflare Worker, so deploying one replaces the other. **This one has been live since 31 December 2026**, built with `VITE_OPEN_LEVELS='COMPETITIVE,HS'` and no Play Store link; use the same settings for every update.

```
npm run dev:site      # http://localhost:5176
npm run build:site    # apps/site/dist
npm run test:site     # pages, both languages, links, structured data, join and delete-account pages
```

## Launch day

1. Publish what the site promises. Kerala PSC (LDC) is live; Class 10 was not on 24 December 2026. When it is, build with `$env:VITE_OPEN_LEVELS='COMPETITIVE,HS'`. That list of group codes decides which classes the home page marks open; without `HS` the site says the SSLC chapters are being added.
2. Build with the live settings (PowerShell, from the repo root). Leave out the Play line if there is no listing yet: every start button then opens sign-up at vidhya.sargow.in/#/register (its front page shows a sample student to anyone signed out).
   ```powershell
   $env:VITE_API_BASE_URL='https://api.sargow.in/api/v1'; $env:VITE_ANALYTICS_ENDPOINT='https://api.sargow.in/api/v1/analytics/events'
   $env:VITE_WAITLIST_ENDPOINT='https://api.sargow.in/api/v1/public/waitlist'
   $env:VITE_PLAY_STORE_URL='<Play listing URL>'
   npm run build:site
   ```
3. `Set-Location apps/site; npx wrangler deploy` (Sargow Cloudflare account; check with `npx wrangler whoami`).
4. In Google Search Console and Bing Webmaster Tools, submit `https://sargow.in/sitemap.xml` and request indexing for `/`, `/how-it-works/`, `/sslc/`, `/psc/` and their `/ml/` twins.
5. Undo, if needed: deploy `apps/website` again.

The "Ask us to write back" form (`src/client/reply.ts`) saves to the same waitlist as the early-access form, so messages show in the admin panel under Waitlist. Without `VITE_WAITLIST_ENDPOINT` it is switched off and says to email instead. Before launch, export the early-access list (`/admin/waitlist/export`) and tell those people first.

## Design

**Idea (redesigned 1 January 2027):** open with what Sargow is, then let people open a chapter and see what is inside. Fine line drawings stand for each visitor and each stage of learning, and end as the Sargow logo. The owner asked for a professional look, not a cartoon one: keep lines thin, and keep bright blocks, emoji and heavy rounded type off the page.

**One palette everywhere.** Navy, royal blue, white and light grey. Sky is only an accent (ticks, "Open now", the progress line). Green and red mean right and wrong, nothing else. Purple is not used on this site.

**The sample chapter** (`desk` in `pages.ts`, words in `home.desk`): notes, video, PDF, quiz, previous question, written answer and revision card for Lenses. It is radio buttons and CSS, so it needs no script, and every part shares one grid cell so the page never jumps. The ray diagram is to scale: f = 20 cm, object at 30 cm, image at 60 cm.

| Token | Value | Rule |
|---|---|---|
| `--night` `#071b35`, `--royal` `#1255a5`, `--deep` `#0d3f7d` (royal, darker), `--sky` `#16bde0`, `--mist` `#f3f6fa` (light grey) | Brand kit | White and light grey for reading; blue for the top and the ending; navy for the walk through the classes and the footer |
| Type | Montserrat, with Noto Sans Malayalam; 450 to 750 | The brand kit’s fonts, same as the app |
| Shape | Buttons 12px, panels 16px, app screens 26 to 34px inside a navy bezel | |

**The line** (`src/render/line.ts`): every drawing starts and ends at the same height, so neighbours join into one line; a test checks this. To add one, start with `M0 160H` and end with `h300` or `H300`.

**App screens** (`public/screens/*.webp`, 540x1140) are real captures of the mobile app with sample data. Retake them when those screens change.

**Motion** (`src/client/motion.ts`): the phone’s entrance, its two cards and the sample chapter (one marker slides between its parts) are CSS. After that GSAP draws each line as you reach it, raises headings line by line (`reveals()`; Malayalam headings rise whole, because a mask would cut tall letters), brings rows in one after another, and moves the phone and cards at different speeds as you leave the top. From 1000px wide, `walk()` turns "From the first letter to the first job" into one sideways walk: the section is made taller, `position: sticky` holds it, and scrolling moves the row. Smaller screens get a plain grid with every class visible. Page changes cross-fade in browsers that support it. GSAP loads when the page is idle, and not at all with reduced motion or Save-Data. Without JavaScript everything is drawn and readable.

**Speed**, measured 1 January 2027 on the local build (uncompressed HTML, so the live site should be a little faster) as a phone on slow 4G with a 4x slower CPU: largest paint 0.7 to 0.9 s (`/`), 1.1 s (`/ml/`), 0.8 s (`/sslc/`), 0.6 s (`/how-it-works/`); layout shift 0; scrolling 58 to 60 fps. Read the largest paint before scrolling: a script’s scroll does not stop the browser counting. The stylesheet is inline, English pages load one 40 KB font, and the first paint lays out only the first screen (`.laid-out` in `site.css`). These are lab numbers; check Search Console for real visitors.

## Pages and copy

`/`, `/how-it-works/`, `/sslc/`, `/psc/`, `/parents/`, `/teachers/`, `/about/`, each with an `/ml/` twin. The home page says what Sargow is, sends each visitor to their own page, opens a sample chapter, explains the five daily steps, walks through the classes, lists every feature by name, says what it costs each visitor (`home.cost`; prices themselves are shown only in the app) and gives four reasons to choose it (`why`; the sales-call line is a promise to keep). `/how-it-works/` is the full explanation: seven ideas with a picture each (`figureFor` in `pages.ts`), a day on Sargow, the full feature list, cost, language, offline, child safety and what Sargow does not do. Each idea is one or two short sentences (a test caps the length) with the rest behind "Tell me more"; the text is in the HTML either way, so search engines still read it. Copy lives in `src/content/en.ts` and `ml.ts` (`how.en.ts` and `how.ml.ts` for the explanation), and a test fails if one language says more than the other. `/join/`, `/delete-account/` and `/privacy/` are carried over from `apps/website`.

**The explanation repeats rules from the code.** If one changes, change the page too: mistake book 1, 7 and 30 days (`quizzes/mistakes.ts`), plan in half-hour steps with revision in the last 10 days (`docs/study-plan.md`), a shield every 7 days and memory garden intervals (`docs/study-partner.md`), who sees what (`docs/family-and-daily-loop.md`). The playable mistake book is `src/client/repeat.ts`.

**Chapter content.** The site shows everything a chapter can hold. On 31 December 2026 live chapters had only notes and a ten-question quiz; the owner is adding videos, PDFs, previous questions, written answers and revision cards, and Classes 8 and 9. Until then the line under the sample chapter (`home.desk.note`) says chapters are being filled one by one; keep it while that is true (a test checks it).

**Exam facts go stale.** The SSLC and PSC pages show their sources and a "last checked" date (`CHECKED` in `src/render/config.ts`). Re-check them before changing that date. **Language claims:** on 24 December 2026 most live questions had no Malayalam text, so the site says the menus are in both languages and the questions mostly in English. Update that answer as translations are published. In doubt when written: the SSLC marks table comes from the 2025 scheme, and no subject-wise 2027 timetable is shown because the published lists disagreed.

## Search and AI answers

- Every page is static HTML with its own title, description, canonical link and `hreflang` pair. Inner-page headings are questions and the first sentence answers them.
- Structured data: Organization, WebSite, WebPage, BreadcrumbList, MobileApplication. No ratings, because there are none. No FAQPage, because Google stopped showing FAQ results in May 2026.
- `robots.txt` allows all crawlers, including the ones AI assistants use. To refuse AI training, disallow `GPTBot`, `ClaudeBot`, `Google-Extended` and `Applebot-Extended`; that does not affect search.
- `llms.txt` is generated because it is free. Studies up to 2026 found no effect on citations.
- What moves rankings from here is outside the code: useful exam pages kept up to date, links from Kerala schools and centres, and a Play listing with real reviews.

**Share images** (`public/brand/og-en.png`, `og-ml.png`) are screenshots of the cards `src/render/og.ts` writes, at 1200x630.
