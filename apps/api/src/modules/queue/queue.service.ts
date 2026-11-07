import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { isProductionNode } from '../../config/production-config';
import { QUEUE_NAMES, type QueueName } from './queue.constants';

/**
 * Optional Redis/BullMQ facade.
 * Dev: inline fallback when Redis missing.
 * Production: fail-closed — Redis required unless QUEUE_ENABLED=false explicitly.
 */
@Injectable()
export class QueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private connection: IORedis | null = null;
  private queues = new Map<string, Queue>();
  private enabled = false;

  constructor(private readonly config: ConfigService) {}

  isEnabled() {
    return this.enabled;
  }

  async onModuleInit() {
    const flag = this.config.get<string>('QUEUE_ENABLED', 'auto');
    const redisUrl = this.config.get<string>('REDIS_URL');
    const production = isProductionNode(this.config);

    if (flag === 'false') {
      this.logger.warn('Queue explicitly disabled (QUEUE_ENABLED=false)');
      return;
    }

    if (!redisUrl) {
      if (production && flag !== 'false') {
        throw new Error(
          'Production requires REDIS_URL (or set QUEUE_ENABLED=false to opt out of queues)',
        );
      }
      this.logger.warn(
        'Queue disabled (inline fallback) — set REDIS_URL and QUEUE_ENABLED=true for workers',
      );
      return;
    }

    try {
      this.connection = new IORedis(redisUrl, {
        maxRetriesPerRequest: null,
        enableReadyCheck: true,
        connectTimeout: 3_000,
        retryStrategy: (times) =>
          times > 2 ? null : Math.min(times * 200, 1_000),
      });
      await this.connection.ping();
      for (const name of Object.values(QUEUE_NAMES)) {
        this.queues.set(
          name,
          new Queue(name, { connection: this.connection.duplicate() }),
        );
      }
      this.enabled = true;
      this.logger.log('BullMQ queues connected');
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (production) {
        throw new Error(`Production Redis unavailable: ${message}`);
      }
      this.logger.error(`Redis unavailable — queues inline: ${message}`);
      await this.connection?.quit().catch(() => undefined);
      this.connection = null;
      this.enabled = false;
    }
  }

  async onModuleDestroy() {
    for (const q of this.queues.values()) {
      await q.close().catch(() => undefined);
    }
    await this.connection?.quit().catch(() => undefined);
  }

  async enqueue(
    name: QueueName,
    jobName: string,
    data: Record<string, unknown>,
    opts?: { delayMs?: number; jobId?: string },
  ) {
    if (!this.enabled) {
      return { queued: false, inline: true, name, jobName, data };
    }
    const queue = this.queues.get(name);
    if (!queue) {
      return { queued: false, inline: true, name, jobName, data };
    }
    const job = await queue.add(jobName, data, {
      jobId: opts?.jobId,
      delay: opts?.delayMs,
      removeOnComplete: 1000,
      removeOnFail: 5000,
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
    });
    return { queued: true, inline: false, jobId: job.id, name, jobName };
  }

  async pingRedis() {
    if (!this.connection) return { ok: false, enabled: false };
    const pong = await this.connection.ping();
    return { ok: pong === 'PONG', enabled: true };
  }
}
