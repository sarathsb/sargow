import { Injectable, Logger } from '@nestjs/common';
import { AttemptStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { ADULT_AGE, isMinor } from '../family/minor-rules';

const NAME_SELECT = {
  id: true,
  displayName: true,
  preference: { select: { birthYear: true, leaderboardNickname: true } },
} satisfies Prisma.UserSelect;

/** FR-LDR-03: a child (or unknown age) is never shown by their real name. */
export function publicName(user?: {
  displayName: string | null;
  preference?: {
    birthYear: number | null;
    leaderboardNickname: string | null;
  } | null;
}): string {
  const child = isMinor(user?.preference?.birthYear ?? null);
  return (
    (child ? user?.preference?.leaderboardNickname : user?.displayName) ??
    'Learner'
  );
}

/** A full board is thousands of rows; the 5 s default is too tight. */
const RECOMPUTE_TX = { maxWait: 10_000, timeout: 60_000 };

export type LeaderboardPeriod = 'daily' | 'weekly' | 'monthly' | 'all_time';

@Injectable()
export class LeaderboardsService {
  private readonly logger = new Logger(LeaderboardsService.name);
  private readonly running = new Map<string, Promise<void>>();
  private readonly queued = new Map<string, Promise<void>>();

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
        deletionRequestedAt: null,
        OR: [
          { parentalConsentAt: { not: null } },
          { preference: { is: { birthYear: { lte: adultYear } } } },
        ],
      },
      select: NAME_SELECT,
    });
    const byId = new Map(users.map((u) => [u.id, u]));
    return rows
      .filter((r) => byId.has(r.userId))
      .map((r) => ({
        ...r,
        user: { id: r.userId, displayName: publicName(byId.get(r.userId)) },
      }));
  }

  /** Learners who chose this district, ranked among themselves. */
  async listDistrict(params: {
    period: LeaderboardPeriod;
    periodKey?: string;
    examId?: string;
    district: string;
  }) {
    const adultYear = new Date().getFullYear() - ADULT_AGE;
    const members = await this.prisma.user.findMany({
      where: {
        preference: { is: { district: params.district } },
        leaderboardHidden: false,
        deletionRequestedAt: null,
        OR: [
          { parentalConsentAt: { not: null } },
          { preference: { is: { birthYear: { lte: adultYear } } } },
        ],
      },
      select: NAME_SELECT,
    });
    const byId = new Map(members.map((m) => [m.id, m]));
    const rows = await this.list({ ...params, userIds: [...byId.keys()] });
    return rows.map((row, index) => ({
      ...row,
      rank: index + 1,
      user: { id: row.userId, displayName: publicName(byId.get(row.userId)) },
    }));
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
      for (const scope of examId ? [examId, null] : [null]) {
        const periodKey = this.periodKey(period);
        try {
          await this.recomputeCoalesced(period, periodKey, scope);
        } catch (err) {
          this.logger.error(
            `Leaderboard recompute failed (${period} ${periodKey}, exam ${scope ?? 'all'}, after attempt by ${userId}): ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
    }
  }

  /**
   * One run per board at a time in this process, plus at most one waiting run
   * that every later request shares (it reads their attempts too).
   */
  private recomputeCoalesced(
    period: LeaderboardPeriod,
    periodKey: string,
    examId: string | null,
  ): Promise<void> {
    const key = `${period}:${periodKey}:${examId ?? 'all'}`;
    const waiting = this.queued.get(key);
    if (waiting) return waiting;

    const run = (): Promise<void> => {
      this.queued.delete(key);
      const current = this.recomputePeriod(period, periodKey, examId)
        .then(() => undefined)
        .finally(() => this.running.delete(key));
      this.running.set(key, current);
      return current;
    };

    const active = this.running.get(key);
    if (!active) return run();
    const next = active.then(run, run);
    this.queued.set(key, next);
    return next;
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
        deletionRequestedAt: null,
      },
      ...(range ? { submittedAt: { gte: range.from, lt: range.to } } : {}),
      ...(examId
        ? {
            OR: [{ quiz: { examId } }, { mockTest: { examId } }],
          }
        : {}),
    };

    // Locked across processes, and read inside the lock so a later run never
    // writes older totals over newer ones.
    const count = await this.prisma.$transaction(async (tx) => {
      const lockKey = `leaderboard:${period}:${periodKey}:${examId ?? 'all'}`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

      const grouped = await tx.attempt.groupBy({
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

      await tx.leaderboardEntry.deleteMany({
        where: { period, periodKey, examId },
      });
      if (!ranked.length) return 0;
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
      return ranked.length;
    }, RECOMPUTE_TX);

    return { period, periodKey, examId, count };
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
