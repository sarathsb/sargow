import { RedisThrottlerStorage } from './redis-throttler.storage';

/** Minimal fake that mimics the Lua script's counter + block semantics. */
const fakeRedis = () => {
  const hits = new Map<string, number>();
  const blocked = new Set<string>();
  const calls: unknown[][] = [];
  return {
    calls,
    eval: jest.fn(async (_s: string, _n: number, ...a: (string | number)[]) => {
      calls.push(a);
      const [k, bk, ttl, limit, block] = a as [
        string,
        string,
        number,
        number,
        number,
      ];
      const h = (hits.get(k) ?? 0) + 1;
      hits.set(k, h);
      if (blocked.has(bk)) return [h, ttl, block || 1000];
      if (h > limit && block > 0) {
        blocked.add(bk);
        return [h, ttl, block];
      }
      return [h, ttl, 0];
    }),
  };
};

describe('RedisThrottlerStorage', () => {
  it('counts hits shared through Redis and reports block past the limit', async () => {
    const redis = fakeRedis();
    const store = new RedisThrottlerStorage(redis);
    const r1 = await store.increment('ip1', 60_000, 2, 60_000, 'default');
    const r2 = await store.increment('ip1', 60_000, 2, 60_000, 'default');
    const r3 = await store.increment('ip1', 60_000, 2, 60_000, 'default');
    expect([r1.isBlocked, r2.isBlocked, r3.isBlocked]).toEqual([
      false,
      false,
      true,
    ]);
    expect(r3.totalHits).toBe(3);
    expect(r1.timeToExpire).toBe(60);
    expect(r3.timeToBlockExpire).toBe(60);
  });

  it('namespaces keys per throttler name', async () => {
    const redis = fakeRedis();
    const store = new RedisThrottlerStorage(redis, { keyPrefix: 'p' });
    await store.increment('k', 1000, 5, 1000, 'login');
    expect(redis.calls[0][0]).toBe('p:login:k');
    expect(redis.calls[0][1]).toBe('p:login:k:block');
  });

  it('two instances sharing one Redis see the same count', async () => {
    const redis = fakeRedis();
    const a = new RedisThrottlerStorage(redis);
    const b = new RedisThrottlerStorage(redis);
    await a.increment('ip', 60_000, 3, 60_000, 'default');
    await b.increment('ip', 60_000, 3, 60_000, 'default');
    const third = await a.increment('ip', 60_000, 3, 60_000, 'default');
    expect(third.totalHits).toBe(3);
  });

  describe('when Redis fails', () => {
    it('falls back to in-memory and does not throw', async () => {
      const redis = { eval: jest.fn().mockRejectedValue(new Error('down')) };
      const store = new RedisThrottlerStorage(redis);
      const r = await store.increment('ip', 60_000, 1, 60_000, 'default');
      expect(r.totalHits).toBe(1);
      const r2 = await store.increment('ip', 60_000, 1, 60_000, 'default');
      expect(r2.isBlocked).toBe(true); // limits still enforced per instance
    });

    it('skips Redis during the cooldown, then retries', async () => {
      let t = 1_000;
      const redis = {
        eval: jest
          .fn()
          .mockRejectedValueOnce(new Error('down'))
          .mockResolvedValue([1, 60_000, 0]),
      };
      const store = new RedisThrottlerStorage(redis, {
        cooldownMs: 5_000,
        now: () => t,
      });
      await store.increment('ip', 60_000, 5, 60_000, 'default');
      await store.increment('ip', 60_000, 5, 60_000, 'default');
      expect(redis.eval).toHaveBeenCalledTimes(1); // second call skipped Redis
      t += 5_001;
      await store.increment('ip', 60_000, 5, 60_000, 'default');
      expect(redis.eval).toHaveBeenCalledTimes(2);
    });
  });
});
