/* Test fixture only. */
type Row = {
  id: string;
  target: string;
  purpose: string;
  codeHash: string;
  attempts: number;
  consumedAt: Date | null;
  expiresAt: Date;
  createdAt: Date;
};

/** A tiny in-memory otp_challenges table, so the rules are tested for real. */
export function otpTable() {
  const rows: Row[] = [];
  const matches = (r: Row, w: any) =>
    (!w.id || r.id === w.id) &&
    (!w.target || r.target === w.target) &&
    (!w.purpose || r.purpose === w.purpose) &&
    (w.consumedAt !== null || r.consumedAt === null) &&
    (!w.expiresAt || r.expiresAt > w.expiresAt.gt) &&
    (!w.createdAt || r.createdAt >= w.createdAt.gte);
  const newest = (w: any) =>
    [...rows].reverse().find((r) => matches(r, w)) ?? null;
  return {
    rows,
    findFirst: jest.fn(async ({ where }: any) => newest(where)),
    count: jest.fn(
      async ({ where }: any) => rows.filter((r) => matches(r, where)).length,
    ),
    create: jest.fn(async ({ data }: any) => {
      const row = {
        id: `c${rows.length}`,
        attempts: 0,
        consumedAt: null,
        createdAt: new Date(),
        ...data,
      };
      rows.push(row);
      return row;
    }),
    updateMany: jest.fn(async ({ where, data }: any) => {
      const hit = rows.filter((r) => matches(r, where));
      hit.forEach((r) =>
        Object.assign(r, {
          ...data,
          attempts: data.attempts ? r.attempts + 1 : r.attempts,
        }),
      );
      return { count: hit.length };
    }),
  };
}
