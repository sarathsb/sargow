import { connectWithRetry } from './connect-retry';

describe('connectWithRetry', () => {
  const sleep = jest.fn().mockResolvedValue(undefined);
  beforeEach(() => sleep.mockClear());

  it('returns without retry when the first connect works', async () => {
    const connect = jest.fn().mockResolvedValue(undefined);
    await connectWithRetry(connect, { sleep });
    expect(connect).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('retries with growing, capped delays then succeeds', async () => {
    const connect = jest
      .fn()
      .mockRejectedValueOnce(new Error('down'))
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValue(undefined);
    await connectWithRetry(connect, {
      sleep,
      baseDelayMs: 100,
      maxDelayMs: 150,
    });
    expect(connect).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 150]);
  });

  it('throws the last error after the final attempt', async () => {
    const connect = jest.fn().mockRejectedValue(new Error('still down'));
    await expect(
      connectWithRetry(connect, { sleep, attempts: 3 }),
    ).rejects.toThrow('still down');
    expect(connect).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });
});
