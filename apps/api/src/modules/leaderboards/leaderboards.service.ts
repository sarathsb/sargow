import { Injectable, Logger } from '@nestjs/common';
import { AttemptStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { ADULT_AGE } from '../family/minor-rules';

export type LeaderboardPeriod = 'daily' | 'weekly' | 'monthly' | 'all_time';

@Injectable()
export class LeaderboardsService {
  private readonly logger = new Logger(LeaderboardsService.name);

  constructor(private readonly prisma: PrismaService) {}

  periodKey(period: LeaderboardPeriod, at = new Date()) {
    if (period === 'all_time') return 'all';
    if (period === 'monthly') return at.toISOString().slice(0, 7);
    if (period === 'weekly') {
      const d = new Date(
        Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()),
      );
      const day = d.getUTCDay() || 7;
      d.setUTCDate(d.getUTCDate() - day + 1);
      return d.toISOString().slice(0, 10);
    }
    return at.toISOString().slice(0, 10);
  }

  async list(params: {
    period: LeaderboardPeriod;
    periodKey?: string;
    examId?: string;
    userIds?: string[];
  }) {
    const periodKey = params.periodKey ?? this.periodKey(params.period);
    return this.prisma.leaderboardEntry.findMany({
      where: {
        ...(params.userIds ? { userId: { in: params.userIds } } : {}),
        period: params.period,
        periodKey,
        examId: params.examId ?? null,
      },
      orderBy: { rank: 'asc' },
      take: 100,
    });
  }

  async listWithUsers(params: {
    period: LeaderboardPeriod;
    periodKey?: string;
    examId?: string;
  }) {
    const rows = await this.list(params);
    // Public listing: leave out limited users (minor without parental consent;
    // unknown birth year counts as minor). Filtered in the query, not in memory.
    const adultYear = new Date().getFullYear() - ADULT_AGE;
    const users = await this.prisma.user.findMany({
      where: {
        id: { in: rows.map((r) => r.userId) },
        OR: [
          { parentalConsentAt: { not: null } },
          { preference: { is: { birthYear: { lte: adultYear } } } },
        ],
      },
      select: { id: true, displayName: true },
    });
    const byId = new Map(users.map((u) => [u.id, u]));
    return rows
      .filter((r) => byId.has(r.userId))
      .map((r) => ({ ...r, user: byId.get(r.userId) ?? null }));
  }

  /**
   * Learners who chose this district, ranked among themselves. A child is never
   * named here: a name next to a district says too much.
   */
  async listDistrict(params: { period: LeaderboardPeriod; periodKey?: string; examId?: string; district: string }) {
    const adultYear = new Date().getFullYear() - ADULT_AGE;
    const members = await this.prisma.user.findMany({
      where: {
        preference: { is: { district: params.district } },
        leaderboardHidden: false,
        OR: [{ parentalConsentAt: { not: null } }, { preference: { is: { birthYear: { lte: adultYear } } } }],
      },
      select: { id: true, displayName: true, preference: { select: { birthYear: true } } },
    });
    const byId = new Map(members.map((m) => [m.id, m]));
    const rows = await this.list({ ...params, userIds: [...byId.keys()] });
    return rows.map((row, index) => {
      const member = byId.get(row.userId);
      const adult = (member?.preference?.birthYear ?? Infinity) <= adultYear;
      return {
        ...row,
        rank: index + 1,
        user: { id: row.userId, displayName: adult ? (member?.displayName ?? 'Learner') : 'Learner' },
      };
    });
  }

  /** Recompute daily + weekly + monthly + all_time for a user's exam scope. */
  async recomputeForUser(userId: string, examId: string | null) {
    const periods: LeaderboardPeriod[] = [
      'daily',
      'weekly',
      'monthly',
      'all_time',
    ];
    for (const period of periods) {
      await this.recomputePeriod(period, this.periodKey(period), examId);
      if (examId) {
        await this.recomputePeriod(period, this.periodKey(period), null);
      }
    }
    void userId;
  }

  async recomputePeriod(
    period: LeaderboardPeriod,
    periodKey: string,
    examId: string | null,
  ) {
    const range = this.rangeFor(period, periodKey);
    const where: Prisma.AttemptWhereInput = {
      status: {
        in: [AttemptStatus.SUBMITTED, AttemptStatus.AUTO_SUBMITTED],
      },
      score: { not: null },
      user: {
        deletedAt: null,
        isActive: true,
        isSuspended: false,
        leaderboardHidden: false,
      },
      ...(range ? { submittedAt: { gte: range.from, lt: range.to } } : {}),
      ...(examId
        ? {
            OR: [{ quiz: { examId } }, { mockTest: { examId } }],
          }
        : {}),
    };

    const grouped = await this.prisma.attempt.groupBy({
      by: ['userId'],
      where,
      _sum: { score: true },
      _count: { _all: true },
    });

    const ranked = grouped
      .map((g) => ({
        userId: g.userId,
        score: new Prisma.Decimal(g._sum.score ?? 0),
        attempts: g._count._all,
      }))
      .sort((a, b) => {
        const cmp = Number(b.score) - Number(a.score);
        if (cmp !== 0) return cmp;
        return a.userId.localeCompare(b.userId);
      });

    await this.prisma.$transaction(async (tx) => {
      await tx.leaderboardEntry.deleteMany({
        where: {
          period,
          periodKey,
          examId,
        },
      });
      if (!ranked.length) return;
      await tx.leaderboardEntry.createMany({
        data: ranked.map((r, idx) => ({
          period,
          periodKey,
          examId,
          userId: r.userId,
          score: r.score,
          rank: idx + 1,
          metadata: { attempts: r.attempts },
          computedAt: new Date(),
        })),
      });
    });

    return { period, periodKey, examId, count: ranked.length };
  }

  async scheduledRecompute() {
    try {
      const periods: LeaderboardPeriod[] = [
        'daily',
        'weekly',
        'monthly',
        'all_time',
      ];
      for (const period of periods) {
        await this.recomputePeriod(period, this.periodKey(period), null);
      }
    } catch (err) {
      this.logger.error(
        `Leaderboard recompute failed: ${err instanceof Error ? err.message : err}`,
      );
    }
  }

  private rangeFor(
    period: LeaderboardPeriod,
    periodKey: string,
  ): { from: Date; to: Date } | null {
    if (period === 'all_time') return null;
    if (period === 'monthly') {
      const [y, m] = periodKey.split('-').map(Number);
      const from = new Date(Date.UTC(y, m - 1, 1));
      const to = new Date(Date.UTC(y, m, 1));
      return { from, to };
    }
    // daily / weekly keyed by start date YYYY-MM-DD
    const from = new Date(`${periodKey}T00:00:00.000Z`);
    const to = new Date(from);
    to.setUTCDate(to.getUTCDate() + (period === 'weekly' ? 7 : 1));
    return { from, to };
  }
}
