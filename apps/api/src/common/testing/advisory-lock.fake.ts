/**
 * `$transaction` for unit specs that behaves like Postgres for advisory locks:
 * `$executeRaw` with a lock key waits for the holder, and the lock is released
 * when the transaction ends.
 */
export function transactionWithLocks(client: object) {
  const tails = new Map<string, Promise<void>>();
  return async (run: (tx: unknown) => Promise<unknown>) => {
    const held: Array<() => void> = [];
    const tx = {
      ...client,
      $executeRaw: async (_sql: unknown, key: string) => {
        const before = tails.get(key) ?? Promise.resolve();
        let release!: () => void;
        tails.set(key, new Promise<void>((done) => (release = done)));
        await before;
        held.push(release);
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
