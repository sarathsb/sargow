import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, setReauthPrompt } from './api';

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const needsPassword = () => reply(403, { success: false, error: { code: 'REAUTH_REQUIRED', message: 'Enter your password to continue' } });
const ok = (data: unknown) => reply(200, { success: true, data });

describe('api re-auth', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined });
  });

  it('asks for the password and repeats the call with the token', async () => {
    setReauthPrompt(async () => 'token-1');
    fetchMock.mockResolvedValueOnce(needsPassword()).mockResolvedValueOnce(ok({ done: true }));
    expect(await api('/admin/roles', { method: 'POST' })).toEqual({ done: true });
    expect((fetchMock.mock.calls[1][1].headers as Headers).get('X-Reauth-Token')).toBe('token-1');
  });

  it('fails with the original message when the prompt is cancelled', async () => {
    setReauthPrompt(async () => null);
    fetchMock.mockResolvedValueOnce(needsPassword());
    await expect(api('/admin/roles')).rejects.toMatchObject({ code: 'REAUTH_REQUIRED' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
