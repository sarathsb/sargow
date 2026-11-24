import { ConfigService } from '@nestjs/config';
import { FcmClient } from './fcm.client';

const configured = (extra: Record<string, string> = {}) =>
  new ConfigService({
    NODE_ENV: 'development',
    FCM_PROJECT_ID: 'demo-project',
    FCM_SERVICE_ACCOUNT_JSON: JSON.stringify({
      client_email: 'x@demo-project.iam.gserviceaccount.com',
      private_key: 'unused',
    }),
    ...extra,
  });

const jsonResponse = (status: number, body: unknown) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }) as Response;

describe('FcmClient', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('reports not configured without project id and service account', () => {
    const client = new FcmClient(new ConfigService({}));
    expect(client.isConfigured()).toBe(false);
  });

  it('is configured only when both project id and service account are set', () => {
    expect(new FcmClient(configured()).isConfigured()).toBe(true);
    expect(
      new FcmClient(
        new ConfigService({ FCM_PROJECT_ID: 'demo-project' }),
      ).isConfigured(),
    ).toBe(false);
    expect(
      new FcmClient(
        new ConfigService({ FCM_SERVICE_ACCOUNT_JSON: '{}' }),
      ).isConfigured(),
    ).toBe(false);
  });

  it('posts to https://fcm.googleapis.com/v1/projects/<id>/messages:send with Bearer token', async () => {
    const fetchMock = jest.fn().mockResolvedValue(jsonResponse(200, {}));
    global.fetch = fetchMock as unknown as typeof fetch;
    const client = new FcmClient(configured());
    jest.spyOn(client, 'getAccessToken').mockResolvedValue('test-token');

    const result = await client.sendToTokens({
      tokens: ['t1'],
      title: 'Hi',
      body: 'There',
      data: { kind: 'x' },
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      'https://fcm.googleapis.com/v1/projects/demo-project/messages:send',
    );
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBe(
      'Bearer test-token',
    );
    expect(JSON.parse(init.body as string)).toEqual({
      message: {
        token: 't1',
        notification: { title: 'Hi', body: 'There' },
        data: { kind: 'x' },
      },
    });
    expect(result).toMatchObject({
      successCount: 1,
      failureCount: 0,
      delivered: true,
      stub: false,
      configured: true,
      invalidTokens: [],
    });
  });

  it('marks token inactive candidates on 404 UNREGISTERED', async () => {
    global.fetch = jest.fn().mockResolvedValue(
      jsonResponse(404, {
        error: {
          status: 'NOT_FOUND',
          details: [
            {
              '@type': 'type.googleapis.com/google.firebase.fcm.v1.FcmError',
              errorCode: 'UNREGISTERED',
            },
          ],
        },
      }),
    ) as unknown as typeof fetch;
    const client = new FcmClient(configured());
    jest.spyOn(client, 'getAccessToken').mockResolvedValue('test-token');

    const result = await client.sendToTokens({
      tokens: ['t1'],
      title: 'Hi',
      body: 'There',
    });

    expect(result.failureCount).toBe(1);
    expect(result.successCount).toBe(0);
    expect(result.invalidTokens).toEqual(['t1']);
  });

  it('does not invalidate tokens on other failures', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(
        jsonResponse(500, { error: { status: 'INTERNAL' } }),
      ) as unknown as typeof fetch;
    const client = new FcmClient(configured());
    jest.spyOn(client, 'getAccessToken').mockResolvedValue('test-token');
    const result = await client.sendToTokens({
      tokens: ['t1'],
      title: 'Hi',
      body: 'There',
    });
    expect(result.failureCount).toBe(1);
    expect(result.invalidTokens).toEqual([]);
  });

  it('does not invalidate tokens on 404 NOT_FOUND without UNREGISTERED (wrong project id)', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(
        jsonResponse(404, { error: { status: 'NOT_FOUND' } }),
      ) as unknown as typeof fetch;
    const client = new FcmClient(configured());
    jest.spyOn(client, 'getAccessToken').mockResolvedValue('test-token');
    const result = await client.sendToTokens({
      tokens: ['t1'],
      title: 'Hi',
      body: 'There',
    });
    expect(result.failureCount).toBe(1);
    expect(result.invalidTokens).toEqual([]);
  });

  it('stays stub when unconfigured and ALLOW_FCM_STUB != false', async () => {
    const client = new FcmClient(
      new ConfigService({ NODE_ENV: 'development', ALLOW_FCM_STUB: 'true' }),
    );
    const result = await client.sendToTokens({
      tokens: ['token-a', 'token-b'],
      title: 'Hi',
      body: 'There',
    });
    expect(result.stub).toBe(true);
    expect(result.configured).toBe(false);
    expect(result.delivered).toBe(false);
    expect(result.successCount).toBe(0);
    expect(result.failureCount).toBe(2);
    expect(result.invalidTokens).toEqual([]);
  });

  it('production without config fails closed (no fake success)', async () => {
    const client = new FcmClient(
      new ConfigService({ NODE_ENV: 'production', ALLOW_FCM_STUB: 'true' }),
    );
    const result = await client.sendToTokens({
      tokens: ['token-a'],
      title: 'Hi',
      body: 'There',
    });
    expect(result.stub).toBe(false);
    expect(result.delivered).toBe(false);
    expect(result.failureCount).toBe(1);
  });

  it('no-ops on empty token list', async () => {
    const client = new FcmClient(new ConfigService({}));
    const result = await client.sendToTokens({
      tokens: [],
      title: 'Hi',
      body: 'There',
    });
    expect(result.successCount).toBe(0);
    expect(result.invalidTokens).toEqual([]);
  });

  it('sends in parallel with at most 10 requests in flight and keeps the counts', async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    const fetchMock = jest.fn(async (_url: string, init: RequestInit) => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((r) => setTimeout(r, 2));
      inFlight -= 1;
      const token = JSON.parse(init.body as string).message.token as string;
      if (token === 't3') return jsonResponse(500, {});
      if (token === 't7')
        return jsonResponse(404, {
          error: { details: [{ errorCode: 'UNREGISTERED' }] },
        });
      if (token === 't9') throw new Error('network');
      return jsonResponse(200, {});
    });
    global.fetch = fetchMock as unknown as typeof fetch;
    const client = new FcmClient(configured());
    jest.spyOn(client, 'getAccessToken').mockResolvedValue('test-token');

    const tokens = Array.from({ length: 25 }, (_, i) => `t${i}`);
    const result = await client.sendToTokens({ tokens, title: 'a', body: 'b' });

    expect(fetchMock).toHaveBeenCalledTimes(25);
    expect(maxInFlight).toBe(10);
    expect(result.successCount).toBe(22);
    expect(result.failureCount).toBe(3);
    expect(result.invalidTokens).toEqual(['t7']);
    expect(result.delivered).toBe(true);
  });
});
