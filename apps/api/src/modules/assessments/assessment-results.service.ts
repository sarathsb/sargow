import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AttemptStatus, Prisma } from '@prisma/client';
import {
  pageMeta,
  paginate,
  type PaginationQueryDto,
} from '../../common/dto/pagination.dto';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { can, type Caller } from '../content-admin/content-admin.service';
import {
  LeaderboardsService,
  type LeaderboardPeriod,
} from '../leaderboards/leaderboards.service';
import type {
  AssessmentKind,
  LeaderboardQueryDto,
  LeaderboardUserDto,
} from './dto';

const DONE = [AttemptStatus.SUBMITTED, AttemptStatus.AUTO_SUBMITTED];

/** Share of the top and bottom scorers used for the discrimination index. */
const GROUP = 0.27;

export type QuestionStat = {
  questionId: string;
  answered: number;
  skipped: number;
  correctRate: number | null;
  avgTimeSec: number | null;
  options: Record<string, number>;
  /** Top-group correct rate minus bottom-group correct rate (−1…1); null with too few attempts. */
  discrimination: number | null;
};

/**
 * Per-question analytics from submitted attempts. Pure so it can be tested
 * without a database.
 */
export function questionStats(
  attempts: Array<{ id: string; score: number }>,
  answers: Array<{
    attemptId: string;
    questionId: string;
    selectedKeys: string[];
    isCorrect: boolean | null;
    timeSpentSec: number | null;
  }>,
  questionIds: string[],
): QuestionStat[] {
  const sorted = [...attempts].sort((a, b) => b.score - a.score);
  const n = Math.floor(sorted.length * GROUP);
  const top = new Set(sorted.slice(0, n).map((a) => a.id));
  const bottom = new Set(sorted.slice(sorted.length - n).map((a) => a.id));
  return questionIds.map((qid) => {
    const rows = answers.filter((a) => a.questionId === qid);
    const answered = rows.filter((r) => r.selectedKeys.length > 0);
    const correct = answered.filter((r) => r.isCorrect).length;
    const times = answered.flatMap((r) =>
      r.timeSpentSec ? [r.timeSpentSec] : [],
    );
    const options: Record<string, number> = {};
    for (const r of answered)
      for (const k of r.selectedKeys) options[k] = (options[k] ?? 0) + 1;
    const rate = (group: Set<string>) => {
      const g = rows.filter((r) => group.has(r.attemptId));
      return g.length ? g.filter((r) => r.isCorrect).length / n : 0;
    };
    return {
      questionId: qid,
      answered: answered.length,
      // Submit writes a row for every question served, so no row means never asked.
      skipped: rows.length - answered.length,
      correctRate: answered.length
        ? Math.round((correct / answered.length) * 1000) / 10
        : null,
      avgTimeSec: times.length
        ? Math.round(times.reduce((a, b) => a + b, 0) / times.length)
        : null,
      options,
      discrimination:
        n >= 5 ? Math.round((rate(top) - rate(bottom)) * 100) / 100 : null,
    };
  });
}

@Injectable()
export class AssessmentResultsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly leaderboards: LeaderboardsService,
  ) {}

  private need(caller: Caller, p: string) {
    if (!can(caller, p)) throw new ForbiddenException(`You need ${p}`);
  }

  private owner(kind: AssessmentKind, id: string): Prisma.AttemptWhereInput {
    return kind === 'quizzes'
      ? { quizId: id, scheduledAssessmentId: null }
      : { mockTestId: id };
  }

  private async exists(kind: AssessmentKind, id: string) {
    const found =
      kind === 'quizzes'
        ? await this.prisma.quiz.count({ where: { id, deletedAt: null } })
        : await this.prisma.mockTest.count({ where: { id, deletedAt: null } });
    if (!found) throw new NotFoundException('Not found');
  }

  /** Summary, score distribution and the attempts list. */
  async results(
    kind: AssessmentKind,
    id: string,
    q: PaginationQueryDto,
    caller: Caller,
  ) {
    this.need(caller, 'question.read');
    await this.exists(kind, id);
    const done: Prisma.AttemptWhereInput = {
      ...this.owner(kind, id),
      status: { in: DONE },
    };
    const { skip, take, page, limit } = paginate(q.page, q.limit);
    const [agg, users, inProgress, scores, rows, total] = await Promise.all([
      this.prisma.attempt.aggregate({
        where: done,
        _count: { _all: true },
        _avg: { score: true, accuracy: true, durationSec: true },
      }),
      this.prisma.attempt
        .groupBy({ by: ['userId'], where: done })
        .then((g) => g.length),
      this.prisma.attempt.count({
        where: { ...this.owner(kind, id), status: AttemptStatus.IN_PROGRESS },
      }),
      this.prisma.attempt.findMany({
        where: done,
        select: { score: true, maxScore: true },
        take: 20000,
      }),
      this.prisma.attempt.findMany({
        where: done,
        skip,
        take,
        orderBy: { submittedAt: 'desc' },
        select: {
          id: true,
          score: true,
          maxScore: true,
          accuracy: true,
          durationSec: true,
          submittedAt: true,
          status: true,
          correctCount: true,
          wrongCount: true,
          skippedCount: true,
          user: { select: { id: true, displayName: true, email: true } },
        },
      }),
      this.prisma.attempt.count({ where: done }),
    ]);
    // 10 buckets of percentage score: 0–9, 10–19, … 90–100.
    const buckets = Array.from({ length: 10 }, (_, i) => ({
      from: i * 10,
      to: i === 9 ? 100 : i * 10 + 9,
      count: 0,
    }));
    for (const s of scores) {
      const max = Number(s.maxScore ?? 0);
      if (!max) continue;
      const pct = Math.max(
        0,
        Math.min(100, (Number(s.score ?? 0) / max) * 100),
      );
      buckets[Math.min(9, Math.floor(pct / 10))].count += 1;
    }
    const num = (v: Prisma.Decimal | number | null) =>
      v === null ? null : Math.round(Number(v) * 100) / 100;
    return {
      summary: {
        attempts: agg._count._all,
        learners: users,
        inProgress,
        avgScore: num(agg._avg.score),
        avgAccuracy: num(agg._avg.accuracy),
        avgDurationSec:
          agg._avg.durationSec === null
            ? null
            : Math.round(agg._avg.durationSec),
      },
      distribution: buckets,
      items: rows.map((r) => ({
        ...r,
        score: num(r.score),
        maxScore: num(r.maxScore),
        accuracy: num(r.accuracy),
      })),
      meta: pageMeta(total, page, limit),
    };
  }

  /** Per-question correct rate, timing, option spread and discrimination. */
  async analytics(kind: AssessmentKind, id: string, caller: Caller) {
    this.need(caller, 'question.read');
    await this.exists(kind, id);
    const items =
      kind === 'quizzes'
        ? await this.prisma.quizQuestion.findMany({
            where: { quizId: id },
            orderBy: { sortOrder: 'asc' },
            select: {
              questionId: true,
              question: {
                select: {
                  stem: true,
                  options: {
                    select: { key: true, isCorrect: true },
                    orderBy: { sortOrder: 'asc' },
                  },
                },
              },
            },
          })
        : await this.prisma.mockTestQuestion.findMany({
            where: { mockTestId: id },
            orderBy: { sortOrder: 'asc' },
            select: {
              questionId: true,
              question: {
                select: {
                  stem: true,
                  options: {
                    select: { key: true, isCorrect: true },
                    orderBy: { sortOrder: 'asc' },
                  },
                },
              },
            },
          });
    const attempts = await this.prisma.attempt.findMany({
      where: { ...this.owner(kind, id), status: { in: DONE } },
      orderBy: { submittedAt: 'desc' },
      take: 5000,
      select: { id: true, score: true },
    });
    const answers = attempts.length
      ? await this.prisma.attemptAnswer.findMany({
          where: { attemptId: { in: attempts.map((a) => a.id) } },
          select: {
            attemptId: true,
            questionId: true,
            selectedKeys: true,
            isCorrect: true,
            timeSpentSec: true,
          },
        })
      : [];
    const stats = questionStats(
      attempts.map((a) => ({ id: a.id, score: Number(a.score ?? 0) })),
      answers,
      items.map((i) => i.questionId),
    );
    return {
      attempts: attempts.length,
      questions: items.map((i, idx) => ({
        ...stats[idx],
        stem: i.question.stem,
        options: i.question.options.map((o) => ({
          key: o.key,
          isCorrect: o.isCorrect,
          picked: stats[idx].options[o.key] ?? 0,
        })),
      })),
    };
  }

  // ── Leaderboards ─────────────────────────────────────────────────────────
  async leaderboard(q: LeaderboardQueryDto, caller: Caller) {
    this.need(caller, 'leaderboard.manage');
    const period = q.period;
    const periodKey = q.periodKey ?? this.leaderboards.periodKey(period);
    const rows = await this.leaderboards.list({
      period,
      periodKey,
      examId: q.examId,
    });
    const users = await this.prisma.user.findMany({
      where: { id: { in: rows.map((r) => r.userId) } },
      select: {
        id: true,
        displayName: true,
        email: true,
        leaderboardHidden: true,
      },
    });
    const byId = new Map(users.map((u) => [u.id, u]));
    const hidden = await this.prisma.user.findMany({
      where: { leaderboardHidden: true, deletedAt: null },
      select: { id: true, displayName: true, email: true },
      take: 200,
    });
    return {
      period,
      periodKey,
      computedAt: rows[0]?.computedAt ?? null,
      entries: rows.map((r) => ({
        rank: r.rank,
        score: Number(r.score),
        metadata: r.metadata,
        user: byId.get(r.userId) ?? { id: r.userId },
      })),
      hidden,
    };
  }

  async recompute(q: LeaderboardQueryDto, caller: Caller) {
    this.need(caller, 'leaderboard.manage');
    const period = q.period;
    const res = await this.leaderboards.recomputePeriod(
      period,
      q.periodKey ?? this.leaderboards.periodKey(period),
      q.examId ?? null,
    );
    await this.audit.log({
      actorId: caller.id,
      action: 'LEADERBOARD_RECOMPUTED',
      entityType: 'Leaderboard',
      entityId: `${res.period}:${res.periodKey}`,
      after: res,
      ipAddress: caller.ip,
    });
    return res;
  }

  /** Hide a learner from boards, or replace an offensive display name. */
  async moderateUser(userId: string, dto: LeaderboardUserDto, caller: Caller) {
    this.need(caller, 'leaderboard.manage');
    const before = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { displayName: true, leaderboardHidden: true },
    });
    if (!before) throw new NotFoundException('User not found');
    const after = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.hidden !== undefined ? { leaderboardHidden: dto.hidden } : {}),
        ...(dto.displayName !== undefined
          ? { displayName: dto.displayName.trim() || null }
          : {}),
      },
      select: { id: true, displayName: true, leaderboardHidden: true },
    });
    await this.audit.log({
      actorId: caller.id,
      action: 'LEADERBOARD_USER_MODERATED',
      entityType: 'User',
      entityId: userId,
      before,
      after,
      ipAddress: caller.ip,
    });
    // Take effect now on the current boards.
    if (dto.hidden !== undefined) {
      for (const p of [
        'daily',
        'weekly',
        'monthly',
        'all_time',
      ] as LeaderboardPeriod[]) {
        await this.leaderboards.recomputePeriod(
          p,
          this.leaderboards.periodKey(p),
          null,
        );
      }
    }
    return after;
  }
}
