import type { Attribution } from './attribution';
import { t, type Lang, type MessageKey } from './i18n';
import {
  buildEntry,
  parseContact,
  validateForm,
  type FieldError,
  type WaitlistClient,
  type WaitlistForm,
} from './waitlist';

type Track = (event: string, props?: Record<string, string | number | boolean | undefined>) => void;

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

/** Wires the early-access form. Only a confirmed save from the server shows the success message. */
export const initWaitlistForm = (opts: { lang: Lang; waitlist: WaitlistClient; attribution: Attribution; track: Track }) => {
  const { lang, waitlist, attribution, track } = opts;
  const form = document.getElementById('waitlist-form') as HTMLFormElement | null;
  const submitBtn = document.getElementById('submit-btn') as HTMLButtonElement | null;
  const status = document.getElementById('form-status');
  if (!form || !submitBtn) return;

  let submitting = false;
  const setStatus = (key: MessageKey | undefined, tone: 'ok' | 'error' | 'info' = 'info') => {
    if (!status) return;
    status.hidden = !key;
    status.dataset.tone = tone;
    status.textContent = key ? t(lang, key) : '';
  };
  const setButton = (key: MessageKey) => {
    submitBtn.textContent = t(lang, key);
  };
  const showErrors = (errors: FieldError[]) => {
    form.querySelectorAll<HTMLElement>('[data-error]').forEach((el) => {
      const field = el.dataset.error as FieldError;
      const has = errors.includes(field);
      el.hidden = !has;
      el.textContent = has ? t(lang, `err.${field}`) : '';
      const input = form.querySelector<HTMLElement>(`[name="${field}"]`);
      if (has) input?.setAttribute('aria-invalid', 'true');
      else input?.removeAttribute('aria-invalid');
    });
  };

  if (!waitlist.configured) {
    // No backend configured: say so plainly instead of pretending to save.
    submitBtn.disabled = true;
    setButton('form.closed');
    setStatus('err.not_configured', 'info');
    return;
  }

  // Switch the phone keyboard to digits once the visitor starts typing a number.
  const contact = form.querySelector<HTMLInputElement>('[name="contact"]');
  contact?.addEventListener('input', () => {
    contact.inputMode = /^[+\d]/.test(contact.value) ? 'tel' : 'email';
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submitting) return;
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
    setButton('form.submitting');
    setStatus(undefined);
    const result = await waitlist.submit(buildEntry(values, lang, attribution));
    submitting = false;
    submitBtn.disabled = false;
    setButton('form.submit');

    if (result.ok) {
      setStatus('form.success', 'ok');
      form.classList.add('is-done');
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
};
