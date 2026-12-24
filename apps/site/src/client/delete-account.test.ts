import { describe, expect, it, vi } from 'vitest';
import { createDeletionClient, MESSAGES } from './delete-account';

const ok = (data: unknown) => new Response(JSON.stringify({ success: true, data }), { status: 201 });

describe('account deletion page', () => {
  it('sends the email, then the code, to the two public routes', async () => {
    const fetchImpl = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(ok({ sent: true }))
      .mockResolvedValueOnce(ok({ deleteAfter: '2027-01-03T06:00:00.000Z' }));
    const client = createDeletionClient('https://api.test/api/v1/', fetchImpl);

    expect(await client.requestCode(' a@b.test ')).toEqual({ ok: true });
    expect(await client.confirm('a@b.test', '123456')).toEqual({ ok: true, deleteAfter: '2027-01-03T06:00:00.000Z' });
    expect(fetchImpl.mock.calls.map((c) => [c[0], c[1]?.body])).toEqual([
      ['https://api.test/api/v1/public/account-deletion/code', '{"email":"a@b.test"}'],
      ['https://api.test/api/v1/public/account-deletion', '{"email":"a@b.test","code":"123456"}'],
    ]);
  });

  it('is unavailable without an API address', async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const client = createDeletionClient(undefined, fetchImpl);
    expect(client.configured).toBe(false);
    expect(await client.requestCode('a@b.test')).toEqual({ ok: false, reason: 'failed' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([
    [401, 'bad_code'],
    [429, 'rate_limited'],
    [403, 'staff'],
    [500, 'failed'],
  ])('reports HTTP %i as %s', async (status, reason) => {
    const client = createDeletionClient('https://api.test', async () => new Response('{}', { status }));
    expect(await client.confirm('a@b.test', '000000')).toEqual({ ok: false, reason });
  });

  it('reports a network failure', async () => {
    const client = createDeletionClient('https://api.test', async () => Promise.reject(new Error('offline')));
    expect(await client.requestCode('a@b.test')).toEqual({ ok: false, reason: 'failed' });
  });

  it('never says whether the email has an account, in both languages', () => {
    expect(MESSAGES.en.codeSent).toMatch(/^If /);
    expect(Object.keys(MESSAGES.ml).sort()).toEqual(Object.keys(MESSAGES.en).sort());
  });
});
