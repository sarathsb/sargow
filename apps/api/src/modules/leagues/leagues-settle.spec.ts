jest.mock('@nestjs/schedule', () => ({ Cron: () => () => undefined }));

import { LeaguesService } from './leagues.service';

function setup(tier: string, xps: number[], hidden: string[] = []) {
  const week = new Date('2026-12-07T00:00:00Z');
  const entries = xps.map((xp, i) => ({
    id: `e${i}`,
    userId: `u${String(i).padStart(2, '0')}`,
    xp,
    weekStart: week,
    tier,
    groupNo: 1,
    settledAt: null as Date | null,
    outcome: null as string | null,
    user: {
      leaderboardHidden: hidden.includes(`u${String(i).padStart(2, '0')}`),
      isActive: true,
      bannedAt: null,
    },
  }));
  const certs: any[] = [];
  const leagues: Record<string, string> = {};
  const tx: any = {
    $executeRaw: async () => 0,
    leagueEntry: {
      findMany: async () => entries.filter((e) => !e.settledAt),
      update: async ({ where, data }: any) =>
        Object.assign(
          entries.find((e) => e.id === where.id)!,
          data,
        ),
    },
    userLeague: {
      upsert: async ({ where, create }: any) =>
        void (leagues[where.userId] = create.tier),
    },
    certificate: {
      createMany: async ({ data }: any) => (certs.push(data[0]), { count: 1 }),
    },
  };
  const prisma: any = {
    ...tx,
    $transaction: async (fn: any) => fn(tx),
  };
  prisma.leagueEntry.groupBy = async () => [
    { weekStart: week, tier, groupNo: 1 },
  ];
  return { svc: new LeaguesService(prisma), certs, leagues, entries };
}

const NOW = new Date('2026-12-15T05:00:00Z');

describe('league settle certificates', () => {
  it('gives the champion of a real group a certificate, and Diamond on reaching it', async () => {
    const xps = Array.from({ length: 12 }, (_, i) => 200 - i * 10);
    const { svc, certs, leagues } = setup('PLATINUM', xps);
    await svc.settleDue(NOW);
    const kinds = certs
      .filter((c) => c.userId === 'u00')
      .map((c) => c.kind)
      .sort();
    expect(kinds).toEqual(['LEAGUE_CHAMPION', 'LEAGUE_DIAMOND']);
    expect(leagues.u00).toBe('DIAMOND');
    // Second place also reaches Diamond but is not champion.
    expect(certs.filter((c) => c.userId === 'u01').map((c) => c.kind)).toEqual([
      'LEAGUE_DIAMOND',
    ]);
  });

  it('gives no champion certificate in a small group or for a low score', async () => {
    const small = setup('SILVER', [200, 100, 50]);
    await small.svc.settleDue(NOW);
    expect(small.certs).toHaveLength(0);
    const weak = setup(
      'SILVER',
      Array.from({ length: 12 }, (_, i) => 40 - i),
    );
    await weak.svc.settleDue(NOW);
    expect(weak.certs.filter((c) => c.kind === 'LEAGUE_CHAMPION')).toHaveLength(
      0,
    );
  });

  it('skips hidden learners', async () => {
    const xps = Array.from({ length: 12 }, (_, i) => 200 - i * 10);
    const { svc, certs } = setup('SILVER', xps, ['u00']);
    await svc.settleDue(NOW);
    expect(certs.find((c) => c.userId === 'u00')).toBeUndefined();
    expect(certs.find((c) => c.kind === 'LEAGUE_CHAMPION')?.userId).toBe('u01');
  });
});
