import { en } from '../content/en';
import { ml } from '../content/ml';
import type { Block, Content, Lang, PageId, Qa } from '../content/types';
import { CHECKED, EMAIL, SITE, WEB_APP, pageIds, pathFor, type Settings } from './config';
import { cell, letter, logoStrip, strip, weave, weekLine, type Motif } from './line';
import { schema } from './schema';

export const contents: Record<Lang, Content> = { en, ml };
export interface Assets { head: string; tail: string }
interface View { page: PageId; lang: Lang; t: Content; settings: Settings }

const esc = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const mark = `<svg width="36" height="36" viewBox="4 1 56 60" aria-hidden="true" fill="currentColor"><path d="M32 2.5 34.3 9.7 41.5 12 34.3 14.3 32 21.5 29.7 14.3 22.5 12 29.7 9.7Z"/><circle cx="23" cy="27" r="4.2"/><path d="M9 22c5 7 11 10 16.5 11.5 1.8 5 2.2 9.6 3.2 15C22 44.5 16 38.5 13.5 32 12 28.5 10.5 25.5 9 22Z"/><circle cx="41" cy="27" r="4.2"/><path d="M55 22c-5 7-11 10-16.5 11.5-1.8 5-2.2 9.6-3.2 15C42 44.5 48 38.5 50.5 32 52 28.5 53.5 25.5 55 22Z"/><path d="M7 51.500c9.500-3.600 18-2.600 25 3.500 7-6.100 15.500-7.100 25-3.500" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/></svg>`;
const art: Record<Exclude<PageId, 'home'>, Motif> = { sslc: 'curve', psc: 'bubbles', parents: 'house', teachers: 'tick', about: 'star' };

const navPages = ['sslc', 'psc', 'parents', 'teachers', 'about'] as const;

function links({ page, lang, t }: View) {
  const classes = `<a href="${pathFor('home', lang)}#classes">${esc(t.common.classes)}</a>`;
  return navPages.map((id) => `<a href="${pathFor(id, lang)}"${id === page ? ' aria-current="page"' : ''}>${esc(t.pages[id].nav)}</a>${id === 'psc' ? classes : ''}`).join('');
}

function header(view: View) {
  const { page, lang, t } = view;
  const other = lang === 'en' ? 'ml' : 'en';
  return `<a class="skip" href="#main">${esc(t.common.skip)}</a>
<header class="header"><div class="wrap header-row">
<a class="logo" href="${pathFor('home', lang)}">${mark}<span lang="en">Sargow</span></a>
<nav class="nav" aria-label="${esc(t.common.pages)}">${links(view)}</nav>
<a class="lang${lang === 'en' ? ' native' : ''}" href="${pathFor(page, other)}" hreflang="${other}" lang="${other}" data-lang="${other}" aria-label="${esc(t.common.langLabel)}">${t.common.langName}</a>
<details class="menu"><summary aria-label="${esc(t.common.menu)}"><span></span></summary><nav aria-label="${esc(t.common.menu)}">${links(view)}</nav></details>
</div></header>`;
}

/** The main action is the Play Store once a listing exists, and the web version until then. */
function actions({ t, settings }: View, extra = '', web = WEB_APP) {
  const main = settings.playUrl
    ? `<a class="button lit" href="${esc(settings.playUrl)}" data-cta="play">${esc(t.common.play)}</a><a class="button plain" href="${web}" data-cta="web">${esc(t.common.web)}</a>`
    : `<a class="button lit" href="${web}" data-cta="web">${esc(t.common.start)}</a>${extra}`;
  return `<div class="actions">${main}</div>`;
}

function footer(view: View) {
  const { lang, t, settings } = view;
  const social = settings.social.map((url) => `<li><a href="${esc(url)}" rel="noopener">${new URL(url).hostname.replace(/^www\.|\.com$/g, '').replace(/^./, (c) => c.toUpperCase())}</a></li>`).join('');
  return `<footer class="footer"><div class="wrap footer-row">
<div><p><strong lang="en">Sargow</strong></p><p>${esc(t.common.footerLine)} ${esc(t.common.adsLine)}</p></div>
<nav aria-label="${esc(t.common.pages)}"><ul>
${navPages.map((id) => `<li><a href="${pathFor(id, lang)}">${esc(t.pages[id].nav)}</a></li>`).join('')}
<li><a href="/privacy/">${esc(t.common.privacy)}</a></li><li><a href="/delete-account/">${esc(t.common.deletion)}</a></li><li><a href="mailto:${EMAIL}">${esc(t.common.contact)}</a></li>${social}
</ul></nav></div></footer>`;
}

function faq(items: Qa[], t: Content) {
  return `<section class="faq"><div class="wrap faq-layout"><h2 class="title">${esc(t.common.faq)}</h2><div>
${items.map(({ q, a }) => `<details><summary><h3 style="font:inherit;letter-spacing:inherit">${esc(q)}</h3></summary><p>${esc(a)}</p></details>`).join('\n')}
</div></div></section>`;
}

function finale(view: View) {
  const { t } = view;
  return `<section class="finale" id="start"><div class="wrap finale-copy"><h2>${esc(t.home.endTitle)}</h2><p>${esc(t.home.endText)}</p>${actions(view)}</div>${logoStrip}</section>`;
}

function phone(image: string, alt: string, lazy = true) {
  return `<img src="/screens/${image}.webp" width="540" height="1140" alt="${esc(alt)}"${lazy ? ' loading="lazy"' : ''} decoding="async">`;
}

function contactForm({ t }: View) {
  const f = t.home.form;
  const error = (name: string) => `<span class="error" id="e-${name}" data-error="${name}" hidden></span>`;
  return `<section class="reply" id="contact"><div class="wrap reply-layout"><div><h2 class="title">${esc(f.title)}</h2><p class="lede">${esc(f.lede)}</p><p class="reply-mail">${esc(f.question)} <a href="mailto:${EMAIL}">${EMAIL}</a></p></div>
<form id="reply-form" novalidate data-messages="${esc(JSON.stringify({ ...f.errors, submit: f.submit, sending: f.sending, done: f.done, closed: f.closed }))}">
<label class="field"><span>${esc(f.name)}</span><input name="name" autocomplete="name" maxlength="80" required aria-describedby="e-name">${error('name')}</label>
<label class="field"><span>${esc(f.contact)}</span><input name="contact" inputmode="email" autocomplete="tel" maxlength="254" required aria-describedby="h-contact e-contact"><small id="h-contact">${esc(f.contactHint)}</small>${error('contact')}</label>
<fieldset class="field roles" aria-describedby="e-role"><legend>${esc(f.role)}</legend><div>${f.roles.map(([value, label]) => `<label><input type="radio" name="role" value="${value}"><span>${esc(label)}</span></label>`).join('')}</div>${error('role')}</fieldset>
<label class="trap" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
<label class="check"><input type="checkbox" name="consent" aria-describedby="e-consent"><span>${esc(f.consent)}</span></label>${error('consent')}
<button class="button" type="submit">${esc(f.submit)}</button><p class="form-status" role="status"></p></form></div></section>`;
}

function home(view: View) {
  const { t, lang, settings } = view;
  const h = t.home;
  return `<section class="hero"><div class="wrap hero-copy"><h1><span>${esc(h.h1)}</span> <small>${esc(h.h1Sub)}</small></h1></div>
<div class="wrap hero-foot"><div><p>${esc(h.lede)}</p>${actions(view, `<a class="button plain" href="#app">${esc(h.seeApp)}</a>`)}</div>${letter}</div></section>

<section class="app" id="app"><div class="wrap"><h2 class="title">${esc(h.appTitle)}</h2><p class="lede">${esc(h.appLede)}</p></div>
<div class="phones">${weave}<ul>${h.screens.map((screen) => `<li>${phone(screen.image, screen.title)}<h3>${esc(screen.title)}</h3><p>${esc(screen.text)}</p></li>`).join('')}</ul></div></section>

<section class="levels" id="classes"><div class="wrap"><h2 class="title">${esc(h.levelsTitle)}</h2><p class="lede">${esc(h.levelsLede)}</p></div>
<ol class="level-line">${h.levels.map((level) => { const live = settings.open.includes(level.code); return `<li class="${live ? 'open' : ''}">${cell(level.art)}<h3>${esc(level.name)}</h3><p>${esc(level.text)}</p><b>${esc(live ? h.open : h.soon)}</b></li>`; }).join('')}</ol></section>

<section class="sheet-section"><div class="wrap sheet-layout"><div class="sheet-head"><h2 class="title">${esc(h.sheetTitle)}</h2><p class="lede">${esc(h.sheetLede)}</p></div>
<div class="sheet" data-right="${esc(h.right)}" data-wrong="${esc(h.wrong)}" data-score="${esc(h.score)}">
${h.questions.map((item) => `<fieldset class="question" data-answer="${item.answer}"><legend>${esc(item.q)}</legend><div class="options">${item.options.map((option, index) => `<button type="button" class="option" aria-pressed="false"><span class="bubble" aria-hidden="true">${'ABCD'[index]}</span>${esc(option)}</button>`).join('')}</div>
<details class="why"><summary>${esc(h.answerLabel)}</summary><p>${esc(item.options[item.answer])}. <span>${esc(item.why)}</span></p></details></fieldset>`).join('\n')}
<div class="sheet-end"><p role="status" data-default="${esc(h.sheetEnd)}">${esc(h.sheetEnd)}</p><a class="button" href="${WEB_APP}#/try" data-cta="quiz">${esc(h.sheetCta)}</a></div></div></div></section>

<section class="contents"><div class="wrap"><h2 class="title">${esc(h.insideTitle)}</h2><p class="lede">${esc(h.insideLede)}</p>
<div class="chapters">${h.chapters.map((chapter) => `<section class="chapter"><h3>${esc(chapter.title)}</h3><dl>${chapter.items.map(([name, text]) => `<div><dt>${esc(name)}</dt><dd>${esc(text)}</dd></div>`).join('')}</dl></section>`).join('\n')}</div></div></section>

<section class="wrap day" id="day"><h2 class="title">${esc(h.dayTitle)}</h2><p class="lede">${esc(h.dayLede)}</p>
<div class="steps"><i class="day-line" aria-hidden="true"></i><ol>${h.steps.map((step) => `<li class="step"><time>${esc(step.time)}</time><div><h3>${esc(step.title)}</h3><p>${esc(step.text)}</p></div></li>`).join('\n')}</ol></div></section>

<section class="wrap exams" aria-label="SSLC, Kerala PSC">
<a class="exam" href="${pathFor('sslc', lang)}"><h2>${esc(t.pages.sslc.nav)}</h2><p>${esc(h.exams.sslc)} ${settings.open.includes('HS') ? '' : esc(h.exams.sslcSoon)} <span>${esc(h.exams.more)}</span></p></a>
<a class="exam" href="${pathFor('psc', lang)}"><h2>${esc(t.pages.psc.nav)}</h2><p>${esc(h.exams.psc)} <span>${esc(h.exams.more)}</span></p></a></section>

<section class="people wrap">
<div class="person"><div><h2>${esc(h.parentTitle)}</h2>${h.parentText.map((text) => `<p>${esc(text)}</p>`).join('')}<p><a href="${pathFor('parents', lang)}">${esc(h.parentLink)}</a></p></div>
<figure class="example"><div class="slip"><h3>${esc(h.card.title)}</h3>${h.card.rows.map(([name, value]) => `<div class="row"><span>${esc(name)}</span><b>${esc(value)}</b></div>`).join('')}<div class="row"><span>${esc(h.card.week)}</span></div>
${weekLine([0.55, 0.8, 0.4, 0.95, 0.7, 1, 0.3])}<div class="days" aria-hidden="true">${h.card.days.map((day) => `<span>${esc(day)}</span>`).join('')}</div></div><figcaption>${esc(h.card.note)}</figcaption></figure></div>
<div class="person flip"><div><h2>${esc(h.teacherTitle)}</h2>${h.teacherText.map((text) => `<p>${esc(text)}</p>`).join('')}<p><a href="${pathFor('teachers', lang)}">${esc(h.teacherLink)}</a></p></div>
<figure class="example"><div class="register"><table><caption>${esc(h.register.title)}</caption><tbody>${h.register.rows.map(([name, state, tone]) => `<tr><th scope="row">${esc(name)}</th><td class="${tone}">${esc(state)}</td></tr>`).join('')}</tbody></table></div><figcaption>${esc(h.register.note)}</figcaption></figure></div></section>

<section class="name"><div class="wrap"><p id="name">${esc(h.name)}</p><a href="${pathFor('about', lang)}">${esc(h.nameLink)}</a></div></section>
${faq(h.faq, t)}
${contactForm(view)}`;
}

function block({ heading, text, list, table, source }: Block, t: Content) {
  const [first, ...rest] = text;
  return `<section class="block"><h2>${esc(heading)}</h2><div><p>${esc(first)}</p>
${table ? `<table class="facts"><tbody>${table.map(([name, value]) => `<tr><th scope="row">${esc(name)}</th><td>${esc(value)}</td></tr>`).join('')}</tbody></table>` : ''}
${list ? `<ul class="ticks">${list.map(([name, value]) => `<li><b>${esc(name)}</b> ${esc(value)}</li>`).join('')}</ul>` : ''}
${rest.map((line) => `<p>${esc(line)}</p>`).join('')}
${source ? `<p class="source">${esc(t.common.source)}: ${esc(source.label)}. ${source.links.map(([name, url]) => `<a href="${esc(url)}" rel="noopener">${esc(name)}</a>`).join(', ')}</p>` : ''}</div></section>`;
}

function inner(view: View, id: Exclude<PageId, 'home'>) {
  const { t, lang, settings } = view;
  const page = t.pages[id];
  const mail = id === 'teachers' ? `<div class="actions"><a class="button" href="${pathFor('home', lang)}#contact" data-cta="centre">${esc(t.home.form.title)}</a><a class="button plain" href="${WEB_APP}" data-cta="web">${esc(t.common.open)}</a></div>`
    : actions(view).replace('button lit', 'button');
  const checked = new Intl.DateTimeFormat(lang === 'ml' ? 'ml-IN' : 'en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(CHECKED));
  return `<section class="page-hero"><div class="wrap"><nav aria-label="Breadcrumb"><ol class="crumbs"><li><a href="${pathFor('home', lang)}">${esc(t.common.home)}</a></li><li aria-current="page">${esc(page.nav)}</li></ol></nav>
<h1>${esc(page.h1)}</h1><p class="lede">${esc(page.lede)}</p>${page.status && !settings.open.includes('HS') ? `<p class="status">${esc(page.status)}</p>` : ''}${mail}</div>
${strip(art[id])}</section>
<div class="wrap prose">${page.blocks.map((item) => block(item, t)).join('\n')}
${id === 'sslc' || id === 'psc' ? `<p class="updated">${esc(t.common.updated)}: <time datetime="${CHECKED}">${checked}</time></p>` : ''}</div>
${faq(page.faq, t)}`;
}

export function renderPage(page: PageId, lang: Lang, settings: Settings, assets: Assets) {
  const t = contents[lang];
  const view: View = { page, lang, t, settings };
  const { title, description } = page === 'home' ? t.home.meta : t.pages[page].meta;
  const url = SITE + pathFor(page, lang);
  const image = `${SITE}/brand/og-${lang}.png`;
  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title><meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}"><link rel="alternate" hreflang="en" href="${SITE}${pathFor(page, 'en')}"><link rel="alternate" hreflang="ml" href="${SITE}${pathFor(page, 'ml')}"><link rel="alternate" hreflang="x-default" href="${SITE}${pathFor(page, 'en')}">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1"><meta name="theme-color" content="#16bde0">
<meta property="og:type" content="website"><meta property="og:site_name" content="Sargow"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${image}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:locale" content="${lang === 'ml' ? 'ml_IN' : 'en_IN'}"><meta property="og:locale:alternate" content="${lang === 'ml' ? 'en_IN' : 'ml_IN'}"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/brand/sargow-mark.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/brand/apple-touch-icon.png"><link rel="manifest" href="/site.webmanifest">
${assets.head}
<script type="application/ld+json">${schema(page, lang, t, settings)}</script></head>
<body class="${lang}">${header(view)}
<main id="main">${page === 'home' ? home(view) : inner(view, page)}
${finale(view)}</main>
${footer(view)}
${assets.tail}</body></html>`;
}

export function sitemap() {
  const alternates = (page: PageId) => (['en', 'ml'] as const).map((lang) => `<xhtml:link rel="alternate" hreflang="${lang}" href="${SITE}${pathFor(page, lang)}"/>`).join('') + `<xhtml:link rel="alternate" hreflang="x-default" href="${SITE}${pathFor(page, 'en')}"/>`;
  const rows = pageIds.flatMap((page) => (['en', 'ml'] as const).map((lang) => `<url><loc>${SITE}${pathFor(page, lang)}</loc><lastmod>${CHECKED}</lastmod>${alternates(page)}</url>`));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${rows.join('\n')}\n<url><loc>${SITE}/privacy/</loc></url>\n</urlset>\n`;
}

/** A plain-text copy of the facts for AI tools that ask for it. Harmless, but no study shows it helps ranking. */
export function llmsText() {
  const about = en.pages.about.blocks.find((item) => item.table)?.table ?? [];
  return `# Sargow\n\n> ${en.home.faq[0].a}\n\n${about.map(([name, value]) => `- ${name}: ${value}`).join('\n')}\n\n## Pages\n\n${pageIds.map((page) => {
    const meta = page === 'home' ? en.home.meta : en.pages[page].meta;
    return `- [${meta.title}](${SITE}${pathFor(page, 'en')}): ${meta.description} Malayalam: ${SITE}${pathFor(page, 'ml')}`;
  }).join('\n')}\n\n## Questions\n\n${en.home.faq.map(({ q, a }) => `### ${q}\n\n${a}`).join('\n\n')}\n`;
}
