import { en } from '../content/en';
import { ml } from '../content/ml';
import type { Block, Concept, Content, Lang, PageId, Qa } from '../content/types';
import { CHECKED, EMAIL, SIGN_UP, SITE, WEB_APP, pageIds, pathFor, type Settings } from './config';
import { cell, logoStrip, plants, strip, weave, weekLine, type Motif } from './line';
import { schema } from './schema';

export const contents: Record<Lang, Content> = { en, ml };
export interface Assets { head: string; tail: string }
interface View { page: PageId; lang: Lang; t: Content; settings: Settings }

const esc = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const mark = `<svg width="36" height="36" viewBox="4 1 56 60" aria-hidden="true" fill="currentColor"><path d="M32 2.5 34.3 9.7 41.5 12 34.3 14.3 32 21.5 29.7 14.3 22.5 12 29.7 9.7Z"/><circle cx="23" cy="27" r="4.2"/><path d="M9 22c5 7 11 10 16.5 11.5 1.8 5 2.2 9.6 3.2 15C22 44.5 16 38.5 13.5 32 12 28.5 10.5 25.5 9 22Z"/><circle cx="41" cy="27" r="4.2"/><path d="M55 22c-5 7-11 10-16.5 11.5-1.8 5-2.2 9.6-3.2 15C42 44.5 48 38.5 50.5 32 52 28.5 53.5 25.5 55 22Z"/><path d="M7 51.500c9.500-3.600 18-2.600 25 3.500 7-6.100 15.500-7.100 25-3.500" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/></svg>`;
const art: Record<Exclude<PageId, 'home'>, Motif> = { how: 'clock', sslc: 'curve', psc: 'bubbles', parents: 'house', teachers: 'tick', about: 'star' };

/** The top of every page, and the phone's own bar above it. */
const BLUE = '#1255a5';

const navPages = ['how', 'sslc', 'psc', 'parents', 'teachers', 'about'] as const;

function links({ page, lang, t }: View) {
  const classes = `<a href="${pathFor('home', lang)}#classes">${esc(t.common.classes)}</a>`;
  return navPages.map((id) => `<a href="${pathFor(id, lang)}"${id === page ? ' aria-current="page"' : ''}>${esc(t.pages[id].nav)}</a>${id === 'psc' ? classes : ''}`).join('');
}

function header(view: View) {
  const { page, lang, t, settings } = view;
  const other = lang === 'en' ? 'ml' : 'en';
  return `<a class="skip" href="#main">${esc(t.common.skip)}</a>
<header class="header"><div class="wrap header-row">
<a class="logo" href="${pathFor('home', lang)}">${mark}<span lang="en">Sargow</span></a>
<nav class="nav" aria-label="${esc(t.common.pages)}">${links(view)}</nav>
<a class="lang${lang === 'en' ? ' native' : ''}" href="${pathFor(page, other)}" hreflang="${other}" lang="${other}" data-lang="${other}" aria-label="${esc(t.common.langLabel)}">${t.common.langName}</a>
<a class="begin" href="${settings.playUrl ? esc(settings.playUrl) : SIGN_UP}" data-cta="header">${esc(t.common.begin)}</a>
<details class="menu"><summary aria-label="${esc(t.common.menu)}"><span></span></summary><nav aria-label="${esc(t.common.menu)}">${links(view)}</nav></details>
</div></header>`;
}

/** The main action is the Play Store once a listing exists, and the web version until then. */
function actions({ t, settings }: View, extra = '', web = SIGN_UP) {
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

function faq(items: Qa[], t: Content, facts: Block[] = []) {
  return `<section class="faq"><div class="wrap faq-layout"><h2 class="title">${esc(t.common.faq)}</h2><div>
${facts.map((item) => `<details><summary><h3 style="font:inherit;letter-spacing:inherit">${esc(item.heading)}</h3></summary><div>${blockBody(item, t)}</div></details>`).join('\n')}
${items.map(({ q, a }) => `<details><summary><h3 style="font:inherit;letter-spacing:inherit">${esc(q)}</h3></summary><p>${esc(a)}</p></details>`).join('\n')}
</div></div></section>`;
}

function finale(view: View) {
  const { t } = view;
  return `<section class="finale" id="start"><div class="wrap finale-copy"><h2>${esc(t.home.endTitle)}</h2><p>${esc(t.home.endText)}</p>${actions(view)}</div>${logoStrip}</section>`;
}

function phone(image: string, alt: string, first = false) {
  return `<img src="/screens/${image}.webp" width="540" height="1140" alt="${esc(alt)}"${first ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`;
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

/** The lens from the sample chapter, to scale: f = 20 cm, object at 30 cm, so the image is at 60 cm and twice as tall. */
const rays = `<path class="lens" d="M200 42Q226 130 200 218Q174 130 200 42Z"/><path class="axis" d="M24 130H446"/><path class="axis" d="M140 125V135M260 125V135M80 125V135M320 125V135"/><path class="thing" d="M110 130V100M104 108 110 99 116 108"/>
<path class="ray one" pathLength="1" d="M110 100H200L380 190"/><path class="ray two" pathLength="1" d="M110 100 380 190"/><path class="thing seen" d="M380 130V190M372 180 380 191 388 180"/>`;

/** A sample chapter that opens. Plain radio buttons, so it works before any script arrives and without one. */
function desk({ t }: View) {
  const d = t.home.desk;
  const parts = ['notes', 'video', 'pdf', 'quiz', 'previous', 'written', 'card'] as const;
  const body: Record<(typeof parts)[number], string> = {
    notes: `<h4>${esc(d.path[2])}</h4><ul class="d-points">${d.notes.points.map((line) => `<li>${esc(line)}</li>`).join('')}</ul><p class="d-formula">1/f = 1/v − 1/u</p>`,
    video: `<figure class="d-video"><svg viewBox="0 0 460 240" role="img" aria-label="${esc(d.video.caption)}">${rays}<g class="names"><text x="110" y="88">${esc(d.video.object)}</text><text x="380" y="214">${esc(d.video.image)}</text><text x="272" y="121">F</text><text x="140" y="154">F</text></g></svg><i class="d-progress" aria-hidden="true"></i><figcaption>${esc(d.video.caption)}</figcaption></figure>`,
    pdf: `<div class="d-pdf" aria-hidden="true"><i></i><i></i><div><b>${esc(d.pdf.heading)}</b><svg viewBox="60 36 350 190">${rays}</svg><span></span><span></span><span></span></div></div>`,
    quiz: `<h4>${esc(d.quiz.q)}</h4><ol class="d-options">${d.quiz.options.map((option, index) => `<li${index === d.quiz.answer ? ' class="right"' : ''}><span class="bubble" aria-hidden="true">${'ABC'[index]}</span>${esc(option)}</li>`).join('')}</ol><p class="d-why">${esc(d.quiz.why)}</p>`,
    previous: `<h4>${esc(d.previous.q)}</h4><p class="d-marks">${esc(d.previous.marks)}</p><div class="d-ruled" aria-hidden="true"><i></i><i></i><i></i><i></i></div>`,
    written: `<ol class="d-steps">${d.written.steps.map(([line, mark]) => `<li><span>${esc(line)}</span><b>${esc(mark)}</b></li>`).join('')}</ol><p class="d-total">${esc(d.written.total)}</p>`,
    card: `<label class="d-card"><input type="checkbox"><span class="d-flip"><span class="front">${esc(d.card.front)}</span><span class="back">${esc(d.card.back)}</span></span><em>${esc(d.card.flip)}</em></label>`,
  };
  return `<section class="chapter-open" id="chapter"><div class="wrap"><h2 class="title">${esc(d.title)}</h2><p class="lede">${esc(d.lede)}</p>
<div class="desk" role="group" aria-label="${esc(d.choose)}">
${parts.map((id, index) => `<input class="d-pick" type="radio" name="part" id="d-${id}"${index ? '' : ' checked'}>`).join('')}
<ol class="d-path">${d.path.map((name) => `<li>${esc(name)}</li>`).join('')}</ol>
<div class="d-tabs">${parts.map((id) => `<label for="d-${id}">${esc(d[id].tab)}</label>`).join('')}</div>
<div class="d-panes">${parts.map((id) => `<article class="d-pane"><h3>${esc(d[id].line)}</h3><div class="d-body b-${id}">${body[id]}</div></article>`).join('')}</div>
</div><p class="d-note">${esc(d.note)}</p></div></section>`;
}

function home(view: View) {
  const { t, lang, settings } = view;
  const h = t.home;
  const [opening, ...screens] = h.screens;
  return `<section class="hero"><div class="wrap hero-row"><div class="hero-copy"><h1><span>${esc(h.h1)}</span> <small>${esc(h.h1Sub)}</small></h1><p>${esc(h.lede)}</p>${actions(view, `<a class="button plain" href="#chapter">${esc(h.seeHow)}</a>`)}<ul class="facts-row">${h.facts.map((fact) => `<li>${esc(fact)}</li>`).join('')}</ul></div>
<div class="scene"><div class="float f-quiz" aria-hidden="true"><b>${esc(h.questions[0].q)}</b><span>${esc(h.questions[0].options[h.questions[0].answer])}</span></div><div class="float f-today" aria-hidden="true"><b>${esc(h.card.title)}</b>${h.card.rows.slice(0, 2).map(([name, value]) => `<p>${esc(name)}<strong>${esc(value)}</strong></p>`).join('')}<i></i></div><div class="device">${phone(opening.image, `${opening.title}. ${opening.text}`, true)}</div></div></div></section>

<section class="doors" aria-labelledby="doors"><h2 id="doors" class="wrap">${esc(h.doorsTitle)}</h2>
<ul>${h.doors.map((door) => `<li><a href="${pathFor(door.page, lang)}" data-cta="door-${door.page}">${cell(door.art)}<h3>${esc(door.title)}</h3><p>${esc(door.text)}</p></a></li>`).join('')}</ul></section>

${desk(view)}

<section class="idea"><div class="wrap idea-layout"><div class="idea-head"><h2 class="title">${esc(h.ideaTitle)}</h2><p class="lede">${esc(h.ideaLede)}</p><a class="button" href="${pathFor('how', lang)}" data-cta="how">${esc(h.ideaLink)}</a></div>
<ol>${h.idea.map((step, index) => `<li><b aria-hidden="true">${index + 1}</b><div><h3>${esc(step.title)}</h3><p>${esc(step.text)}</p></div>${cell(step.art)}</li>`).join('')}</ol></div></section>

<section class="levels" id="classes"><div class="levels-view"><div class="wrap"><h2 class="title">${esc(h.levelsTitle)}</h2><p class="lede">${esc(h.levelsLede)}</p></div>
<ol class="level-line">${h.levels.map((level) => { const live = settings.open.includes(level.code); return `<li class="${live ? 'open' : ''}">${cell(level.art)}<h3>${esc(level.name)}</h3><p>${esc(level.text)}</p><b>${esc(live ? h.open : h.soon)}</b></li>`; }).join('')}</ol></div></section>

<section class="app" id="app"><div class="wrap"><h2 class="title">${esc(h.appTitle)}</h2><p class="lede">${esc(h.appLede)}</p></div>
<div class="phones">${weave}<ul>${screens.map((screen) => `<li>${phone(screen.image, screen.title)}<h3>${esc(screen.title)}</h3><p>${esc(screen.text)}</p></li>`).join('')}</ul></div></section>

<section class="sheet-section"><div class="wrap sheet-layout"><div class="sheet-head"><h2 class="title">${esc(h.sheetTitle)}</h2><p class="lede">${esc(h.sheetLede)}</p></div>
<div class="sheet" data-right="${esc(h.right)}" data-wrong="${esc(h.wrong)}" data-score="${esc(h.score)}">
${h.questions.map((item) => `<fieldset class="question" data-answer="${item.answer}"><legend>${esc(item.q)}</legend><div class="options">${item.options.map((option, index) => `<button type="button" class="option" aria-pressed="false"><span class="bubble" aria-hidden="true">${'ABCD'[index]}</span>${esc(option)}</button>`).join('')}</div>
<details class="why"><summary>${esc(h.answerLabel)}</summary><p>${esc(item.options[item.answer])}. <span>${esc(item.why)}</span></p></details></fieldset>`).join('\n')}
<div class="sheet-end"><p role="status" data-default="${esc(h.sheetEnd)}">${esc(h.sheetEnd)}</p><a class="button" href="${WEB_APP}#/try" data-cta="quiz">${esc(h.sheetCta)}</a></div></div></div></section>

<section class="inside"><div class="wrap"><h2 class="title">${esc(h.insideTitle)}</h2><p class="lede">${esc(h.insideLede)}</p>
<div class="inside-list">${h.chapters.map((chapter) => `<div><h3>${esc(chapter.title)}</h3><ul>${chapter.items.map(([name]) => `<li>${esc(name)}</li>`).join('')}</ul></div>`).join('')}</div>
<a class="button" href="${pathFor('how', lang)}#everything" data-cta="everything">${esc(h.ideaLink)}</a></div></section>

<section class="people wrap">
<div class="person"><div><h2>${esc(h.parentTitle)}</h2>${h.parentText.map((text) => `<p>${esc(text)}</p>`).join('')}<p><a href="${pathFor('parents', lang)}">${esc(h.parentLink)}</a></p></div>
<figure class="example"><div class="slip"><h3>${esc(h.card.title)}</h3>${h.card.rows.map(([name, value]) => `<div class="row"><span>${esc(name)}</span><b>${esc(value)}</b></div>`).join('')}<div class="row"><span>${esc(h.card.week)}</span></div>
${weekLine([0.55, 0.8, 0.4, 0.95, 0.7, 1, 0.3])}<div class="days" aria-hidden="true">${h.card.days.map((day) => `<span>${esc(day)}</span>`).join('')}</div></div><figcaption>${esc(h.card.note)}</figcaption></figure></div>
<div class="person flip"><div><h2>${esc(h.teacherTitle)}</h2>${h.teacherText.map((text) => `<p>${esc(text)}</p>`).join('')}<p><a href="${pathFor('teachers', lang)}">${esc(h.teacherLink)}</a></p></div>
<figure class="example"><div class="register"><table><caption>${esc(h.register.title)}</caption><tbody>${h.register.rows.map(([name, state, tone]) => `<tr><th scope="row">${esc(name)}</th><td class="${tone}">${esc(state)}</td></tr>`).join('')}</tbody></table></div><figcaption>${esc(h.register.note)}</figcaption></figure></div></section>

<section class="cost"><div class="wrap"><h2 class="title">${esc(h.cost.title)}</h2><p class="lede">${esc(h.cost.lede)}</p>
<ul>${h.cost.rows.map((row) => `<li class="price p-${row.page}"><h3>${esc(row.who)}</h3><b>${esc(row.price)}</b><p>${esc(row.text)}</p></li>`).join('')}</ul></div></section>

<section class="why-us"><div class="wrap"><h2 class="title">${esc(h.whyTitle)}</h2><p class="lede">${esc(h.whyLede)}</p>
<ul>${h.why.map((item) => `<li><h3>${esc(item.title)}</h3><p>${esc(item.text)}</p></li>`).join('')}</ul></div></section>

<section class="name"><div class="wrap"><p id="name">${esc(h.name)}</p><a href="${pathFor('about', lang)}">${esc(h.nameLink)}</a></div></section>
${faq(h.faq, t)}
${contactForm(view)}`;
}

/** A day and a list of everything: too long for the home page, right for the page that explains it all. */
function dayStory({ t }: View) {
  const h = t.home;
  return `<section class="wrap day" id="day"><h2 class="title">${esc(h.dayTitle)}</h2><p class="lede">${esc(h.dayLede)}</p>
<div class="steps"><i class="day-line" aria-hidden="true"></i><ol>${h.steps.map((step) => `<li class="step"><time>${esc(step.time)}</time><details><summary><h3>${esc(step.title)}</h3></summary><p>${esc(step.text)}</p></details></li>`).join('\n')}</ol></div></section>`;
}

function everything({ t }: View) {
  const h = t.home;
  return `<section class="contents" id="everything"><div class="wrap"><h2 class="title">${esc(h.insideTitle)}</h2><p class="lede">${esc(h.insideLede)}</p>
<div class="chapters">${h.chapters.map((chapter) => `<details class="chapter"><summary><h3>${esc(chapter.title)}</h3></summary><dl>${chapter.items.map(([name, text]) => `<div><dt>${esc(name)}</dt><dd>${esc(text)}</dd></div>`).join('')}</dl></details>`).join('\n')}</div></div></section>`;
}

function figureFor(id: Concept['id'], t: Content) {
  const f = t.how.figures;
  const example = `<figcaption>${esc(f.example)}</figcaption>`;
  if (id === 'chapters') return `<figure class="tree"><ol>${f.chapter.path.map((name) => `<li>${esc(name)}</li>`).join('')}</ol><ul>${f.chapter.parts.map((name) => `<li>${esc(name)}</li>`).join('')}</ul>${example}</figure>`;
  if (id === 'plan') {
    // Three weeks: study, then revision, a rest day every Sunday, and the exam at the end.
    const kind = (index: number) => (index === 19 ? 'exam' : index % 7 === 6 ? 'rest' : index > 10 ? 'revise' : 'study');
    const cells = Array.from({ length: 20 }, (_, index) => { const name = kind(index); return `<i class="${name}"></i>`; }).join('');
    return `<figure class="calendar"><div class="calendar-days" aria-hidden="true">${f.plan.days.map((day) => `<span>${esc(day)}</span>`).join('')}</div><div class="calendar-grid" aria-hidden="true">${cells}</div><ul>${(['study', 'revise', 'rest', 'exam'] as const).map((name) => `<li><i class="${name}" aria-hidden="true"></i>${esc(f.plan[name])}</li>`).join('')}</ul>${example}</figure>`;
  }
  if (id === 'answers') return `<figure class="screen">${phone('quiz', f.answer)}</figure>`;
  if (id === 'mistakes') {
    const m = f.mistakes;
    return `<figure class="repeat" data-words="${esc(JSON.stringify({ ask: m.ask, after: m.after, back: m.back }))}"><ol>${m.stages.map((name) => `<li>${esc(name)}</li>`).join('')}</ol>
<div class="repeat-play" hidden><p role="status"></p><div class="actions"><button type="button" class="button">${esc(m.right)}</button><button type="button" class="button plain">${esc(m.wrong)}</button><button type="button" class="button" hidden>${esc(m.again)}</button></div></div></figure>`;
  }
  if (id === 'remember') return `<figure class="garden"><ul>${f.garden.map(([name, text], index) => `<li>${plants[index]}<b>${esc(name)}</b><span>${esc(text)}</span></li>`).join('')}</ul></figure>`;
  if (id === 'streak') return `<figure class="beads"><ol aria-hidden="true">${Array.from({ length: 7 }, (_, index) => `<li>${index + 1}</li>`).join('')}</ol><p><svg viewBox="0 0 48 56" width="48" height="56" aria-hidden="true"><path d="M24 2 45 10V27C45 41 36 50 24 54 12 50 3 41 3 27V10Z" fill="currentColor"/><path d="M14 27 21.500 35 35 19" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>${esc(f.streak.shield)}</p></figure>`;
  const p = f.people;
  const see = (yes: boolean) => `<td class="${yes ? 'yes' : 'no'}"><span>${esc(yes ? p.yes : p.no)}</span></td>`;
  return `<figure class="who"><table><thead><tr><td></td><th scope="col">${esc(p.you)}</th><th scope="col">${esc(p.parent)}</th><th scope="col">${esc(p.teacher)}</th></tr></thead><tbody>${p.rows.map(([name, ...sees]) => `<tr><th scope="row">${esc(name)}</th>${sees.map(see).join('')}</tr>`).join('')}</tbody></table></figure>`;
}

function explanation(view: View) {
  const { t } = view;
  return `<nav class="toc" aria-label="${esc(t.how.onPage)}"><div class="wrap">${t.how.concepts.map(({ id, nav }) => `<a href="#${id}">${esc(nav)}</a>`).join('')}<a href="#day">${esc(t.home.dayTitle)}</a><a href="#everything">${esc(t.home.insideTitle)}</a></div></nav>
${t.how.concepts.map(({ id, title, text, more }) => `<section class="concept c-${id}" id="${id}"><div class="wrap"><div><h2>${esc(title)}</h2>${text.map((line) => `<p>${esc(line)}</p>`).join('')}<details class="more"><summary>${esc(t.how.more)}</summary>${more.map((line) => `<p>${esc(line)}</p>`).join('')}</details></div>${figureFor(id, t)}</div></section>`).join('\n')}
${dayStory(view)}
${everything(view)}`;
}

function block(item: Block, t: Content) {
  return `<section class="block"><h2>${esc(item.heading)}</h2><div>${blockBody(item, t)}</div></section>`;
}

function blockBody({ text, list, table, source }: Block, t: Content) {
  const [first, ...rest] = text;
  return `<p>${esc(first)}</p>
${table ? `<table class="facts"><tbody>${table.map(([name, value]) => `<tr><th scope="row">${esc(name)}</th><td>${esc(value)}</td></tr>`).join('')}</tbody></table>` : ''}
${list ? `<ul class="ticks">${list.map(([name, value]) => `<li><b>${esc(name)}</b> ${esc(value)}</li>`).join('')}</ul>` : ''}
${rest.map((line) => `<p>${esc(line)}</p>`).join('')}
${source ? `<p class="source">${esc(t.common.source)}: ${esc(source.label)}. ${source.links.map(([name, url]) => `<a href="${esc(url)}" rel="noopener">${esc(name)}</a>`).join(', ')}</p>` : ''}`;
}

function inner(view: View, id: Exclude<PageId, 'home'>) {
  const { t, lang, settings } = view;
  const page = t.pages[id];
  const mail = id === 'teachers' ? `<div class="actions"><a class="button lit" href="${pathFor('home', lang)}#contact" data-cta="centre">${esc(t.home.form.title)}</a><a class="button plain" href="${WEB_APP}" data-cta="web">${esc(t.common.open)}</a></div>`
    : actions(view);
  const checked = new Intl.DateTimeFormat(lang === 'ml' ? 'ml-IN' : 'en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(CHECKED));
  return `<section class="page-hero"><div class="wrap"><nav aria-label="Breadcrumb"><ol class="crumbs"><li><a href="${pathFor('home', lang)}">${esc(t.common.home)}</a></li><li aria-current="page">${esc(page.nav)}</li></ol></nav>
<h1>${esc(page.h1)}</h1><p class="lede">${esc(page.lede)}</p>${page.status && !settings.open.includes('HS') ? `<p class="status">${esc(page.status)}</p>` : ''}${mail}</div>
${strip(art[id])}</section>
${id === 'how' ? explanation(view) + faq(page.faq, t, page.blocks) : `<div class="wrap prose">${page.blocks.map((item) => block(item, t)).join('\n')}
${id === 'sslc' || id === 'psc' ? `<p class="updated">${esc(t.common.updated)}: <time datetime="${CHECKED}">${checked}</time></p>` : ''}</div>
${faq(page.faq, t)}`}`;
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
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1"><meta name="theme-color" content="${BLUE}">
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
