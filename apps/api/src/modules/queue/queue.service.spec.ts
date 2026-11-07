import { ConfigService } from '@nestjs/config';
import { QueueService } from './queue.service';
import { QUEUE_NAMES } from './queue.constants';

describe('QueueService', () => {
  it('falls back to inline when REDIS_URL is missing', async () => {
    const config = {
      get: (key: string, fallback?: string) => {
        if (key === 'QUEUE_ENABLED') return 'auto';
        if (key === 'REDIS_URL') return undefined;
        return fallback;
      },
    } as unknown as ConfigService;

    const queue = new QueueService(config);
    await queue.onModuleInit();
    expect(queue.isEnabled()).toBe(false);

    const result = await queue.enqueue(QUEUE_NAMES.REMINDERS, 'dispatch', {
      ok: true,
    });
    expect(result.queued).toBe(false);
    expect(result.inline).toBe(true);

    const ping = await queue.pingRedis();
    expect(ping.enabled).toBe(false);
    expect(ping.ok).toBe(false);
  });

  it('stays disabled when QUEUE_ENABLED=false even with redis url', async () => {
    const config = {
      get: (key: string, fallback?: string) => {
        if (key === 'QUEUE_ENABLED') return 'false';
        if (key === 'REDIS_URL') return 'redis://localhost:6379';
        return fallback;
      },
    } as unknown as ConfigService;

    const queue = new QueueService(config);
    await queue.onModuleInit();
    expect(queue.isEnabled()).toBe(false);
  });

  it('production fails closed when REDIS_URL missing and queues not opted out', async () => {
    const config = {
      get: (key: string, fallback?: string) => {
        if (key === 'QUEUE_ENABLED') return 'auto';
        if (key === 'REDIS_URL') return undefined;
        if (key === 'NODE_ENV') return 'production';
        return fallback;
      },
    } as unknown as ConfigService;

    const queue = new QueueService(config);
    await expect(queue.onModuleInit()).rejects.toThrow(/REDIS_URL/);
  });
});
