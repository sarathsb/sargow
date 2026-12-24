import { describe, expect, it, vi } from 'vitest';
import {
  buildEntry,
  CONSENT_VERSION,
  createWaitlistClient,
  normalizeIndianMobile,
  parseContact,
  validateForm,
  type WaitlistForm,
} from './waitlist';

const form = (over: Partial<WaitlistForm> = {}): WaitlistForm => ({
  name: 'Anu',
  contact: '9876543210',
  role: 'student',
  interest: '',
  consent: true,
  website: '',
  ...over,
});

const attribution = { utmSource: 'instagram', landingPath: '/' };

describe('contact parsing', () => {
  it.each([
    ['9876543210', '+919876543210'],
    ['+91 98765 43210', '+919876543210'],
    ['919876543210', '+919876543210'],
    ['09876543210', '+919876543210'],
    ['98765-43210', '+919876543210'],
  ])('accepts Indian mobile %s', (raw, expected) => {
    expect(normalizeIndianMobile(raw)).toBe(expected);
  });

  it.each(['12345', '5876543210', '98765432101', 'abc'])('rejects %s', (raw) => {
    expect(normalizeIndianMobile(raw)).toBeUndefined();
  });

  it('lower-cases emails and keeps them apart from phones', () => {
    expect(parseContact(' Anu@Example.COM ')).toEqual({ email: 'anu@example.com' });
    expect(parseContact('9876543210')).toEqual({ phone: '+919876543210' });
    expect(parseContact('anu@')).toBeUndefined();
  });
});

describe('validateForm', () => {
  it('passes a complete form', () => {
    expect(validateForm(form())).toEqual([]);
  });

  it('reports every missing field', () => {
    expect(validateForm(form({ name: ' ', contact: 'x', role: 'admin', consent: false }))).toEqual([
      'name',
      'contact',
      'role',
      'consent',
    ]);
  });
});

describe('buildEntry', () => {
  it('sends only known fields with consent version and attribution', () => {
    const entry = buildEntry(form({ name: '  Anu   Mol ', interest: 'competitive' }), 'ml', attribution);
    expect(entry).toEqual({
      name: 'Anu Mol',
      phone: '+919876543210',
      role: 'student',
      interest: 'competitive',
      language: 'ml',
      consent: true,
      consentVersion: CONSENT_VERSION,
      attribution,
    });
  });

  it('drops an unknown interest', () => {
    expect(buildEntry(form({ interest: 'hacking' }), 'en', attribution).interest).toBeUndefined();
  });
});

describe('createWaitlistClient', () => {
  const entry = buildEntry(form(), 'en', attribution);
  const respond = (status: number, body?: unknown) =>
    vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status }));

  it('never claims success without an endpoint', async () => {
    const client = createWaitlistClient('  ');
    expect(client.configured).toBe(false);
    await expect(client.submit(entry)).resolves.toEqual({ ok: false, reason: 'not_configured' });
  });

  it('posts JSON and succeeds on 2xx', async () => {
    const fetchImpl = respond(201, { success: true, data: { accepted: true } });
    const client = createWaitlistClient('https://api.example.com/waitlist', fetchImpl);
    await expect(client.submit(entry)).resolves.toEqual({ ok: true });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.example.com/waitlist');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual(entry);
  });

  it.each([
    [429, 'rate_limited'],
    [400, 'invalid'],
    [500, 'server'],
    [404, 'server'],
  ])('maps HTTP %i to %s', async (status, reason) => {
    const client = createWaitlistClient('https://x.test/w', respond(status));
    await expect(client.submit(entry)).resolves.toEqual({ ok: false, reason });
  });

  it('treats an API envelope with success=false as a failure', async () => {
    const client = createWaitlistClient('https://x.test/w', respond(200, { success: false }));
    await expect(client.submit(entry)).resolves.toEqual({ ok: false, reason: 'server' });
  });

  it('reports network errors', async () => {
    const client = createWaitlistClient('https://x.test/w', vi.fn(async () => Promise.reject(new TypeError('offline'))));
    await expect(client.submit(entry)).resolves.toEqual({ ok: false, reason: 'network' });
  });
});
