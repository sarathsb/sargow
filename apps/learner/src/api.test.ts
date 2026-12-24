import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createLiveApi, maintenanceEvent } from './api';

const reply = (status: number, body: object) => new Response(JSON.stringify(body), { status });
const ok = (data: unknown) => reply(200, { success: true, data });
const refused = (message: string) => reply(401, { success: false, error: { message } });
const network = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const paths = () => network.mock.calls.map(([url]) => url.replace('/api/v1', ''));

beforeEach(() => {
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined });
  vi.stubGlobal('fetch', network);
});
afterEach(() => { network.mockReset(); vi.unstubAllGlobals(); });

it('sends a wrong parent PIN once and keeps the session', async () => {
  const expired = vi.fn();
  network.mockResolvedValueOnce(ok({})).mockResolvedValueOnce(refused('Wrong PIN')).mockResolvedValueOnce(ok('still here'));
  const api = createLiveApi({ accessToken: 'a', refreshToken: 'r' }, expired);
  await expect(api.request('/family/managed/leave', { method: 'POST', body: { pin: '1357' }, preserveSessionOnUnauthorized: true })).rejects.toThrow('Wrong PIN');
  expect(paths()).toEqual(['/me/roles', '/family/managed/leave']);
  expect(expired).not.toHaveBeenCalled();
  await expect(api.request('/home')).resolves.toBe('still here');
});

it('renews an expired session before sending the PIN', async () => {
  network.mockResolvedValueOnce(refused('Unauthorized')).mockResolvedValueOnce(ok({ accessToken: 'b', refreshToken: 's' }))
    .mockResolvedValueOnce(ok({})).mockResolvedValueOnce(ok('done'));
  const api = createLiveApi({ accessToken: 'a', refreshToken: 'r' }, vi.fn());
  await expect(api.request('/family/pin', { method: 'PUT', body: {}, preserveSessionOnUnauthorized: true })).resolves.toBe('done');
  expect(paths()).toEqual(['/me/roles', '/auth/refresh', '/me/roles', '/family/pin']);
  expect(new Headers(network.mock.calls[3][1].headers).get('Authorization')).toBe('Bearer b');
});

it('announces maintenance', async () => {
  const heard = vi.fn();
  window.addEventListener(maintenanceEvent, heard);
  network.mockResolvedValueOnce(reply(503, { success: false, error: { code: 'MAINTENANCE', message: 'Back soon' } }));
  await expect(createLiveApi({ accessToken: 'a', refreshToken: 'r' }, vi.fn()).request('/home')).rejects.toThrow('Back soon');
  expect(heard).toHaveBeenCalledOnce();
});
