export type RetryOptions = {
  attempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  onRetry?: (attempt: number, delayMs: number, error: unknown) => void;
};

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Retry a connect call with exponential backoff. A database that is still starting (or a
 * short network blip at boot) should not crash the process; a database that stays down
 * past the last attempt still fails the boot so the supervisor restarts it.
 */
export async function connectWithRetry(
  connect: () => Promise<unknown>,
  options: RetryOptions = {},
): Promise<void> {
  const attempts = options.attempts ?? 8;
  const base = options.baseDelayMs ?? 500;
  const max = options.maxDelayMs ?? 8000;
  const sleep = options.sleep ?? defaultSleep;

  for (let attempt = 1; ; attempt += 1) {
    try {
      await connect();
      return;
    } catch (error) {
      if (attempt >= attempts) throw error;
      const delay = Math.min(max, base * 2 ** (attempt - 1));
      options.onRetry?.(attempt, delay, error);
      await sleep(delay);
    }
  }
}
