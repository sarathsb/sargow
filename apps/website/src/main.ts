import './style.css';
import { createAnalytics } from './analytics';
import { firstTouchAttribution } from './attribution';
import { isMessageKey, t, type Lang, type MessageKey } from './i18n';
import {
  buildEntry,
  createWaitlistClient,
  parseContact,
  validateForm,
  type FieldError,
  type WaitlistForm,
} from './waitlist';

const env = import.meta.env;
const LANG_KEY = 'sargow.lang';

const attribution = firstTouchAttribution();
const track = createAnalytics(env.VITE_ANALYTICS_ENDPOINT, attribution);
const waitlist = createWaitlistClient(env.VITE_WAITLIST_ENDPOINT);

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T | null;

// ---------- Language ----------

const initialLang = (): Lang => {
  const fromUrl = new URLSearchParams(location.search).get('lang');
  if (fromUrl === 'ml' || fromUrl === 'en') return fromUrl;
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'ml' || saved === 'en') return saved;
  } catch {
    // Storage blocked: fall through to the browser language.
  }
  return navigator.language.toLowerCase().startsWith('ml') ? 'ml' : 'en';
};

let lang: Lang = initialLang();

const applyLanguage = (next: Lang) => {
  lang = next;
  document.documentElement.lang = next;
  document.title = t(next, 'meta.title');
  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n ?? '';
    if (isMessageKey(key)) el.textContent = t(next, key);
  });
  document.querySelectorAll<HTMLElement>('[data-i18n-aria]').forEach((el) => {
    const key = el.dataset.i18nAria ?? '';
    if (isMessageKey(key)) el.setAttribute('aria-label', t(next, key));
  });
  // The toggle names the *other* language, written in that language.
  $('lang-toggle')?.setAttribute('lang', next === 'en' ? 'ml' : 'en');
  refreshFormLabels();
  refreshWhatsApp();
};

$('lang-toggle')?.addEventListener('click', () => {
  const next: Lang = lang === 'en' ? 'ml' : 'en';
  try {
    localStorage.setItem(LANG_KEY, next);
  } catch {
    // Not remembered across visits; the switch still works on this page.
  }
  applyLanguage(next);
  track('website_language_changed', { lang: next });
});

// ---------- Channels (only shown when configured) ----------

const showLink = (id: string, href: string | undefined): boolean => {
  const el = $<HTMLAnchorElement>(id);
  const url = href?.trim();
  if (!el || !url || !/^https:\/\//.test(url)) return false;
  el.href = url;
  el.hidden = false;
  return true;
};

const socialShown = [
  showLink('instagram-link', env.VITE_INSTAGRAM_URL),
  showLink('facebook-link', env.VITE_FACEBOOK_URL),
  showLink('youtube-link', env.VITE_YOUTUBE_URL),
].some(Boolean);
const socials = $('socials');
if (socials) socials.hidden = !socialShown;

const whatsappNumber = (env.VITE_WHATSAPP_NUMBER ?? '').replace(/\D/g, '');
function refreshWhatsApp() {
  const el = $<HTMLAnchorElement>('whatsapp-link');
  if (!el || whatsappNumber.length < 10) return;
  el.href = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(t(lang, 'join.whatsappText'))}`;
  el.hidden = false;
}

const contactEmail = env.VITE_CONTACT_EMAIL?.trim();
if (contactEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
  const link = $<HTMLAnchorElement>('contact-link');
  const wrap = $('contact-wrap');
  if (link && wrap) {
    link.href = `mailto:${contactEmail}`;
    link.textContent = contactEmail;
    wrap.hidden = false;
  }
}

const year = $('year');
if (year) year.textContent = String(new Date().getFullYear());

// ---------- Waitlist form ----------

const form = $<HTMLFormElement>('waitlist-form');
const submitBtn = $<HTMLButtonElement>('submit-btn');
const status = $('form-status');
let submitting = false;
let shownErrors: FieldError[] = [];
let statusKey: MessageKey | undefined;
let statusTone: 'ok' | 'error' | 'info' = 'info';

const setStatus = (key: MessageKey | undefined, tone: 'ok' | 'error' | 'info' = 'info') => {
  statusKey = key;
  statusTone = tone;
  if (!status) return;
  status.hidden = !key;
  status.dataset.tone = tone;
  status.textContent = key ? t(lang, key) : '';
};

const showErrors = (errors: FieldError[]) => {
  shownErrors = errors;
  form?.querySelectorAll<HTMLElement>('[data-error]').forEach((el) => {
    const field = el.dataset.error as FieldError;
    const has = errors.includes(field);
    el.hidden = !has;
    el.textContent = has ? t(lang, `err.${field}`) : '';
    const input = form.querySelector<HTMLElement>(`[name="${field}"]`);
    if (has) input?.setAttribute('aria-invalid', 'true');
    else input?.removeAttribute('aria-invalid');
  });
};

function refreshFormLabels() {
  if (!submitBtn) return;
  const key: MessageKey = !waitlist.configured ? 'form.closed' : submitting ? 'form.submitting' : 'form.submit';
  submitBtn.textContent = t(lang, key);
  showErrors(shownErrors);
  setStatus(statusKey, statusTone);
}

const readForm = (el: HTMLFormElement): WaitlistForm => {
  const data = new FormData(el);
  const text = (name: string) => String(data.get(name) ?? '');
  return {
    name: text('name'),
    contact: text('contact'),
    role: text('role'),
    interest: text('interest'),
    consent: data.get('consent') === 'on',
    website: text('website'),
  };
};

if (form && submitBtn) {
  if (!waitlist.configured) {
    // No backend yet: say so plainly instead of pretending to save.
    submitBtn.disabled = true;
    setStatus('err.not_configured', 'info');
  }

  // Switch the mobile keyboard to digits once the visitor starts typing a number.
  const contact = form.querySelector<HTMLInputElement>('[name="contact"]');
  contact?.addEventListener('input', () => {
    contact.inputMode = /^[+\d]/.test(contact.value) ? 'tel' : 'email';
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submitting || !waitlist.configured) return;
    const values = readForm(form);
    const errors = validateForm(values);
    showErrors(errors);
    if (errors.length) {
      setStatus(undefined);
      form.querySelector<HTMLElement>(`[name="${errors[0]}"]`)?.focus();
      return;
    }
    if (values.website) {
      // Bot filled the hidden field: drop it without telling the bot anything useful.
      setStatus('form.success', 'ok');
      form.reset();
      return;
    }

    submitting = true;
    submitBtn.disabled = true;
    refreshFormLabels();
    setStatus(undefined);
    const result = await waitlist.submit(buildEntry(values, lang, attribution));
    submitting = false;
    submitBtn.disabled = false;
    refreshFormLabels();

    if (result.ok) {
      setStatus('form.success', 'ok');
      track('website_waitlist_joined', {
        role: values.role,
        interest: values.interest || undefined,
        contactType: parseContact(values.contact)?.phone ? 'phone' : 'email',
        lang,
      });
      form.reset();
    } else {
      setStatus(`err.${result.reason}`, 'error');
      track('website_waitlist_failed', { reason: result.reason });
    }
  });
}

// ---------- Click tracking ----------

document.addEventListener('click', (event) => {
  const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-track]');
  if (target) track('website_cta_click', { cta: target.dataset.track, lang });
});

applyLanguage(lang);
track('website_page_view', { lang });
