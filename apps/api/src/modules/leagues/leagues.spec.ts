import { LeagueOutcome, LeagueTier } from '@prisma/client';
import {
  nextTier,
  settleGroup,
  tierDown,
  tierUp,
  weekEndsAt,
  weekStartOf,
  zoneSizes,
} from './leagues';
import { recordLeagueXp } from './league-xp';

const group = (n: number, xp = (i: number) => 100 - i) =>
  Array.from({ length: n }, (_, i) => ({
    userId: `u${String(i).padStart(2, '0')}`,
    xp: xp(i),
  }));

describe('league weeks', () => {
  it('starts on Monday IST', () => {
    // Wed 9 Dec 2026 10:00 IST
    const d = weekStartOf(new Date('2026-12-09T04:30:00Z'));
    expect(d.toISOString()).toBe('2026-12-07T00:00:00.000Z');
  });
  it('Sunday night IST still belongs to the old week, Monday 00:00 IST starts a new one', () => {
    expect(weekStartOf(new Date('2026-12-13T18:29:00Z')).toISOString()).toBe(
      '2026-12-07T00:00:00.000Z',
    );
    expect(weekStartOf(new Date('2026-12-13T18:30:00Z')).toISOString()).toBe(
      '2026-12-14T00:00:00.000Z',
    );
  });
  it('ends next Monday 00:00 IST', () => {
    expect(weekEndsAt(new Date('2026-12-07T00:00:00Z')).toISOString()).toBe(
      '2026-12-13T18:30:00.000Z',
    );
  });
});

describe('league tiers', () => {
  it('clamp at the ends', () => {
    expect(tierUp(LeagueTier.DIAMOND)).toBe(LeagueTier.DIAMOND);
    expect(tierDown(LeagueTier.BRONZE)).toBe(LeagueTier.BRONZE);
    expect(tierUp(LeagueTier.BRONZE)).toBe(LeagueTier.SILVER);
  });
  it('moves with the outcome', () => {
    expect(nextTier(LeagueTier.GOLD, LeagueOutcome.PROMOTED)).toBe(
      LeagueTier.PLATINUM,
    );
    expect(nextTier(LeagueTier.GOLD, LeagueOutcome.DEMOTED)).toBe(
      LeagueTier.SILVER,
    );
    expect(nextTier(LeagueTier.GOLD, LeagueOutcome.STAYED)).toBe(
      LeagueTier.GOLD,
    );
  });
});

describe('zones and settling', () => {
  it('a full group promotes 5 and demotes 5', () => {
    expect(zoneSizes(30, LeagueTier.SILVER)).toEqual({ up: 5, down: 5 });
  });
  it('bronze cannot be demoted and diamond cannot be promoted', () => {
    expect(zoneSizes(30, LeagueTier.BRONZE).down).toBe(0);
    expect(zoneSizes(30, LeagueTier.DIAMOND).up).toBe(0);
  });
  it('small groups promote fewer and never demote', () => {
    expect(zoneSizes(12, LeagueTier.SILVER)).toEqual({ up: 5, down: 0 });
    expect(zoneSizes(5, LeagueTier.SILVER)).toEqual({ up: 1, down: 0 });
    expect(zoneSizes(2, LeagueTier.SILVER)).toEqual({ up: 0, down: 0 });
  });
  it('moves the top 5 up and bottom 5 down', () => {
    const out = settleGroup(group(30), LeagueTier.SILVER);
    const count = (o: LeagueOutcome) =>
      [...out.values()].filter((v) => v === o).length;
    expect(count(LeagueOutcome.PROMOTED)).toBe(5);
    expect(count(LeagueOutcome.DEMOTED)).toBe(5);
    expect(out.get('u00')).toBe(LeagueOutcome.PROMOTED);
    expect(out.get('u29')).toBe(LeagueOutcome.DEMOTED);
  });
  it('does not promote anyone below the XP floor', () => {
    const out = settleGroup(
      group(30, () => 5),
      LeagueTier.SILVER,
    );
    expect([...out.values()]).not.toContain(LeagueOutcome.PROMOTED);
  });
  it('breaks ties by id so a rerun gives the same result', () => {
    const a = settleGroup(
      group(30, () => 50),
      LeagueTier.SILVER,
    );
    const b = settleGroup(
      [...group(30, () => 50)].reverse(),
      LeagueTier.SILVER,
    );
    expect([...a.entries()].sort()).toEqual([...b.entries()].sort());
  });
});

describe('recordLeagueXp', () => {
  const stateful = () => {
    const entries: {
      weekStart: Date;
      userId: string;
      tier: string;
      groupNo: number;
      xp: number;
    }[] = [];
    const tx: any = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          leaderboardHidden: false,
          isActive: true,
          bannedAt: null,
        }),
      },
      userLeague: { findUnique: jest.fn().mockResolvedValue(null) },
      $executeRaw: jest.fn().mockResolvedValue(0),
      leagueEntry: {
        updateMany: async ({ where, data }: any) => {
          const hit = entries.filter(
            (e) =>
              e.userId === where.userId && +e.weekStart === +where.weekStart,
          );
          hit.forEach((e) => (e.xp += data.xp.increment));
          return { count: hit.length };
        },
        groupBy: async ({ where }: any) => {
          const rows = entries.filter((e) => e.tier === where.tier);
          const groups = [...new Set(rows.map((r) => r.groupNo))].sort(
            (a, b) => b - a,
          );
          return groups.slice(0, 1).map((g) => ({
            groupNo: g,
            _count: { _all: rows.filter((r) => r.groupNo === g).length },
          }));
        },
        create: async ({ data }: any) => void entries.push({ ...data }),
      },
    };
    const prisma: any = { ...tx, $transaction: (fn: any) => fn(tx) };
    return { prisma, entries };
  };

  it('joins the first group and adds up later XP', async () => {
    const { prisma, entries } = stateful();
    await recordLeagueXp(prisma, 'a', 10);
    await recordLeagueXp(prisma, 'a', 5);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ groupNo: 1, tier: 'BRONZE', xp: 15 });
  });
  it('starts a new group after 30 learners', async () => {
    const { prisma, entries } = stateful();
    for (let i = 0; i < 31; i += 1) await recordLeagueXp(prisma, `u${i}`, 1);
    expect(entries.filter((e) => e.groupNo === 1)).toHaveLength(30);
    expect(entries.filter((e) => e.groupNo === 2)).toHaveLength(1);
  });
  it('ignores zero XP and hidden learners', async () => {
    const { prisma, entries } = stateful();
    await recordLeagueXp(prisma, 'a', 0);
    prisma.user.findUnique.mockResolvedValue({
      leaderboardHidden: true,
      isActive: true,
      bannedAt: null,
    });
    await recordLeagueXp(prisma, 'b', 10);
    expect(entries).toHaveLength(0);
  });
});
