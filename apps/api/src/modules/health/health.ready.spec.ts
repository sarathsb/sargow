import { HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HealthController } from './health.controller';

describe('HealthController readiness', () => {
  it('returns live ok without dependency checks', () => {
    const controller = new HealthController(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      new ConfigService({}),
    );
    expect(controller.live()).toEqual({ status: 'ok' });
  });

  it('is not ready when QUEUE_ENABLED=true and Redis is down', async () => {
    const controller = new HealthController(
      { $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]) } as never,
      {
        pingRedis: jest.fn().mockResolvedValue({ ok: false, enabled: false }),
        isEnabled: () => false,
      } as never,
      { isConfigured: () => false } as never,
      { isConfigured: () => false } as never,
      new ConfigService({ QUEUE_ENABLED: 'true', NODE_ENV: 'development' }),
    );

    await expect(controller.ready()).rejects.toBeInstanceOf(HttpException);
    try {
      await controller.ready();
    } catch (err) {
      const http = err as HttpException;
      expect(http.getStatus()).toBe(503);
      const body = http.getResponse() as {
        status: string;
        checks: { redis: boolean; queuesRequired: boolean };
      };
      expect(body.status).toBe('not_ready');
      expect(body.checks.queuesRequired).toBe(true);
      expect(body.checks.redis).toBe(false);
      expect(JSON.stringify(body)).not.toMatch(/secret|password|jwt/i);
    }
  });

  it('is ready when queues optional and Redis disabled', async () => {
    const controller = new HealthController(
      { $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]) } as never,
      {
        pingRedis: jest.fn().mockResolvedValue({ ok: false, enabled: false }),
        isEnabled: () => false,
      } as never,
      { isConfigured: () => true } as never,
      { isConfigured: () => false } as never,
      new ConfigService({ QUEUE_ENABLED: 'false', NODE_ENV: 'development' }),
    );
    const res = await controller.ready();
    expect(res.status).toBe('ready');
    expect(res.checks.redis).toBe('optional_disabled');
    expect(res.checks.paymentsConfigured).toBe(true);
  });
});
