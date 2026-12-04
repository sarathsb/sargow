import { TtlCache } from './ttl-cache';

describe('TtlCache', () => {
  it('serves one load until the time is up', async () => {
    const cache = new TtlCache<number>(1000);
    const load = jest.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(2);
    expect(await cache.get('a', load, 0)).toBe(1);
    expect(await cache.get('a', load, 999)).toBe(1);
    expect(await cache.get('a', load, 1000)).toBe(2);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('does not keep a failed load', async () => {
    const cache = new TtlCache<number>(1000);
    await expect(
      cache.get('a', () => Promise.reject(new Error('db')), 0),
    ).rejects.toThrow('db');
    expect(await cache.get('a', async () => 3, 1)).toBe(3);
  });

  it('drops the oldest key when full', async () => {
    const cache = new TtlCache<number>(1000, 2);
    const load = jest.fn().mockResolvedValue(1);
    await cache.get('a', load, 0);
    await cache.get('b', load, 0);
    await cache.get('c', load, 0);
    await cache.get('a', load, 0);
    expect(load).toHaveBeenCalledTimes(4);
  });
});
