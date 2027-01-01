import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Lang, PageId } from '../content/types';
import { SITE, pageIds, pathFor, settingsFrom } from './config';
import { contents, llmsText, renderPage, sitemap } from './pages';
import { motifs } from './line';

const langs: Lang[] = ['en', 'ml'];
const settings = settingsFrom({});
const render = (page: PageId, lang: Lang, custom = settings) => renderPage(page, lang, custom, { head: '', tail: '' });
const every = langs.flatMap((lang) => pageIds.map((page) => [page, lang] as const));
const text = (html: string) => html.replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ');

describe.each(every)('%s in %s', (page, lang) => {
  const html = render(page, lang);
  it('has one h1, one title and a description that fits a search result', () => {
    expect(html.match(/<h1/g)).toHaveLength(1);
    const { title, description } = page === 'home' ? contents[lang].home.meta : contents[lang].pages[page].meta;
    expect(title.length).toBeLessThanOrEqual(65);
    expect(description.length).toBeGreaterThan(90);
    expect(description.length).toBeLessThanOrEqual(175);
  });
  it('points to itself, its twin and the default', () => {
    expect(html).toContain(`<link rel="canonical" href="${SITE}${pathFor(page, lang)}">`);
    for (const [code, target] of [['en', 'en'], ['ml', 'ml'], ['x-default', 'en']] as const) expect(html).toContain(`hreflang="${code}" href="${SITE}${pathFor(page, target)}"`);
  });
  it('carries valid structured data without invented ratings', () => {
    const json = /<script type="application\/ld\+json">(.*?)<\/script>/.exec(html)?.[1] ?? '';
    const types = JSON.parse(json)['@graph'].map((node: { '@type': string }) => node['@type']);
    expect(types).toEqual(expect.arrayContaining(['Organization', 'WebSite']));
    expect(json).not.toMatch(/aggregateRating|reviewCount|FAQPage/);
  });
  it('only links to pages that exist and runs no inline script', () => {
    const known = new Set([...every.map(([id, code]) => pathFor(id, code)), '/privacy/', '/delete-account/']);
    for (const [, path] of html.matchAll(/<a [^>]*href="(\/[^"#]*)"/g)) expect(known).toContain(path);
    expect(html).not.toMatch(/<script(?! type="application\/ld\+json"| type="module" src)/);
    expect(html).not.toMatch(/ on[a-z]+="/);
  });
});

it('says the same things in both languages', () => {
  const shape = (value: unknown): unknown => Array.isArray(value) ? value.map(shape)
    : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, shape(item)])) : typeof value;
  expect(shape(contents.ml)).toEqual(shape(contents.en));
  expect(contents.ml.home.questions.map((item) => item.answer)).toEqual(contents.en.home.questions.map((item) => item.answer));
  const numbers = (lang: Lang, page: 'sslc' | 'psc') => JSON.stringify(contents[lang].pages[page].blocks).match(/https:[^"]+/g);
  for (const page of ['sslc', 'psc'] as const) expect(numbers('ml', page)).toEqual(numbers('en', page));
});

it('sends people to the web until there is a Play listing', () => {
  expect(render('home', 'en')).not.toContain('play.google.com');
  expect(render('home', 'en', settingsFrom({ VITE_PLAY_STORE_URL: 'https://play.google.com/store/apps/details?id=x' }))).toContain('data-cta="play"');
  expect(settingsFrom({ VITE_PLAY_STORE_URL: 'javascript:alert(1)' }).playUrl).toBeUndefined();
});

/** The owner publishes these chapter by chapter, so the site shows them all and says chapters are still being filled. */
it('shows everything a chapter can hold, and says chapters are still being filled', () => {
  const parts = { en: ['Notes', 'Video', 'PDF', 'Quiz', 'Previous questions', 'Written answer', 'Revision card'], ml: ['നോട്ട്', 'വീഡിയോ', 'PDF', 'ക്വിസ്', 'മുൻവർഷ ചോദ്യങ്ങൾ', 'എഴുത്തുത്തരം', 'റിവിഷൻ കാർഡ്'] };
  for (const lang of langs) {
    const html = render('home', lang);
    expect([...html.matchAll(/<label for="d-[a-z]+">(.*?)<\/label>/g)].map((match) => match[1])).toEqual(parts[lang]);
    for (const [, id] of html.matchAll(/<label for="(d-[a-z]+)">/g)) expect(html).toContain(`id="${id}"`);
    expect(text(html)).toContain(contents[lang].home.desk.note);
  }
});

it('tells each visitor what it costs them', () => {
  for (const lang of langs) expect(render('home', lang).match(/class="price p-/g)).toHaveLength(3);
});

it('opens sign-up from every start button, not the sample account', () => {
  for (const lang of ['en', 'ml'] as const) for (const page of pageIds) {
    const starts = [...render(page, lang).matchAll(/<a class="(?:begin|button lit|button)" href="([^"]+)" data-cta="(?:header|web)"/g)].map((match) => match[1]);
    expect(starts.length, `${lang} ${page}`).toBeGreaterThan(0);
    expect(new Set(starts), `${lang} ${page}`).toEqual(new Set(['https://vidhya.sargow.in/#/register']));
  }
});

it('drops the "being added" notes once Class 10 is live', () => {
  const live = settingsFrom({ VITE_OPEN_LEVELS: 'HS,COMPETITIVE' });
  expect(text(render('sslc', 'en'))).toContain('are being added');
  expect(text(render('sslc', 'en', live))).not.toContain('are being added');
  expect(text(render('home', 'en', live))).not.toContain('are being added');
});

it('lists every page in the sitemap and the plain-text summary', () => {
  for (const [page, lang] of every) expect(sitemap()).toContain(`<loc>${SITE}${pathFor(page, lang)}</loc>`);
  for (const page of pageIds) expect(llmsText()).toContain(SITE + pathFor(page, 'en'));
});

it('links every part of the explanation from its own contents list', () => {
  for (const lang of langs) {
    const html = render('how', lang);
    for (const [, id] of html.matchAll(/<a href="#([a-z]+)"/g)) expect(html).toContain(`id="${id}"`);
    expect(contents[lang].how.concepts.map((item) => item.id)).toEqual(contents.en.how.concepts.map((item) => item.id));
    for (const { text, more } of contents[lang].how.concepts) { expect(text.join(' ').length).toBeLessThan(130); expect(more.length).toBeGreaterThan(0); }
    // One message for each right answer, one stage more than that.
    const { stages, after } = contents[lang].how.figures.mistakes;
    expect(stages).toHaveLength(after.length + 1);
  }
});

it('marks a class open only when its group is published', () => {
  const open = (custom = settings) => [...render('home', 'en', custom).matchAll(/<li class="open">[\s\S]*?<h3>(.*?)<\/h3>/g)].map((match) => match[1]);
  expect(open()).toEqual(['Kerala PSC']);
  expect(open(settingsFrom({ VITE_OPEN_LEVELS: 'competitive, hs' }))).toEqual(['Classes 8 to 10', 'Kerala PSC']);
});

it('starts and ends every drawing on the shared baseline, so the line never breaks', () => {
  for (const [name, { line }] of Object.entries(motifs)) {
    expect(line, name).toMatch(/^M0 160H/);
    expect(line, name).toMatch(/(?:H|h)300$/);
  }
});

it('has a file for every app screen', () => {
  for (const { image } of contents.en.home.screens) expect(existsSync(new URL(`../../public/screens/${image}.webp`, import.meta.url))).toBe(true);
  expect(contents.ml.home.screens.map((item) => item.image)).toEqual(contents.en.home.screens.map((item) => item.image));
  expect(contents.ml.home.levels.map((item) => item.code)).toEqual(contents.en.home.levels.map((item) => item.code));
});
