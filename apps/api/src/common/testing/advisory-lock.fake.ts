type Lock = { readers: number; writer: boolean; waiting: Array<() => void> };

/**
 * `$transaction` for unit specs that behaves like Postgres for advisory locks:
 * `$executeRaw` with a lock key waits for the holder (shared locks only wait
 * for an exclusive one), and locks are released when the transaction ends.
 */
export function transactionWithLocks(client: object) {
  const locks = new Map<string, Lock>();
  return async (run: (tx: unknown) => Promise<unknown>) => {
    const held: Array<() => void> = [];
    const tx = {
      ...client,
      $executeRaw: async (sql: TemplateStringsArray, key: string) => {
        const shared = sql.join('').includes('_shared');
        const lock = locks.get(key) ?? {
          readers: 0,
          writer: false,
          waiting: [],
        };
        locks.set(key, lock);
        while (lock.writer || (!shared && lock.readers > 0)) {
          await new Promise<void>((wake) => lock.waiting.push(wake));
        }
        if (shared) lock.readers += 1;
        else lock.writer = true;
        held.push(() => {
          if (shared) lock.readers -= 1;
          else lock.writer = false;
          lock.waiting.splice(0).forEach((wake) => wake());
        });
      },
    };
    try {
      return await run(tx);
    } finally {
      held.forEach((release) => release());
    }
  };
}

/** Lets other pending work run, as a database round trip would. */
export const roundTrip = () => new Promise((done) => setImmediate(done));
