import { ConfigService } from '@nestjs/config';
import { FcmClient } from './fcm.client';

describe('FcmClient', () => {
  it('reports not configured without key', () => {
    const client = new FcmClient(new ConfigService({ FCM_SERVER_KEY: '' }));
    expect(client.isConfigured()).toBe(false);
  });

  it('dev stub acknowledges without claiming delivery', async () => {
    const client = new FcmClient(
      new ConfigService({
        NODE_ENV: 'development',
        ALLOW_FCM_STUB: 'true',
        FCM_SERVER_KEY: '',
      }),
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
  });

  it('production without key fails closed (no fake success)', async () => {
    const client = new FcmClient(
      new ConfigService({
        NODE_ENV: 'production',
        ALLOW_FCM_STUB: 'true',
        FCM_SERVER_KEY: '',
      }),
    );
    const result = await client.sendToTokens({
      tokens: ['token-a'],
      title: 'Hi',
      body: 'There',
    });
    expect(result.stub).toBe(false);
    expect(result.delivered).toBe(false);
    expect(result.successCount).toBe(0);
    expect(result.failureCount).toBe(1);
  });

  it('no-ops on empty token list', async () => {
    const client = new FcmClient(new ConfigService({ FCM_SERVER_KEY: '' }));
    const result = await client.sendToTokens({
      tokens: [],
      title: 'Hi',
      body: 'There',
    });
    expect(result.successCount).toBe(0);
  });
});
