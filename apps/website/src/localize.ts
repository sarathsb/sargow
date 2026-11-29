import { isMessageKey, messages, type Lang, type MessageKey } from './i18n';

/** The site's pages. Each has an English path and a Malayalam twin under /ml/. */
export const PAGES = {
  home: { path: '/', file: 'index.html', metaPrefix: '' },
  sslc: { path: '/sslc/', file: 'sslc/index.html', metaPrefix: 'sslc.' },
  psc: { path: '/psc/', file: 'psc/index.html', metaPrefix: 'psc.' },
} as const;
export type PageId = keyof typeof PAGES;

export const SITE_ORIGIN = 'https://sargow.in';

/** Path of a page in a language: '/sslc/' → '/ml/sslc/'. */
export const pagePath = (page: PageId, lang: Lang) => (lang === 'ml' ? `/ml${PAGES[page].path}` : PAGES[page].path);

/** The same page in the other language, for a given current path ('/ml/psc/' ↔ '/psc/'). */
export const counterpartPath = (path: string, lang: Lang): string => {
  if (lang === 'ml') return path.replace(/^\/ml(?=\/)/, '') || '/';
  return `/ml${path.startsWith('/') ? path : `/${path}`}`;
};

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeAttr = (text: string) => escapeHtml(text).replace(/"/g, '&quot;');

/**
 * Rewrites an English page into another language at build time, so /ml/… pages are real
 * Malayalam HTML for search engines and social previews, not text swapped in by JavaScript.
 *
 * Handles: <html lang>, <title>, meta description / og / twitter text (keys `<prefix>meta.*`),
 * canonical + og:url, og:locale, the language switch link, and every element tagged
 * data-i18n="key" (text-only elements) or data-i18n-aria="key".
 */
export const localizeHtml = (html: string, lang: Lang, page: PageId = 'home'): string => {
  if (lang === 'en') return html;
  const t = messages[lang];
  const meta = (name: string) => t[`${PAGES[page].metaPrefix}meta.${name}` as MessageKey];
  const url = `${SITE_ORIGIN}${pagePath(page, lang)}`;
  const toggle = /(<a [^>]*id="lang-toggle"[^>]*)/;
  let out = html
    .replace(/<html lang="[^"]*"/, `<html lang="${lang}"`)
    .replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(meta('title'))}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/, `$1${escapeAttr(meta('description'))}$2`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${escapeAttr(meta('ogTitle'))}$2`)
    .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${escapeAttr(meta('ogDescription'))}$2`)
    .replace(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${escapeAttr(meta('ogTitle'))}$2`)
    .replace(/(<meta name="twitter:description" content=")[^"]*(")/, `$1${escapeAttr(meta('ogDescription'))}$2`)
    .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${url}$2`)
    .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${url}$2`)
    .replace(/(<meta property="og:locale" content=")[^"]*(")/, '$1ml_IN$2')
    .replace(/(<meta property="og:locale:alternate" content=")[^"]*(")/, '$1en_IN$2');

  // The switch on a Malayalam page leads back to the same page in English.
  out = out.replace(toggle, (tag) =>
    tag
      .replace(/(\shref=")[^"]*(")/, `$1${PAGES[page].path}$2`)
      .replace(/(\shreflang=")[^"]*(")/, '$1en$2')
      .replace(/(\slang=")[^"]*(")/, '$1en$2'),
  );
  // Internal links to other pages stay in Malayalam ('/sslc/' → '/ml/sslc/', '/#join' → '/ml/#join').
  out = out.replace(/(<a\b[^>]*?\shref=")(\/(?:sslc\/|psc\/)?(?:#[\w-]*)?)(")/g, (match, pre: string, href: string, post: string) =>
    /id="lang-toggle"/.test(match) ? match : `${pre}/ml${href}${post}`,
  );

  out = out.replace(
    /(<[a-z0-9]+\b[^>]*\sdata-i18n="([^"]+)"[^>]*>)([^<]*)(<)/gi,
    (match, open: string, key: string, _text: string, close: string) =>
      isMessageKey(key) ? `${open}${escapeHtml(t[key])}${close}` : match,
  );
  out = out.replace(/(\sdata-i18n-aria="([^"]+)"[^>]*?\saria-label=")[^"]*(")/g, (match, pre: string, key: string, post: string) =>
    isMessageKey(key) ? `${pre}${escapeAttr(t[key])}${post}` : match,
  );
  return out;
};
