import type { Attribution } from './attribution';

export const ROLES = ['student', 'parent', 'teacher', 'institution'] as const;
export type Role = (typeof ROLES)[number];

export const INTERESTS = ['school', 'higher-secondary', 'college', 'competitive', 'skills'] as const;
export type Interest = (typeof INTERESTS)[number];

/** Bump when the consent wording in the form changes, so stored consent can be traced to the text shown. */
export const CONSENT_VERSION = '2026-12-24';

export type WaitlistForm = {
  name: string;
  contact: string;
  role: string;
  interest: string;
  consent: boolean;
  /** Honeypot: real visitors never see or fill this field. */
  website: string;
};

/** JSON body sent to the waitlist endpoint. Documented in docs/official-site.md. */
export type WaitlistEntry = {
  name: string;
  phone?: string;
  email?: string;
  role: Role;
  interest?: Interest;
  language: 'en' | 'ml';
  consent: true;
  consentVersion: string;
  attribution: Attribution;
};

export type FieldError = 'name' | 'contact' | 'role' | 'consent';

export type SubmitResult =
  | { ok: true }
  | { ok: false; reason: 'not_configured' | 'invalid' | 'rate_limited' | 'network' | 'server' };

export type WaitlistClient = {
  readonly configured: boolean;
  submit(entry: WaitlistEntry): Promise<SubmitResult>;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Indian mobile number: optional +91 / 91 / 0 prefix, then 10 digits starting 6–9. Returns +91XXXXXXXXXX. */
export const normalizeIndianMobile = (raw: string): string | undefined => {
  const digits = raw.replace(/[\s\-().]/g, '').replace(/^\+/, '');
  const local = digits.replace(/^(91|0)(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(local) ? `+91${local}` : undefined;
};

export const parseContact = (raw: string): { phone?: string; email?: string } | undefined => {
  const value = raw.trim();
  if (EMAIL.test(value) && value.length <= 254) return { email: value.toLowerCase() };
  const phone = normalizeIndianMobile(value);
  return phone ? { phone } : undefined;
};

export const validateForm = (form: WaitlistForm): FieldError[] => {
  const errors: FieldError[] = [];
  const name = form.name.trim();
  if (name.length < 2 || name.length > 80) errors.push('name');
  if (!parseContact(form.contact)) errors.push('contact');
  if (!(ROLES as readonly string[]).includes(form.role)) errors.push('role');
  if (!form.consent) errors.push('consent');
  return errors;
};

export const buildEntry = (
  form: WaitlistForm,
  language: 'en' | 'ml',
  attribution: Attribution,
): WaitlistEntry => {
  const interest = (INTERESTS as readonly string[]).includes(form.interest)
    ? (form.interest as Interest)
    : undefined;
  return {
    name: form.name.trim().replace(/\s+/g, ' '),
    ...parseContact(form.contact),
    role: form.role as Role,
    interest,
    language,
    consent: true,
    consentVersion: CONSENT_VERSION,
    attribution,
  };
};

/**
 * Posts entries to `endpoint` as JSON. Success means a 2xx response (and, for the Sargow API
 * envelope, `success !== false`). With no endpoint the client reports `not_configured` and the
 * page never claims a sign-up was saved.
 */
export const createWaitlistClient = (
  endpoint: string | undefined,
  fetchImpl: typeof fetch = (...args) => fetch(...args),
): WaitlistClient => {
  const url = endpoint?.trim();
  if (!url) {
    return { configured: false, submit: async () => ({ ok: false, reason: 'not_configured' }) };
  }
  return {
    configured: true,
    async submit(entry) {
      let response: Response;
      try {
        response = await fetchImpl(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(entry),
          credentials: 'omit',
        });
      } catch {
        return { ok: false, reason: 'network' };
      }
      if (response.status === 429) return { ok: false, reason: 'rate_limited' };
      if (response.status === 400 || response.status === 422) return { ok: false, reason: 'invalid' };
      if (!response.ok) return { ok: false, reason: 'server' };
      const body: unknown = await response.json().catch(() => undefined);
      if (body && typeof body === 'object' && (body as { success?: unknown }).success === false) {
        return { ok: false, reason: 'server' };
      }
      return { ok: true };
    },
  };
};
