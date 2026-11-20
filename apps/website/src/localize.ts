import { isMessageKey, messages, type Lang } from './i18n';

/** Public URL of each language's page. */
export const PAGE_PATH: Record<Lang, string> = { en: '/', ml: '/ml/' };
export const SITE_ORIGIN = 'https://sargow.in';

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeAttr = (text: string) => escapeHtml(text).replace(/"/g, '&quot;');

/**
 * Rewrites index.html (authored in English) into another language at build time, so /ml/ is real
 * Malayalam HTML for search engines and social previews, not text swapped in by JavaScript.
 *
 * Handles: <html lang>, <title>, meta description / og / twitter text, canonical + og:url,
 * og:locale, the language switch link, and every element tagged data-i18n="key" (text-only
 * elements) or data-i18n-aria="key".
 */
export const localizeHtml = (html: string, lang: Lang): string => {
  if (lang === 'en') return html;
  const t = messages[lang];
  const url = `${SITE_ORIGIN}${PAGE_PATH[lang]}`;
  let out = html
    .replace(/<html lang="[^"]*"/, `<html lang="${lang}"`)
    .replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(t['meta.title'])}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/, `$1${escapeAttr(t['meta.description'])}$2`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${escapeAttr(t['meta.ogTitle'])}$2`)
    .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${escapeAttr(t['meta.ogDescription'])}$2`)
    .replace(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${escapeAttr(t['meta.ogTitle'])}$2`)
    .replace(/(<meta name="twitter:description" content=")[^"]*(")/, `$1${escapeAttr(t['meta.ogDescription'])}$2`)
    .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${url}$2`)
    .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${url}$2`)
    .replace(/(<meta property="og:locale" content=")[^"]*(")/, '$1ml_IN$2')
    .replace(/(<meta property="og:locale:alternate" content=")[^"]*(")/, '$1en_IN$2')
    // The switch on the Malayalam page leads back to English.
    .replace(/(<a [^>]*id="lang-toggle"[^>]*href=")[^"]*(")/, `$1${PAGE_PATH.en}$2`)
    .replace(/(<a [^>]*id="lang-toggle"[^>]*hreflang=")[^"]*(")/, '$1en$2')
    .replace(/(<a [^>]*id="lang-toggle"[^>]*\slang=")[^"]*(")/, '$1en$2');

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
