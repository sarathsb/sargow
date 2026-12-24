/** Plain interface behaviour: mobile menu, FAQ, contact form. No animation library needed. */

export const initMenu = () => {
  const burger = document.querySelector<HTMLButtonElement>('#burger');
  const nav = document.querySelector<HTMLElement>('#nav');
  if (!burger || !nav) return;

  const set = (open: boolean) => {
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    nav.classList.toggle('is-open', open);
  };
  burger.addEventListener('click', () => set(burger.getAttribute('aria-expanded') !== 'true'));
  nav.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('a')) set(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') set(false);
  });
};

export const initFaq = () => {
  document.querySelectorAll<HTMLButtonElement>('.qa button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', String(open));
      document.getElementById(btn.getAttribute('aria-controls') ?? '')?.classList.toggle('is-open', open);
    });
  });
};

const EMAIL = 'sargowofficial@gmail.com';
const PHONE = '+91 80750 01420';

const setError = (form: HTMLFormElement, name: string, message: string) => {
  const err = form.querySelector<HTMLElement>(`[data-err-for="${name}"]`);
  const field = err?.closest('.field');
  if (err) err.textContent = message;
  field?.classList.toggle('is-bad', Boolean(message));
};

export const initForm = () => {
  const form = document.querySelector<HTMLFormElement>('#contact-form');
  const status = document.querySelector<HTMLElement>('#form-status');
  if (!form || !status) return;

  const say = (text: string, kind: 'ok' | 'bad' | '') => {
    status.textContent = text;
    status.className = `form__status${kind ? ` is-${kind}` : ''}`;
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const name = String(data.get('name') ?? '').trim();
    const email = String(data.get('email') ?? '').trim();
    const need = String(data.get('need') ?? '');
    const message = String(data.get('message') ?? '').trim();

    setError(form, 'name', name ? '' : 'Enter your name.');
    setError(form, 'email', /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? '' : 'Enter an email we can reply to.');
    setError(form, 'message', message.length >= 10 ? '' : 'Tell us a little more, at least a sentence.');
    if (form.querySelector('.is-bad')) {
      form.querySelector<HTMLElement>('.is-bad input, .is-bad textarea')?.focus();
      say('', '');
      return;
    }
    if (data.get('company')) return; // honeypot: bots fill it, people never see it

    const webKey = import.meta.env.VITE_WEB3FORMS_KEY;
    const endpoint = webKey ? 'https://api.web3forms.com/submit' : import.meta.env.VITE_CONTACT_ENDPOINT;
    if (!endpoint) {
      const body = `${message}\n\nName: ${name}\nEmail: ${email}\nNeed: ${need}`;
      window.location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(`Project enquiry: ${need}`)}&body=${encodeURIComponent(body)}`;
      say('Your email app should open with the message ready to send.', 'ok');
      return;
    }

    say('Sending…', '');
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          webKey
            ? { access_key: webKey, subject: `Sargow Innovations enquiry: ${need}`, from_name: name, name, email, need, message }
            : { name, email, need, message, source: 'innovations-site' },
        ),
      });
      if (!res.ok) throw new Error(String(res.status));
      form.reset();
      say('Message sent. We will get back to you soon.', 'ok');
    } catch {
      say(`The message did not send. Try again, call ${PHONE} or write to ${EMAIL}.`, 'bad');
    }
  });
};
