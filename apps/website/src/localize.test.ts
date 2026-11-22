import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { messages } from './i18n';
import { localizeHtml } from './localize';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const ml = localizeHtml(html, 'ml');

describe('localizeHtml (the /ml/ page)', () => {
  it('leaves the English page untouched', () => {
    expect(localizeHtml(html, 'en')).toBe(html);
  });

  it('sets language, title, description, canonical and social tags', () => {
    expect(ml).toContain('<html lang="ml"');
    expect(ml).toContain(`<title>${messages.ml['meta.title']}</title>`);
    expect(ml).toContain(`<meta name="description" content="${messages.ml['meta.description']}"`);
    expect(ml).toContain('<link rel="canonical" href="https://sargow.in/ml/"');
    expect(ml).toContain('<meta property="og:url" content="https://sargow.in/ml/"');
    expect(ml).toContain('<meta property="og:locale" content="ml_IN"');
    expect(ml).toContain(`<meta property="og:title" content="${messages.ml['meta.ogTitle']}"`);
  });

  it('keeps hreflang alternates for both pages', () => {
    expect(ml).toContain('hreflang="en-IN" href="https://sargow.in/"');
    expect(ml).toContain('hreflang="ml-IN" href="https://sargow.in/ml/"');
  });

  it('points the language switch back to English', () => {
    const toggle = ml.match(/<a [^>]*id="lang-toggle"[^>]*>[^<]*<\/a>/)?.[0] ?? '';
    expect(toggle).toContain('href="/"');
    expect(toggle).toContain('hreflang="en"');
    expect(toggle).toContain(' lang="en"');
    expect(toggle).toContain('>English<');
    expect(toggle).toContain(`aria-label="${messages.ml['lang.switchLabel']}"`);
  });

  it('keeps internal page links in Malayalam', () => {
    expect(ml).toContain('href="/ml/sslc/"');
    expect(ml).toContain('href="/ml/psc/"');
    expect(ml).toContain('href="/ml/#how"');
    expect(ml).not.toMatch(/<a [^>]*href="\/sslc\/"(?![^>]*lang-toggle)/);
  });

  it.each(['sslc', 'psc'] as const)('builds the Malayalam %s page', (page) => {
    const source = readFileSync(new URL(`../${page}/index.html`, import.meta.url), 'utf8');
    const out = localizeHtml(source, 'ml', page);
    expect(out).toContain('<html lang="ml"');
    expect(out).toContain(`<title>${messages.ml[`${page}.meta.title`]}</title>`);
    expect(out).toContain(`<link rel="canonical" href="https://sargow.in/ml/${page}/"`);
    const toggle = out.match(/<a [^>]*id="lang-toggle"[^>]*>/)?.[0] ?? '';
    expect(toggle).toContain(`href="/${page}/"`);
    expect(out).toContain(messages.ml[`${page}.title`]);
  });

  it('translates every tagged element', () => {
    for (const m of ml.matchAll(/data-i18n="([^"]+)"[^>]*>([^<]*)</g)) {
      const key = m[1] as keyof typeof messages.ml;
      expect(m[2]).toBe(messages.ml[key].replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
    }
    expect(ml).toContain(messages.ml['hero.title']);
    expect(ml).not.toContain('>Your teacher, your parents and you. On the same page.<');
  });
});
