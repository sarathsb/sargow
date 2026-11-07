import { ConfigService } from '@nestjs/config';
import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { execSync } from 'child_process';
import { QUEUE_NAMES } from './queue.constants';
import { QueueService } from './queue.service';

/** Dedicated Redis logical DB so suite data does not collide with leftover workers. */
const REDIS_URL = process.env.REDIS_E2E_URL ?? 'redis://127.0.0.1:6379/15';

async function canPingRedis(): Promise<boolean> {
  const client = new IORedis(REDIS_URL, {
    maxRetriesPerRequest: 1,
    connectTimeout: 2000,
    lazyConnect: true,
  });
  try {
    await client.connect();
    return (await client.ping()) === 'PONG';
  } catch {
    return false;
  } finally {
    client.disconnect();
  }
}

async function waitFor(
  predicate: () => Promise<boolean> | boolean,
  ms: number,
) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (await predicate()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
}

function redisConnection() {
  return new IORedis(REDIS_URL, { maxRetriesPerRequest: null });
}

describe('BullMQ Redis E2E (real Redis)', () => {
  beforeAll(async () => {
    const ok = await canPingRedis();
    if (!ok) {
      throw new Error(
        `Redis E2E requires a live Redis at ${REDIS_URL}. Start: docker compose -f infra/docker-compose.yml up -d redis`,
      );
    }
    const client = redisConnection();
    await client.flushdb();
    client.disconnect();
  });

  it('QueueService connects with QUEUE_ENABLED=true and enqueues to Redis', async () => {
    const config = {
      get: (key: string, fallback?: string) => {
        if (key === 'QUEUE_ENABLED') return 'true';
        if (key === 'REDIS_URL') return REDIS_URL;
        if (key === 'NODE_ENV') return 'development';
        return fallback;
      },
    } as unknown as ConfigService;

    const service = new QueueService(config);
    await service.onModuleInit();
    expect(service.isEnabled()).toBe(true);
    expect(await service.pingRedis()).toEqual({ ok: true, enabled: true });

    const jobId = `e2e-qs-${Date.now()}`;
    const enqueued = await service.enqueue(
      QUEUE_NAMES.NOTIFICATIONS,
      'e2e-ping',
      { probe: true },
      { jobId },
    );
    expect(enqueued).toMatchObject({
      queued: true,
      inline: false,
      jobId,
    });

    const connection = redisConnection();
    const queue = new Queue(QUEUE_NAMES.NOTIFICATIONS, {
      connection: connection.duplicate(),
    });
    const job = await queue.getJob(jobId);
    expect(job?.data).toEqual({ probe: true });
    await job?.remove().catch(() => undefined);
    await queue.close();
    await service.onModuleDestroy();
    connection.disconnect();
  });

  it('workers execute notifications, reminders, campaigns, and reports jobs', async () => {
    const connection = redisConnection();
    const runId = `run-${Date.now()}`;
    const done = new Set<string>();

    const workers = Object.values(QUEUE_NAMES).map(
      (name) =>
        new Worker(
          name,
          async (job) => {
            if (String(job.id ?? '').startsWith(runId)) {
              done.add(name);
            }
            return { ok: true, queue: name };
          },
          { connection: connection.duplicate(), concurrency: 1 },
        ),
    );

    for (const w of workers) {
      w.on('failed', (job, err) => {
        // eslint-disable-next-line no-console
        console.error('worker failed', job?.id, err.message);
      });
    }

    await Promise.all(
      Object.values(QUEUE_NAMES).map((name) => {
        const queue = new Queue(name, { connection: connection.duplicate() });
        return queue
          .add(
            'e2e-exec',
            { runId },
            { jobId: `${runId}-${name}`, attempts: 1, removeOnComplete: 50 },
          )
          .finally(() => queue.close());
      }),
    );

    const ok = await waitFor(() => done.size === 4, 15_000);
    expect(ok).toBe(true);
    expect([...done].sort()).toEqual(Object.values(QUEUE_NAMES).slice().sort());

    await Promise.all(workers.map((w) => w.close()));
    connection.disconnect();
  }, 20_000);

  it('retries failed jobs until success (attempts=3)', async () => {
    const connection = redisConnection();
    const queueName = QUEUE_NAMES.REMINDERS;
    const queue = new Queue(queueName, { connection: connection.duplicate() });
    const jobId = `e2e-retry-${Date.now()}`;
    let attempts = 0;

    const worker = new Worker(
      queueName,
      async (job) => {
        if (job.id !== jobId) return { skipped: true };
        attempts += 1;
        if (attempts < 3) throw new Error('transient');
        return { recovered: true };
      },
      { connection: connection.duplicate() },
    );

    const job = await queue.add(
      'retry-me',
      {},
      {
        jobId,
        attempts: 3,
        backoff: { type: 'fixed', delay: 50 },
        removeOnComplete: 50,
        removeOnFail: 50,
      },
    );

    const completed = await waitFor(
      async () => (await job.getState()) === 'completed',
      15_000,
    );
    expect(completed).toBe(true);
    expect(attempts).toBeGreaterThanOrEqual(3);

    await worker.close();
    await queue.close();
    connection.disconnect();
  }, 20_000);

  it('new worker drains jobs enqueued while workers were down', async () => {
    const connection = redisConnection();
    const queueName = QUEUE_NAMES.CAMPAIGNS;
    const queue = new Queue(queueName, { connection: connection.duplicate() });
    const jobId = `e2e-drain-${Date.now()}`;

    await queue.add('drain-after-restart', { v: 1 }, {
      jobId,
      attempts: 1,
      removeOnComplete: 50,
    });

    let processed = false;
    const worker = new Worker(
      queueName,
      async (job) => {
        if (job.id === jobId) processed = true;
        return { ok: true };
      },
      { connection: connection.duplicate() },
    );

    const ok = await waitFor(() => processed, 15_000);
    expect(ok).toBe(true);
    expect(await (await queue.getJob(jobId))?.getState()).toBe('completed');

    await worker.close();
    await queue.close();
    connection.disconnect();
  }, 20_000);

  it('QueueService jobId is stable for producer-side correlation', async () => {
    const config = {
      get: (key: string, fallback?: string) => {
        if (key === 'QUEUE_ENABLED') return 'true';
        if (key === 'REDIS_URL') return REDIS_URL;
        if (key === 'NODE_ENV') return 'development';
        return fallback;
      },
    } as unknown as ConfigService;
    const service = new QueueService(config);
    await service.onModuleInit();
    const jobId = `e2e-corr-${Date.now()}`;
    const first = await service.enqueue(
      QUEUE_NAMES.REPORTS,
      'corr',
      { n: 1 },
      { jobId },
    );
    expect(first.jobId).toBe(jobId);

    const connection = redisConnection();
    const queue = new Queue(QUEUE_NAMES.REPORTS, {
      connection: connection.duplicate(),
    });
    const job = await queue.getJob(jobId);
    expect(job?.id).toBe(jobId);
    await job?.remove().catch(() => undefined);
    await queue.close();
    await service.onModuleDestroy();
    connection.disconnect();
  });

  it(
    'survives Redis container restart then accepts new enqueue',
    async () => {
      try {
        execSync('docker restart vidhyamithru-redis', { stdio: 'pipe' });
      } catch (err) {
        throw new Error(
          `Redis restart verification needs docker restart of vidhyamithru-redis: ${
            err instanceof Error ? err.message : err
          }`,
        );
      }

      const up = await waitFor(() => canPingRedis(), 30_000);
      expect(up).toBe(true);

      const config = {
        get: (key: string, fallback?: string) => {
          if (key === 'QUEUE_ENABLED') return 'true';
          if (key === 'REDIS_URL') return REDIS_URL;
          if (key === 'NODE_ENV') return 'development';
          return fallback;
        },
      } as unknown as ConfigService;
      const service = new QueueService(config);
      await service.onModuleInit();
      expect(service.isEnabled()).toBe(true);
      const result = await service.enqueue(
        QUEUE_NAMES.NOTIFICATIONS,
        'post-restart',
        { afterRestart: true },
      );
      expect(result.queued).toBe(true);
      await service.onModuleDestroy();
    },
    60_000,
  );
});
