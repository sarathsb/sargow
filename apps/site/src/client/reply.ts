import type { Attribution } from './attribution';
import { buildEntry, createWaitlistClient, parseContact, validateForm, type WaitlistForm } from './waitlist';

type Track = (event: string, properties?: Record<string, string | number | boolean | undefined>) => void;

/** Sends to the same list as the early-access form (admin panel, Waitlist). It says "sent" only when the server says so. */
export function replyForm(endpoint: string | undefined, attribution: Attribution, track: Track) {
  const form = document.querySelector<HTMLFormElement>('#reply-form');
  const button = form?.querySelector<HTMLButtonElement>('button[type=submit]');
  const status = form?.querySelector<HTMLElement>('.form-status');
  if (!form || !button || !status) return;
  const text = JSON.parse(form.dataset.messages ?? '{}') as Record<string, string>;
  const client = createWaitlistClient(endpoint);
  const say = (key: string, tone = '') => { status.textContent = key ? text[key] : ''; status.dataset.tone = tone; };
  if (!client.configured) {
    button.disabled = true;
    say('closed');
    return;
  }
  const contact = form.elements.namedItem('contact') as HTMLInputElement;
  contact.addEventListener('input', () => { contact.inputMode = /^[+\d]/.test(contact.value) ? 'tel' : 'email'; });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    const data = new FormData(form);
    const value = (name: string) => String(data.get(name) ?? '');
    const entry: WaitlistForm = { name: value('name'), contact: value('contact'), role: value('role'), interest: '', consent: data.has('consent'), website: value('website') };
    const errors = validateForm(entry);
    form.querySelectorAll<HTMLElement>('[data-error]').forEach((note) => {
      const name = note.dataset.error ?? '';
      const wrong = (errors as string[]).includes(name);
      note.hidden = !wrong;
      note.textContent = wrong ? text[name] : '';
      form.querySelectorAll(`[name="${name}"]`).forEach((input) => { if (wrong) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid'); });
    });
    say('');
    if (errors.length) {
      form.querySelector<HTMLElement>(`[name="${errors[0]}"]`)?.focus();
      return;
    }
    // A filled hidden field means a bot. Say nothing useful and send nothing.
    if (entry.website) { form.reset(); say('done', 'ok'); return; }
    button.disabled = true;
    button.textContent = text.sending;
    const result = await client.submit(buildEntry(entry, document.documentElement.lang === 'ml' ? 'ml' : 'en', attribution));
    button.disabled = false;
    button.textContent = text.submit;
    if (result.ok) {
      form.reset();
      say('done', 'ok');
      track('website_reply_requested', { role: entry.role, contactType: parseContact(entry.contact)?.phone ? 'phone' : 'email' });
    } else say(result.reason === 'not_configured' ? 'closed' : result.reason, 'error');
  });
}
