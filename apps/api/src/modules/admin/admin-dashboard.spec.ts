import {
  buildGrowth,
  istMonthStart,
  monthKeys,
} from './admin-dashboard.service';

describe('admin dashboard growth', () => {
  // 13 Nov 2026, 20:00 IST
  const now = new Date('2026-11-13T14:30:00Z');

  it('lists the last six IST months, oldest first', () => {
    expect(monthKeys(now, 6)).toEqual([
      '2026-06',
      '2026-07',
      '2026-08',
      '2026-09',
      '2026-10',
      '2026-11',
    ]);
  });

  it('uses the IST month boundary, not UTC', () => {
    // 31 Oct 2026 20:00 UTC is already 1 Nov in India
    expect(monthKeys(new Date('2026-10-31T20:00:00Z'), 1)).toEqual(['2026-11']);
    expect(istMonthStart(now, 0).toISOString()).toBe(
      '2026-10-31T18:30:00.000Z',
    );
    expect(istMonthStart(now, 5).toISOString()).toBe(
      '2026-05-31T18:30:00.000Z',
    );
  });

  it('builds running totals and fills empty months', () => {
    const rows = buildGrowth(
      ['2026-09', '2026-10', '2026-11'],
      [
        { month: '2026-09', count: BigInt(4) },
        { month: '2026-11', count: 2 },
      ],
      [{ month: '2026-10', count: BigInt(1) }],
      10,
      3,
    );
    expect(rows).toEqual([
      {
        month: '2026-09',
        newUsers: 4,
        newPremium: 0,
        totalUsers: 14,
        totalPremium: 3,
      },
      {
        month: '2026-10',
        newUsers: 0,
        newPremium: 1,
        totalUsers: 14,
        totalPremium: 4,
      },
      {
        month: '2026-11',
        newUsers: 2,
        newPremium: 0,
        totalUsers: 16,
        totalPremium: 4,
      },
    ]);
  });
});
