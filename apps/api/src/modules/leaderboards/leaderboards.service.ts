import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { AttemptStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { ADULT_AGE, isMinor } from '../family/minor-rules';

const NAME_SELECT = {
  id: true,
  displayName: true,
  preference: {
    select: { birthYear: true, leaderboardNickname: true, avatar: true },
  },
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

/** Preset avatar id, or null; safe for children (no photos). */
export function publicAvatar(user?: {
  preference?: { avatar?: string | null } | null;
}): string | null {
  return user?.preference?.avatar ?? null;
}

/** A full board is thousands of rows; the 5 s default is too tight. */
const RECOMPUTE_TX = { maxWait: 10_000, timeout: 60_000 };

/** Updates wait behind a running rebuild; cap them so they leave the pool free. */
const MAX_CONCURRENT_UPDATES = 3;

const PERIODS = ['daily', 'weekly', 'monthly', 'all_time'] as const;

const boardLock = (period: string, periodKey: string, examId: string | null) =>
  `leaderboard:${period}:${periodKey}:${examId ?? 'all'}`;

export type LeaderboardPeriod = 'daily' | 'weekly' | 'monthly' | 'all_time';

@Injectable()
export class LeaderboardsService implements OnModuleDestroy {
  private readonly logger = new Logger(LeaderboardsService.name);
  private readonly pending = new Set<Promise<void>>();
  private readonly waiting: Array<() => void> = [];
  private active = 0;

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
    const rows = await this.prisma.leaderboardEntry.findMany({
      where: {
        ...(params.userIds ? { userId: { in: params.userIds } } : {}),
        period: params.period,
        periodKey,
        examId: params.examId ?? null,
      },
      // Ranked on read: a submit updates one row, not everyone's stored rank.
      orderBy: [{ score: 'desc' }, { userId: 'asc' }],
      take: 100,
    });
    return rows.map((row, index) => ({ ...row, rank: index + 1 }));
  }

  /** `viewerId` marks the caller's own row with `me: true`, for "share my rank". */
  async listWithUsers(params: {
    period: LeaderboardPeriod;
    periodKey?: string;
    examId?: string;
    viewerId?: string;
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
        me: r.userId === params.viewerId,
        user: {
          id: r.userId,
          displayName: publicName(byId.get(r.userId)),
          avatar: publicAvatar(byId.get(r.userId)),
        },
      }));
  }

  /** Learners who chose this district, ranked among themselves. */
  async listDistrict(params: {
    period: LeaderboardPeriod;
    periodKey?: string;
    examId?: string;
    district: string;
    viewerId?: string;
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
    const { viewerId, ...query } = params;
    const rows = await this.list({ ...query, userIds: [...byId.keys()] });
    return rows.map((row, index) => ({
      ...row,
      rank: index + 1,
      me: row.userId === viewerId,
      user: {
        id: row.userId,
        displayName: publicName(byId.get(row.userId)),
        avatar: publicAvatar(byId.get(row.userId)),
      },
    }));
  }

  /**
   * After a submit: rewrite only this learner's rows (daily, weekly, monthly
   * and all time, for the exam and overall). The hourly rebuild repairs any
   * update lost to a crash.
   */
  recomputeForUser(userId: string, examId: string | null): Promise<void> {
    const task = this.limited(() => this.updateUser(userId, examId));
    this.pending.add(task);
    return task.finally(() => this.pending.delete(task));
  }

  /** Let updates already accepted finish on a graceful shutdown. */
  async onModuleDestroy() {
    await Promise.allSettled([...this.pending]);
  }

  private async limited(run: () => Promise<void>): Promise<void> {
    if (this.active >= MAX_CONCURRENT_UPDATES) {
      // The finishing task hands its slot over, so `active` is unchanged.
      await new Promise<void>((wake) => this.waiting.push(wake));
    } else {
      this.active += 1;
    }
    try {
      await run();
    } finally {
      const next = this.waiting.shift();
      if (next) next();
      else this.active -= 1;
    }
  }

  private async updateUser(userId: string, examId: string | null) {
    for (const period of PERIODS) {
      for (const scope of examId ? [examId, null] : [null]) {
        const periodKey = this.periodKey(period);
        try {
          await this.updateEntry(userId, period, periodKey, scope);
        } catch (err) {
          this.logger.error(
            `Leaderboard update failed (${period} ${periodKey}, exam ${scope ?? 'all'}, user ${userId}): ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
    }
  }

  private async updateEntry(
    userId: string,
    period: LeaderboardPeriod,
    periodKey: string,
    examId: string | null,
  ) {
    const lockKey = boardLock(period, periodKey, examId);
    const userKey = `${lockKey}:${userId}`;
    await this.prisma.$transaction(async (tx) => {
      // Shared with other learners, but never during a rebuild of this board.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(hashtext(${lockKey}))`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userKey}))`;

      const total = await tx.attempt.aggregate({
        where: { ...this.scoredAttempts(period, periodKey, examId), userId },
        _sum: { score: true },
        _count: { _all: true },
      });
      // Not an upsert: Postgres treats the null exam of overall boards as distinct.
      await tx.leaderboardEntry.deleteMany({
        where: { period, periodKey, examId, userId },
      });
      if (!total._count._all) return;
      await tx.leaderboardEntry.create({
        data: {
          period,
          periodKey,
          examId,
          userId,
          score: new Prisma.Decimal(total._sum.score ?? 0),
          rank: 0,
          metadata: { attempts: total._count._all },
          computedAt: new Date(),
        },
      });
    }, RECOMPUTE_TX);
  }

  /** Submitted attempts that count towards one board. */
  private scoredAttempts(
    period: LeaderboardPeriod,
    periodKey: string,
    examId: string | null,
  ): Prisma.AttemptWhereInput {
    const range = this.rangeFor(period, periodKey);
    return {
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
        ? { OR: [{ quiz: { examId } }, { mockTest: { examId } }] }
        : {}),
    };
  }

  async recomputePeriod(
    period: LeaderboardPeriod,
    periodKey: string,
    examId: string | null,
  ) {
    const where = this.scoredAttempts(period, periodKey, examId);

    // Locked across processes, and read inside the lock so a later run never
    // writes older totals over newer ones.
    const count = await this.prisma.$transaction(async (tx) => {
      const lockKey = boardLock(period, periodKey, examId);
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

  /** Hourly repair: overall boards, and those of exams attempted lately. */
  async scheduledRecompute() {
    let examIds: string[] = [];
    try {
      const now = new Date();
      const since = new Date(
        Math.min(
          ...(['weekly', 'monthly'] as const).map((p) =>
            this.rangeFor(p, this.periodKey(p, now))!.from.getTime(),
          ),
        ),
      );
      const rows = await this.prisma.$queryRaw<{ examId: string }[]>`
        SELECT DISTINCT COALESCE(q.exam_id, m.exam_id) AS "examId"
        FROM attempts a
        LEFT JOIN quizzes q ON q.id = a.quiz_id
        LEFT JOIN mock_tests m ON m.id = a.mock_test_id
        WHERE a.submitted_at >= ${since}
          AND COALESCE(q.exam_id, m.exam_id) IS NOT NULL`;
      examIds = rows.map((r) => r.examId);
    } catch (err) {
      this.logger.error(
        `Leaderboard exam lookup failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    for (const period of PERIODS) {
      for (const examId of [null, ...examIds]) {
        try {
          await this.recomputePeriod(period, this.periodKey(period), examId);
        } catch (err) {
          this.logger.error(
            `Leaderboard recompute failed (${period}, exam ${examId ?? 'all'}): ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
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
