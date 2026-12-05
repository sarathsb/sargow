import { createServer, request } from 'http';
import { AddressInfo } from 'net';
import pinoHttp from 'pino-http';
import { loggerOptions } from './logger-options';

/** One real request through pino-http, capturing the response and the log. */
async function hit(path: string, headers: Record<string, string> = {}) {
  const lines: string[] = [];
  const middleware = pinoHttp(loggerOptions(), {
    write: (line: string) => lines.push(line),
  });
  let requestId: unknown;
  const server = createServer((req, res) => {
    middleware(req, res);
    requestId = (req as { requestId?: string }).requestId;
    res.statusCode = path.startsWith('/boom') ? 500 : 401;
    res.end();
  });
  await new Promise<void>((ready) => server.listen(0, ready));
  const header = await new Promise<string>((done) => {
    const port = (server.address() as AddressInfo).port;
    request({ port, path, headers }, (res) => {
      res.resume();
      res.on('end', () => done(String(res.headers['x-request-id'])));
    }).end();
  });
  await new Promise((closed) => server.close(closed));
  return { header, requestId, log: lines.join('') };
}

describe('request logging', () => {
  it('gives every request an id, before any guard runs', async () => {
    const { header, requestId, log } = await hit('/api/v1/home');
    expect(header).toMatch(/^[0-9a-f-]{36}$/);
    expect(requestId).toBe(header);
    expect(log).toContain(header);
  });

  it('keeps a well formed id from the caller and replaces any other', async () => {
    const kept = await hit('/a', { 'x-request-id': 'abc-12345678' });
    expect(kept.header).toBe('abc-12345678');
    const replaced = await hit('/a', { 'x-request-id': 'x'.repeat(200) });
    expect(replaced.header).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('never logs credentials, cookies, query strings or addresses', async () => {
    const { log } = await hit('/boom?q=anu@example.com&token=secret1', {
      authorization: 'Bearer secret2',
      cookie: 'sid=secret3',
      'x-forwarded-for': '203.0.113.9',
    });
    expect(log).toContain('"/boom"');
    expect(log).toContain('500');
    expect(log).not.toMatch(/secret|anu@|203\.0\.113|127\.0\.0\.1/);
  });
});
