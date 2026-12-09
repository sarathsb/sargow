import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import {
  REWARD_DAYS,
  generateReferralCode,
  mayTakePart,
  normaliseCode,
  rewardEnd,
  withinRedeemWindow,
} from './referrals';
import { ReferralsService, settleReferralFor } from './referrals.service';

describe('referral rules', () => {
  it('codes are 7 characters without look-alikes', () => {
    for (let i = 0; i < 50; i += 1)
      expect(generateReferralCode()).toMatch(/^[A-HJKMNP-Z2-9]{7}$/);
  });
  it('cleans what people type', () => {
    expect(normaliseCode(' ab-c 234 ')).toBe('ABC234');
  });
  it('only adults with a known age take part', () => {
    expect(mayTakePart(1990)).toBe(true);
    expect(mayTakePart(new Date().getFullYear() - 12)).toBe(false);
    expect(mayTakePart(null)).toBe(false);
  });
  it('allows a code only in the first 14 days', () => {
    const now = new Date('2026-12-20T00:00:00Z');
    expect(withinRedeemWindow(new Date('2026-12-10T00:00:00Z'), now)).toBe(
      true,
    );
    expect(withinRedeemWindow(new Date('2026-12-01T00:00:00Z'), now)).toBe(
      false,
    );
  });
  it('starts free days after existing premium', () => {
    const now = new Date('2026-12-20T00:00:00Z');
    expect(rewardEnd(null, now).toISOString()).toBe('2026-12-27T00:00:00.000Z');
    expect(rewardEnd(new Date('2026-12-30T00:00:00Z'), now).toISOString()).toBe(
      '2027-01-06T00:00:00.000Z',
    );
    expect(rewardEnd(new Date('2026-12-01T00:00:00Z'), now).toISOString()).toBe(
      '2026-12-27T00:00:00.000Z',
    );
  });
});

function fake() {
  const users: Record<string, { createdAt: Date; birthYear: number | null }> =
    {};
  const codes: { userId: string; code: string }[] = [];
  const referrals: any[] = [];
  const subs: any[] = [];
  const attempts: string[] = [];
  const p2002 = () =>
    Object.assign(
      new (require('@prisma/client').Prisma.PrismaClientKnownRequestError)(
        'dup',
        { code: 'P2002', clientVersion: 'x' },
      ),
    );
  const prisma: any = {
    userPreference: {
      findUnique: async ({ where }: any) =>
        users[where.userId]
          ? { birthYear: users[where.userId].birthYear }
          : null,
    },
    user: { findUnique: async ({ where }: any) => users[where.id] ?? null },
    referralCode: {
      findUnique: async ({ where }: any) =>
        codes.find((c) =>
          where.userId ? c.userId === where.userId : c.code === where.code,
        ) ?? null,
      create: async ({ data }: any) => {
        if (codes.some((c) => c.code === data.code || c.userId === data.userId))
          throw p2002();
        codes.push(data);
        return data;
      },
    },
    referral: {
      findUnique: async ({ where }: any) =>
        referrals.find((r) => r.refereeId === where.refereeId) ?? null,
      findMany: async ({ where }: any) =>
        referrals.filter((r) => r.referrerId === where.referrerId),
      create: async ({ data }: any) => {
        if (referrals.some((r) => r.refereeId === data.refereeId))
          throw p2002();
        const row = {
          id: `r${referrals.length + 1}`,
          rewardedAt: null,
          ...data,
        };
        referrals.push(row);
        return row;
      },
      updateMany: async ({ where, data }: any) => {
        const r = referrals.find(
          (x) => x.id === where.id && x.rewardedAt === null,
        );
        if (!r) return { count: 0 };
        Object.assign(r, data);
        return { count: 1 };
      },
      count: async ({ where }: any) =>
        referrals.filter(
          (r) => r.referrerId === where.referrerId && r.rewardedAt,
        ).length,
    },
    attempt: {
      findFirst: async ({ where }: any) =>
        attempts.includes(where.userId) ? { id: 'a' } : null,
    },
    subscriptionPlan: { upsert: async () => ({ id: 'plan1' }) },
    subscription: {
      findFirst: async () => null,
      create: async ({ data }: any) => void subs.push(data),
    },
  };
  prisma.$transaction = async (fn: any) => fn(prisma);
  const adult = (id: string, daysOld = 1) =>
    (users[id] = {
      createdAt: new Date(Date.now() - daysOld * 86_400_000),
      birthYear: 1990,
    });
  return { prisma, users, codes, referrals, subs, attempts, adult };
}

describe('ReferralsService', () => {
  it('makes one stable code for an adult and none for a child', async () => {
    const f = fake();
    f.adult('a');
    f.users.k = {
      createdAt: new Date(),
      birthYear: new Date().getFullYear() - 10,
    };
    const s = new ReferralsService(f.prisma);
    const first = await s.mine('a');
    expect(first.eligible).toBe(true);
    expect((await s.mine('a')).code).toBe(first.code);
    const kid = await s.mine('k');
    expect(kid).toMatchObject({ eligible: false, code: null });
  });

  it('links a friend, then pays both once after the first quiz', async () => {
    const f = fake();
    f.adult('a', 100);
    f.adult('b');
    const s = new ReferralsService(f.prisma);
    const { code } = await s.mine('a');
    const joined = await s.redeem('b', code!.toLowerCase());
    expect(joined.referredBy).toBe(true);
    expect(joined.referredRewarded).toBe(false);
    expect(f.subs).toHaveLength(0);
    f.attempts.push('b');
    await settleReferralFor(f.prisma, 'b');
    await settleReferralFor(f.prisma, 'b');
    expect(f.subs.map((x) => x.userId).sort()).toEqual(['a', 'b']);
    expect(f.subs[0].externalReference).toMatch(/^referral:/);
    const mine = await s.mine('a');
    expect(mine).toMatchObject({
      invited: 1,
      rewarded: 1,
      earnedDays: REWARD_DAYS,
    });
  });

  it('pays at once when the friend already finished a quiz', async () => {
    const f = fake();
    f.adult('a', 100);
    f.adult('b');
    f.attempts.push('b');
    const s = new ReferralsService(f.prisma);
    const { code } = await s.mine('a');
    expect((await s.redeem('b', code!)).referredRewarded).toBe(true);
    expect(f.subs).toHaveLength(2);
  });

  it('refuses own code, unknown code, second code, late redeem and children', async () => {
    const f = fake();
    f.adult('a', 100);
    f.adult('b');
    f.adult('old', 40);
    f.users.k = {
      createdAt: new Date(),
      birthYear: new Date().getFullYear() - 10,
    };
    const s = new ReferralsService(f.prisma);
    const { code } = await s.mine('a');
    await expect(s.redeem('a', code!)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(s.redeem('b', 'ZZZZZZZ')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(s.redeem('old', code!)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(s.redeem('k', code!)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await s.redeem('b', code!);
    await expect(s.redeem('b', code!)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('stops paying the referrer after 10 friends but still pays the friend', async () => {
    const f = fake();
    f.adult('a', 100);
    const s = new ReferralsService(f.prisma);
    const { code } = await s.mine('a');
    for (let i = 0; i < 11; i += 1) {
      f.adult(`f${i}`);
      f.attempts.push(`f${i}`);
      await s.redeem(`f${i}`, code!);
    }
    expect(f.subs.filter((x) => x.userId === 'a')).toHaveLength(10);
    expect(f.subs.filter((x) => x.userId === 'f10')).toHaveLength(1);
  });
});
