/**
 * /delete-account/: lets someone ask for account deletion without the app (Play Store rule).
 * Bilingual client-side and noindex, like the join page. The email is only sent to our API.
 */
// Type only: importing join.ts for real would run the join page's own script here.
import type { Lang } from './join';

const resolveLang = (search: string, navigatorLanguage: string | undefined): Lang => {
  const asked = new URLSearchParams(search).get('lang');
  if (asked === 'ml' || asked === 'en') return asked;
  return navigatorLanguage?.toLowerCase().startsWith('ml') ? 'ml' : 'en';
};

type Failure = { ok: false; reason: 'bad_code' | 'rate_limited' | 'staff' | 'failed' };

export const createDeletionClient = (
  apiBase: string | undefined,
  fetchImpl: typeof fetch = (...args) => fetch(...args),
) => {
  const base = apiBase?.trim().replace(/\/+$/, '');
  const post = async (path: string, body: object): Promise<{ ok: true; data: Record<string, unknown> } | Failure> => {
    if (!base) return { ok: false, reason: 'failed' };
    try {
      const response = await fetchImpl(`${base}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
        credentials: 'omit',
      });
      if (response.status === 401) return { ok: false, reason: 'bad_code' };
      if (response.status === 403) return { ok: false, reason: 'staff' };
      if (response.status === 429) return { ok: false, reason: 'rate_limited' };
      if (!response.ok) return { ok: false, reason: 'failed' };
      const json = (await response.json()) as { success?: boolean; data?: Record<string, unknown> };
      return json.success ? { ok: true, data: json.data ?? {} } : { ok: false, reason: 'failed' };
    } catch {
      return { ok: false, reason: 'failed' };
    }
  };

  return {
    configured: Boolean(base),
    async requestCode(email: string): Promise<{ ok: true } | Failure> {
      const result = await post('/public/account-deletion/code', { email: email.trim() });
      return result.ok ? { ok: true } : result;
    },
    async confirm(email: string, code: string): Promise<{ ok: true; deleteAfter: string } | Failure> {
      const result = await post('/public/account-deletion', { email: email.trim(), code: code.trim() });
      return result.ok ? { ok: true, deleteAfter: String(result.data.deleteAfter) } : result;
    },
  };
};

const EN = {
  heading: 'Delete your Sargow account',
  intro: 'After 30 days your name, email, phone, study history, diary and family links are removed for good. Payment records are kept without your name. Auto-pay stops at once. To keep the account, sign in to the app within the 30 days.',
  email: 'Account email',
  sendCode: 'Email me a code',
  code: '6-digit code',
  confirm: 'Delete my account',
  codeSent: 'If that email has a Sargow account, a code is on its way. It works for 15 minutes.',
  done: 'Request received. The account will be removed on',
  bad_code: 'That code did not work. Check it, or send a new one.',
  rate_limited: 'Too many tries. Wait a minute.',
  staff: 'Staff accounts are removed by an administrator.',
  failed: 'Something went wrong. Try again later.',
  unavailable: 'This form is not available yet. In the app, go to Settings, then Delete account.',
  switchLabel: 'മലയാളം',
};

export const MESSAGES: Record<Lang, typeof EN> = {
  en: EN,
  ml: {
    heading: 'നിങ്ങളുടെ സർഗോ അക്കൗണ്ട് നീക്കുക',
    intro: '30 ദിവസത്തിനു ശേഷം നിങ്ങളുടെ പേര്, ഇമെയിൽ, ഫോൺ, പഠന ചരിത്രം, ഡയറി, കുടുംബ ലിങ്കുകൾ എന്നിവ സ്ഥിരമായി നീക്കും. പേയ്മെന്റ് രേഖകൾ പേരില്ലാതെ സൂക്ഷിക്കും. ഓട്ടോ-പേ ഉടൻ നിർത്തും. അക്കൗണ്ട് നിലനിർത്താൻ 30 ദിവസത്തിനുള്ളിൽ ആപ്പിൽ സൈൻ ഇൻ ചെയ്യൂ.',
    email: 'അക്കൗണ്ട് ഇമെയിൽ',
    sendCode: 'എനിക്ക് കോഡ് അയയ്ക്കൂ',
    code: '6 അക്ക കോഡ്',
    confirm: 'എന്റെ അക്കൗണ്ട് നീക്കുക',
    codeSent: 'ആ ഇമെയിലിൽ സർഗോ അക്കൗണ്ട് ഉണ്ടെങ്കിൽ ഒരു കോഡ് അയച്ചിട്ടുണ്ട്. അത് 15 മിനിറ്റ് പ്രവർത്തിക്കും.',
    done: 'അപേക്ഷ ലഭിച്ചു. അക്കൗണ്ട് നീക്കുന്ന തീയതി:',
    bad_code: 'കോഡ് ശരിയായില്ല. പരിശോധിക്കുക, അല്ലെങ്കിൽ പുതിയത് അയയ്ക്കുക.',
    rate_limited: 'ശ്രമങ്ങൾ കൂടിപ്പോയി. ഒരു മിനിറ്റ് കാത്തിരിക്കൂ.',
    staff: 'സ്റ്റാഫ് അക്കൗണ്ടുകൾ അഡ്മിനിസ്ട്രേറ്ററാണ് നീക്കുന്നത്.',
    failed: 'എന്തോ പിഴവ് പറ്റി. പിന്നീട് വീണ്ടും ശ്രമിക്കൂ.',
    unavailable: 'ഈ ഫോം ഇപ്പോൾ ലഭ്യമല്ല. ആപ്പിൽ Settings, തുടർന്ന് Delete account തുറക്കൂ.',
    switchLabel: 'English',
  },
};

// ---- Browser wiring (skipped under Node/vitest) ----------------------------------------------

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const mount = (): void => {
  const client = createDeletionClient((import.meta as unknown as { env: ImportMetaEnv }).env.VITE_API_BASE_URL);
  let lang = resolveLang(location.search, navigator.language);
  let status: keyof typeof EN | null = client.configured ? null : 'unavailable';
  let removal = '';
  const emailForm = byId<HTMLFormElement>('email-form');
  const codeForm = byId<HTMLFormElement>('code-form');

  const paint = (): void => {
    const m = MESSAGES[lang];
    document.documentElement.lang = lang;
    for (const id of ['heading', 'intro'] as const) byId(id).textContent = m[id];
    byId('email-label').textContent = m.email;
    byId('send').textContent = m.sendCode;
    byId('code-label').textContent = m.code;
    byId('confirm').textContent = m.confirm;
    byId('lang-toggle').textContent = m.switchLabel;
    byId('status').textContent = status ? `${m[status]}${status === 'done' ? ` ${removal}` : ''}` : '';
    byId('status').hidden = !status;
  };

  const run = async (form: HTMLFormElement, task: () => Promise<void>) => {
    const button = form.querySelector('button') as HTMLButtonElement;
    button.disabled = true;
    await task();
    button.disabled = false;
    paint();
  };

  const email = () => byId<HTMLInputElement>('email').value;

  emailForm.addEventListener('submit', (event) => {
    event.preventDefault();
    void run(emailForm, async () => {
      const result = await client.requestCode(email());
      status = result.ok ? 'codeSent' : result.reason;
      if (result.ok) codeForm.hidden = false;
    });
  });

  codeForm.addEventListener('submit', (event) => {
    event.preventDefault();
    void run(codeForm, async () => {
      const result = await client.confirm(email(), byId<HTMLInputElement>('code').value);
      if (!result.ok) {
        status = result.reason;
        return;
      }
      status = 'done';
      removal = new Date(result.deleteAfter).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
      emailForm.hidden = true;
      codeForm.hidden = true;
    });
  });

  byId('lang-toggle').addEventListener('click', () => {
    lang = lang === 'en' ? 'ml' : 'en';
    paint();
  });

  emailForm.hidden = !client.configured;
  paint();
};

if (typeof document !== 'undefined' && document.getElementById('email-form')) mount();
