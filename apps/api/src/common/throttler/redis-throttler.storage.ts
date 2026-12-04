import { Logger, OnModuleDestroy } from '@nestjs/common';
import { ThrottlerStorage, ThrottlerStorageService } from '@nestjs/throttler';
import type { ThrottlerStorageRecord } from '@nestjs/throttler/dist/throttler-storage-record.interface';
import IORedis from 'ioredis';

/**
 * Atomic fixed-window counter. Returns {hits, ttlMs, blockedMs}.
 * KEYS[1] = hit counter, KEYS[2] = block flag. ARGV = ttlMs, limit, blockMs.
 */
export const THROTTLE_LUA = `
local hits = redis.call('INCR', KEYS[1])
local ttl = redis.call('PTTL', KEYS[1])
if hits == 1 or ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
local blocked = redis.call('PTTL', KEYS[2])
if blocked > 0 then
  return {hits, ttl, blocked}
end
local block = tonumber(ARGV[3])
if hits > tonumber(ARGV[2]) and block > 0 then
  redis.call('SET', KEYS[2], '1', 'PX', block)
  return {hits, ttl, block}
end
return {hits, ttl, 0}
`;

type RedisLike = {
  eval(
    script: string,
    numKeys: number,
    ...args: (string | number)[]
  ): Promise<unknown>;
  quit?: () => Promise<unknown>;
  on?: (event: string, cb: (err: Error) => void) => unknown;
};

export type RedisThrottlerOptions = {
  /** How long to skip Redis after a failure and use the in-memory fallback. */
  cooldownMs?: number;
  keyPrefix?: string;
  now?: () => number;
};

/**
 * Rate-limit counters shared across API instances.
 *
 * Fails open to the per-process in-memory store when Redis is slow or down, so a Redis
 * outage degrades to the old behaviour (limits per instance) instead of taking the API
 * down or locking everyone out. After a failure Redis is skipped for `cooldownMs`.
 */
export class RedisThrottlerStorage
  implements ThrottlerStorage, OnModuleDestroy
{
  private readonly logger = new Logger('RedisThrottler');
  private readonly fallback = new ThrottlerStorageService();
  private readonly cooldownMs: number;
  private readonly prefix: string;
  private readonly now: () => number;
  private skipRedisUntil = 0;

  constructor(
    private readonly redis: RedisLike,
    options: RedisThrottlerOptions = {},
  ) {
    this.cooldownMs = options.cooldownMs ?? 5_000;
    this.prefix = options.keyPrefix ?? 'throttle';
    this.now = options.now ?? Date.now;
    redis.on?.('error', () => undefined); // failures surface through increment()
  }

  static fromUrl(url: string, options?: RedisThrottlerOptions) {
    const client = new IORedis(url, {
      lazyConnect: false,
      enableOfflineQueue: false, // fail fast while disconnected instead of queueing requests
      maxRetriesPerRequest: 1,
      connectTimeout: 2_000,
      commandTimeout: 250,
      retryStrategy: (times) => Math.min(times * 500, 10_000),
    });
    return new RedisThrottlerStorage(client, options);
  }

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    if (this.now() < this.skipRedisUntil) {
      return this.fallback.increment(
        key,
        ttl,
        limit,
        blockDuration,
        throttlerName,
      );
    }
    const base = `${this.prefix}:${throttlerName}:${key}`;
    try {
      const reply = (await this.redis.eval(
        THROTTLE_LUA,
        2,
        base,
        `${base}:block`,
        ttl,
        limit,
        blockDuration,
      )) as [number, number, number];
      const [hits, ttlMs, blockedMs] = reply.map(Number);
      const isBlocked = blockedMs > 0 || (blockDuration <= 0 && hits > limit);
      return {
        totalHits: hits,
        timeToExpire: Math.max(0, Math.ceil(ttlMs / 1000)),
        isBlocked,
        timeToBlockExpire: isBlocked
          ? Math.max(1, Math.ceil((blockedMs || ttlMs) / 1000))
          : 0,
      };
    } catch (err) {
      this.skipRedisUntil = this.now() + this.cooldownMs;
      this.logger.warn(
        `Redis unavailable, using per-instance limits for ${this.cooldownMs}ms: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      return this.fallback.increment(
        key,
        ttl,
        limit,
        blockDuration,
        throttlerName,
      );
    }
  }

  async onModuleDestroy() {
    await this.redis.quit?.().catch(() => undefined);
  }
}
