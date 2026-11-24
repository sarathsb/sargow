/**
 * Family-invite landing page (/join/<code>). A parent without the app lands here from a shared
 * link; with the app installed, Android App Links open the app directly and this page never shows.
 *
 * Privacy: the invite code is only ever written into the visible page. It is never sent to
 * analytics, put in document.title or logged. Client-side bilingual (en / ml) on purpose: this
 * page is noindex and is not part of the SEO twin pages in localize.ts.
 */

/** Same alphabet and length as the API and the app (no 0/O/1/I/L). */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_PATTERN = new RegExp(`^[${CODE_ALPHABET}]{8}$`);

export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.sargow.app';

export type Lang = 'en' | 'ml';

export const normalizeInviteCode = (raw: string): string | null => {
  const code = raw.trim().toUpperCase();
  return CODE_PATTERN.test(code) ? code : null;
};

/** `/join/<code>` or `/join/<code>/`; no other segments. */
export const codeFromPath = (pathname: string): string | null => {
  const match = /^\/join\/([^/]+)\/?$/.exec(pathname);
  if (!match) return null;
  let segment: string;
  try {
    segment = decodeURIComponent(match[1]);
  } catch {
    return null;
  }
  return normalizeInviteCode(segment);
};

/** `?c=<code>`, the target of the `_redirects` rule. */
export const codeFromSearch = (search: string): string | null => {
  const raw = new URLSearchParams(search).get('c');
  return raw ? normalizeInviteCode(raw) : null;
};

export const formatCode = (code: string): string => `${code.slice(0, 4)} ${code.slice(4)}`;

export const resolveLang = (search: string, navigatorLanguage: string | undefined): Lang => {
  const asked = new URLSearchParams(search).get('lang');
  if (asked === 'ml' || asked === 'en') return asked;
  return navigatorLanguage?.toLowerCase().startsWith('ml') ? 'ml' : 'en';
};

type Messages = {
  heading: string;
  codeLabel: string;
  copy: string;
  copied: string;
  steps: [string, string, string];
  playLabel: string;
  beta: string;
  expiry: string;
  noticeInvalid: string;
  switchLabel: string;
};

const MESSAGES: Record<Lang, Messages> = {
  en: {
    heading: 'Join your child on Sargow',
    codeLabel: 'Your invite code',
    copy: 'Copy code',
    copied: 'Copied',
    steps: [
      '1. Get the Sargow app',
      '2. Sign in or create a parent account',
      '3. Open Me → Family → Enter a code and type this code',
    ],
    playLabel: 'Get it on Google Play',
    beta: 'Beta families: your centre will send the install link',
    expiry: 'This invite works for 7 days',
    noticeInvalid: 'This link looks incomplete. Ask your child to share the invite again.',
    switchLabel: 'മലയാളം',
  },
  ml: {
    heading: 'സർഗോയിൽ നിങ്ങളുടെ കുട്ടിയോടൊപ്പം ചേരൂ',
    codeLabel: 'നിങ്ങളുടെ ക്ഷണ കോഡ്',
    copy: 'കോഡ് പകർത്തുക',
    copied: 'പകർത്തി',
    steps: [
      '1. സർഗോ ആപ്പ് ഇൻസ്റ്റാൾ ചെയ്യുക',
      '2. സൈൻ ഇൻ ചെയ്യുക അല്ലെങ്കിൽ രക്ഷിതാവിന്റെ അക്കൗണ്ട് ഉണ്ടാക്കുക',
      '3. Me → Family → Enter a code തുറന്ന് ഈ കോഡ് നൽകുക',
    ],
    playLabel: 'Google Play-യിൽ നേടൂ',
    beta: 'ബീറ്റ കുടുംബങ്ങൾ: ഇൻസ്റ്റാൾ ലിങ്ക് നിങ്ങളുടെ സെന്റർ അയച്ചുതരും',
    expiry: 'ഈ ക്ഷണം 7 ദിവസത്തേക്ക് സാധുവാണ്',
    noticeInvalid: 'ഈ ലിങ്ക് പൂർണ്ണമല്ലെന്ന് തോന്നുന്നു. ക്ഷണം വീണ്ടും പങ്കിടാൻ നിങ്ങളുടെ കുട്ടിയോട് പറയൂ.',
    switchLabel: 'English',
  },
};

export type JoinView = Messages & {
  lang: Lang;
  invalid: boolean;
  /** Grouped for display (`ABCD 2345`); null when the link has no valid code. */
  code: string | null;
  /** The invalid-link message when `invalid`, else null. */
  notice: string | null;
  playUrl: string;
};

/** Pure, DOM-free view model for the page. */
export const renderJoin = (code: string | null, lang: Lang): JoinView => {
  const m = MESSAGES[lang];
  return {
    ...m,
    lang,
    invalid: code === null,
    code: code === null ? null : formatCode(code),
    notice: code === null ? m.noticeInvalid : null,
    playUrl: PLAY_STORE_URL,
  };
};

// ---- Browser wiring (skipped under Node/vitest) ----------------------------------------------

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const copyText = async (text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older WebViews: fall back to selecting a hidden field.
    try {
      const field = document.createElement('textarea');
      field.value = text;
      field.setAttribute('readonly', '');
      field.style.position = 'fixed';
      field.style.opacity = '0';
      document.body.appendChild(field);
      field.select();
      const ok = document.execCommand('copy');
      field.remove();
      return ok;
    } catch {
      return false;
    }
  }
};

const mount = (): void => {
  const code = codeFromSearch(location.search) ?? codeFromPath(location.pathname);
  let lang = resolveLang(location.search, navigator.language);

  const paint = (): void => {
    const v = renderJoin(code, lang);
    document.documentElement.lang = v.lang;
    byId('heading').textContent = v.heading;
    byId('code-block').hidden = v.invalid;
    byId('steps-block').hidden = v.invalid;
    byId('notice').hidden = !v.invalid;
    byId('notice').textContent = v.notice ?? '';
    if (v.code) {
      byId('code-label').textContent = v.codeLabel;
      byId('code').textContent = v.code;
      byId('copy').textContent = v.copy;
      byId('expiry').textContent = v.expiry;
    }
    v.steps.forEach((step, i) => {
      byId(`step-${i + 1}`).textContent = step;
    });
    byId('play-label').textContent = v.playLabel;
    byId<HTMLAnchorElement>('play').href = v.playUrl;
    byId('beta').textContent = v.beta;
    const toggle = byId('lang-toggle');
    toggle.textContent = v.switchLabel;
    toggle.setAttribute('lang', v.lang === 'en' ? 'ml' : 'en');
  };

  byId('lang-toggle').addEventListener('click', () => {
    lang = lang === 'en' ? 'ml' : 'en';
    paint();
  });

  byId('copy').addEventListener('click', async () => {
    if (!code) return;
    const button = byId('copy');
    if (await copyText(code)) {
      button.textContent = MESSAGES[lang].copied;
      setTimeout(paint, 1800);
    }
  });

  paint();
};

if (typeof document !== 'undefined') mount();
