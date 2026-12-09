import { createAttemptOnce } from '../quizzes/create-attempt-once';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AttemptStatus,
  AttemptType,
  ContentStatus,
  Prisma,
} from '@prisma/client';
import {
  pageMeta,
  paginate,
  PaginationQueryDto,
} from '../../common/dto/pagination.dto';
import { PrismaService } from '../../prisma/prisma.module';
import { recordAttemptTracking, studyDay } from '../progress/learner-tracking';
import { awardXp } from '../progress/levels';
import { recordLeagueXp } from '../leagues/league-xp';
import { recordMistakes } from '../quizzes/mistakes';
import { LeaderboardsService } from '../leaderboards/leaderboards.service';
import { EntitlementsService } from '../subscriptions/entitlements.service';
import {
  attemptEndsAt,
  isAttemptExpired,
  isWithinSubmitGrace,
  scoreAttemptAnswers,
} from '../quizzes/scoring';
import { assertAttemptWindow } from '../assessments/window';

export type SubmitAnswer = {
  questionId: string;
  selectedKeys: string[];
  markedForReview?: boolean;
};
import {
  askedOnly,
  askedQuery,
  hasServable,
  maxScoreFor,
  servableRows,
  servedSet,
  provenanceOf,
  toPlayable,
} from '../quizzes/served-questions';
import { subjectBreakdown } from './breakdown';
import { correctAnswerOf, typedOf } from '../quizzes/typed-answers';
import { standingOf } from './standing';

/** Scoring writes many rows; the 5 s default is too tight for long papers. */
const SUBMIT_TX = { maxWait: 5_000, timeout: 20_000 };

@Injectable()
export class MockTestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementsService,
    private readonly leaderboards: LeaderboardsService,
  ) {}

  async list(
    query: PaginationQueryDto,
    filter: { examId?: string; examSlug?: string; paperType?: string } = {},
  ) {
    const { examId, examSlug, paperType } = filter;
    const { skip, take, page, limit } = paginate(query.page, query.limit);
    const where = {
      deletedAt: null,
      status: ContentStatus.PUBLISHED,
      questions: hasServable,
      ...(examId ? { examId } : {}),
      ...(examSlug ? { exam: { slug: examSlug } } : {}),
      ...(paperType === 'ANY'
        ? { paperType: { not: null } }
        : paperType
          ? { paperType }
          : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.mockTest.findMany({
        where,
        skip,
        take,
        orderBy: paperType
          ? [
              { paperYear: { sort: 'desc', nulls: 'last' } },
              { createdAt: 'desc' },
            ]
          : { createdAt: 'desc' },
        select: {
          paperType: true,
          paperYear: true,
          id: true,
          slug: true,
          title: true,
          description: true,
          isPremium: true,
          durationSec: true,
          totalMarks: true,
          exam: { select: { id: true, slug: true, name: true } },
          _count: { select: { questions: true } },
          questions: askedQuery,
        },
      }),
      this.prisma.mockTest.count({ where }),
    ]);
    return { items: items.map(askedOnly), meta: pageMeta(total, page, limit) };
  }

  async get(id: string) {
    const item = await this.prisma.mockTest.findFirst({
      where: { id, deletedAt: null, status: ContentStatus.PUBLISHED },
      include: {
        exam: { select: { id: true, slug: true, name: true } },
        _count: { select: { questions: true } },
        questions: askedQuery,
      },
    });
    if (!item) throw new NotFoundException('Mock test not found');
    return askedOnly(item);
  }

  async start(userId: string, mockTestId: string) {
    const mock = await this.get(mockTestId);
    if (mock.isPremium) {
      const premium = await this.entitlements.hasPremiumAccess(userId);
      if (!premium) {
        throw new ForbiddenException('Premium subscription required');
      }
    }

    const rows = await this.loadQuestionRows(mockTestId);

    const existing = await this.prisma.attempt.findFirst({
      where: {
        userId,
        mockTestId,
        status: AttemptStatus.IN_PROGRESS,
      },
    });

    if (existing) {
      if (isAttemptExpired(existing.startedAt, existing.durationSec)) {
        return this.submitAttempt(userId, existing.id, [], { forceAuto: true });
      }
      const saved = await this.prisma.attemptAnswer.findMany({
        where: { attemptId: existing.id },
        select: {
          questionId: true,
          selectedKeys: true,
          markedForReview: true,
        },
      });
      return {
        attempt: existing,
        questions: toPlayable(servedSet(rows, existing.metadata)),
        savedAnswers: saved,
        resumed: true,
        endsAt: attemptEndsAt(existing.startedAt, existing.durationSec),
        serverNow: new Date().toISOString(),
      };
    }

    assertAttemptWindow(mock);

    if (mock.maxAttempts != null && mock.maxAttempts > 0) {
      const completed = await this.prisma.attempt.count({
        where: {
          userId,
          mockTestId,
          status: {
            in: [AttemptStatus.SUBMITTED, AttemptStatus.AUTO_SUBMITTED],
          },
        },
      });
      if (completed >= mock.maxAttempts) {
        throw new ForbiddenException('Attempt limit reached');
      }
    }

    const served = servableRows(rows);

    const { attempt, created } = await createAttemptOnce(
      this.prisma,
      `attempt:${userId}:${mockTestId}`,
      { userId, mockTestId, status: AttemptStatus.IN_PROGRESS },
      {
        userId,
        mockTestId,
        type: AttemptType.MOCK_TEST,
        status: AttemptStatus.IN_PROGRESS,
        maxScore: maxScoreFor(rows, served, mock.totalMarks),
        metadata: { questionIds: served.map((q) => q.questionId) },
        durationSec: mock.durationSec,
      },
    );

    return {
      attempt,
      questions: toPlayable(servedSet(rows, attempt.metadata)),
      savedAnswers: [],
      // False when a parallel start created it a moment earlier.
      resumed: !created,
      endsAt: attemptEndsAt(attempt.startedAt, attempt.durationSec),
      serverNow: new Date().toISOString(),
    };
  }

  async saveProgress(
    userId: string,
    mockTestId: string,
    attemptId: string,
    answers: SubmitAnswer[],
  ) {
    const attempt = await this.prisma.attempt.findFirst({
      where: {
        id: attemptId,
        userId,
        mockTestId,
        status: AttemptStatus.IN_PROGRESS,
      },
    });
    if (!attempt) throw new NotFoundException('Active attempt not found');
    if (isAttemptExpired(attempt.startedAt, attempt.durationSec)) {
      throw new ConflictException('Attempt expired; submit instead');
    }

    const questionIds = new Set(
      servedSet(
        await this.prisma.mockTestQuestion.findMany({
          where: { mockTestId },
          select: { questionId: true },
        }),
        attempt.metadata,
      ).map((q) => q.questionId),
    );

    await this.prisma.$transaction(async (tx) => {
      for (const a of answers) {
        if (!questionIds.has(a.questionId)) continue;
        await tx.attemptAnswer.upsert({
          where: {
            attemptId_questionId: {
              attemptId,
              questionId: a.questionId,
            },
          },
          create: {
            attemptId,
            questionId: a.questionId,
            selectedKeys: a.selectedKeys ?? [],
            markedForReview: Boolean(a.markedForReview),
            answeredAt: a.selectedKeys?.length ? new Date() : null,
          },
          update: {
            selectedKeys: a.selectedKeys ?? [],
            markedForReview: Boolean(a.markedForReview),
            answeredAt: a.selectedKeys?.length ? new Date() : null,
          },
        });
      }
    });

    return { saved: true, attemptId, serverNow: new Date().toISOString() };
  }

  /** Backward-compatible submit by mockTestId (uses active attempt). */
  async submit(
    userId: string,
    mockTestId: string,
    answers: SubmitAnswer[],
    opts?: { forceAuto?: boolean; attemptId?: string },
  ) {
    if (opts?.attemptId) {
      return this.submitAttempt(userId, opts.attemptId, answers, {
        forceAuto: opts.forceAuto,
        expectedMockTestId: mockTestId,
      });
    }
    const inProgress = await this.prisma.attempt.findFirst({
      where: {
        userId,
        mockTestId,
        status: AttemptStatus.IN_PROGRESS,
      },
    });
    if (!inProgress) {
      const latest = await this.prisma.attempt.findFirst({
        where: {
          userId,
          mockTestId,
          status: {
            in: [AttemptStatus.SUBMITTED, AttemptStatus.AUTO_SUBMITTED],
          },
        },
        orderBy: { submittedAt: 'desc' },
      });
      if (latest) return this.buildResultPayload(latest.id);
      throw new NotFoundException('Active attempt not found');
    }
    return this.submitAttempt(userId, inProgress.id, answers, {
      forceAuto: opts?.forceAuto,
      expectedMockTestId: mockTestId,
    });
  }

  async submitAttempt(
    userId: string,
    attemptId: string,
    answers: SubmitAnswer[],
    opts?: { forceAuto?: boolean; expectedMockTestId?: string },
  ) {
    const attempt = await this.prisma.attempt.findFirst({
      where: { id: attemptId, userId },
    });
    if (!attempt) throw new NotFoundException('Attempt not found');
    if (
      opts?.expectedMockTestId &&
      attempt.mockTestId &&
      attempt.mockTestId !== opts.expectedMockTestId
    ) {
      throw new ForbiddenException('Attempt does not belong to this mock test');
    }
    if (
      attempt.status === AttemptStatus.SUBMITTED ||
      attempt.status === AttemptStatus.AUTO_SUBMITTED
    ) {
      return this.buildResultPayload(attempt.id);
    }
    if (attempt.status !== AttemptStatus.IN_PROGRESS) {
      throw new ConflictException('Attempt is not in progress');
    }
    if (!attempt.mockTestId) {
      throw new BadRequestException('Attempt is not a mock test attempt');
    }

    const mockTestId = attempt.mockTestId;
    const expired = isAttemptExpired(attempt.startedAt, attempt.durationSec);
    const status =
      expired || opts?.forceAuto
        ? AttemptStatus.AUTO_SUBMITTED
        : AttemptStatus.SUBMITTED;

    const saved = await this.prisma.attemptAnswer.findMany({
      where: { attemptId: attempt.id },
    });
    const answerMap = new Map<string, SubmitAnswer>();
    for (const s of saved) {
      answerMap.set(s.questionId, {
        questionId: s.questionId,
        selectedKeys: s.selectedKeys,
        markedForReview: s.markedForReview,
      });
    }
    if (
      !expired ||
      isWithinSubmitGrace(attempt.startedAt, attempt.durationSec)
    ) {
      for (const a of answers) answerMap.set(a.questionId, a);
    } else if (answers.length && !saved.length) {
      for (const a of answers) answerMap.set(a.questionId, a);
    }

    const mock = await this.prisma.mockTest.findUnique({
      where: { id: mockTestId },
    });
    const mockQuestions = servedSet(
      await this.prisma.mockTestQuestion.findMany({
        where: { mockTestId },
        include: { question: { include: { options: true } } },
        orderBy: { sortOrder: 'asc' },
      }),
      attempt.metadata,
    );

    const scored = scoreAttemptAnswers({
      negativeMark: mock?.negativeMark,
      answers: mockQuestions.map((mq) => {
        const submitted = answerMap.get(mq.questionId);
        return {
          questionId: mq.questionId,
          selectedKeys: submitted?.selectedKeys ?? [],
          markedForReview: submitted?.markedForReview,
          marks: mq.marks,
          correctKeys: mq.question.options
            .filter((o) => o.isCorrect)
            .map((o) => o.key),
          validOptionKeys: mq.question.options.map((o) => o.key),
          typed: typedOf(mq.question),
        };
      }),
    });

    const submittedAt = new Date();
    const timeTakenSec = Math.max(
      0,
      Math.floor((submittedAt.getTime() - attempt.startedAt.getTime()) / 1000),
    );

    const locked = await this.prisma.$transaction(async (tx) => {
      const claim = await tx.attempt.updateMany({
        where: { id: attempt.id, status: AttemptStatus.IN_PROGRESS },
        data: {
          status,
          submittedAt,
          score: scored.score,
          correctCount: scored.correctCount,
          wrongCount: scored.wrongCount,
          skippedCount: scored.skippedCount,
          accuracy: scored.accuracy,
          metadata: {
            ...((attempt.metadata ?? {}) as Prisma.JsonObject),
            timeTakenSec,
            autoSubmitted: status === AttemptStatus.AUTO_SUBMITTED,
            negativeMark: Number(mock?.negativeMark ?? 0),
          },
        },
      });
      if (claim.count === 0) return false;

      await tx.attemptAnswer.deleteMany({ where: { attemptId: attempt.id } });
      await tx.attemptAnswer.createMany({
        data: scored.rows.map((r) => ({
          attemptId: attempt.id,
          questionId: r.questionId,
          selectedKeys: r.selectedKeys,
          isCorrect: r.isCorrect,
          marksAwarded: r.marksAwarded,
          markedForReview: r.markedForReview,
          answeredAt: r.answeredAt,
        })),
      });

      if (!attempt.scheduledAssessmentId) {
        await recordMistakes(
          tx,
          userId,
          scored.rows
            .filter((r) => r.selectedKeys.length > 0 && r.isCorrect === false)
            .map((r) => r.questionId),
          studyDay(submittedAt),
        );
      }

      const xpGain = Math.max(1, Math.round(Number(scored.score)));
      await awardXp(tx, userId, xpGain);

      const topicByQuestion = new Map(
        mockQuestions.map((q) => [q.questionId, q.question.topicId]),
      );
      await recordAttemptTracking(tx, {
        userId,
        submittedAt,
        timeTakenSec,
        answers: scored.rows.map((r) => ({
          topicId: topicByQuestion.get(r.questionId) ?? null,
          isCorrect: r.isCorrect,
        })),
      });

      return true;
    }, SUBMIT_TX);

    if (!locked) {
      return this.buildResultPayload(attempt.id);
    }

    void this.leaderboards
      .recomputeForUser(userId, mock?.examId ?? null)
      .catch(() => undefined);
    void recordLeagueXp(
      this.prisma,
      userId,
      Math.max(1, Math.round(Number(scored.score))),
    ).catch(() => undefined);

    return this.buildResultPayload(attempt.id);
  }

  async getAttemptReview(
    userId: string,
    mockTestId: string,
    attemptId: string,
  ) {
    const attempt = await this.prisma.attempt.findFirst({
      where: {
        id: attemptId,
        userId,
        mockTestId,
        status: { in: [AttemptStatus.SUBMITTED, AttemptStatus.AUTO_SUBMITTED] },
      },
    });
    if (!attempt) throw new NotFoundException('Submitted attempt not found');
    return this.buildResultPayload(attempt.id);
  }

  private async buildResultPayload(attemptId: string) {
    const attempt = await this.prisma.attempt.findUniqueOrThrow({
      where: { id: attemptId },
      include: {
        answers: true,
        mockTest: {
          select: {
            id: true,
            title: true,
            description: true,
            totalMarks: true,
            durationSec: true,
          },
        },
      },
    });

    const mockQuestions = await this.prisma.mockTestQuestion.findMany({
      where: { mockTestId: attempt.mockTestId ?? undefined },
      orderBy: { sortOrder: 'asc' },
      include: {
        question: {
          include: {
            options: { orderBy: { sortOrder: 'asc' } },
            subject: { select: { name: true } },
          },
        },
      },
    });

    const answerByQuestion = new Map(
      attempt.answers.map((a) => [a.questionId, a]),
    );

    const review = servedSet(mockQuestions, attempt.metadata).map((mq) => {
      const answer = answerByQuestion.get(mq.questionId);
      const correctKeys = mq.question.options
        .filter((o) => o.isCorrect)
        .map((o) => o.key);
      return {
        questionId: mq.question.id,
        stem: mq.question.stem,
        explanation: mq.question.explanation,
        ...provenanceOf(mq.question),
        type: mq.question.type,
        marks: mq.marks,
        options: mq.question.options.map((o) => ({
          id: o.id,
          key: o.key,
          text: o.text,
          sortOrder: o.sortOrder,
          isCorrect: o.isCorrect,
        })),
        selectedKeys: answer?.selectedKeys ?? [],
        correctKeys,
        ...correctAnswerOf(mq.question),
        isCorrect: answer?.isCorrect ?? null,
        marksAwarded: answer?.marksAwarded ?? 0,
        markedForReview: answer?.markedForReview ?? false,
      };
    });

    const metadata = (attempt.metadata ?? {}) as { timeTakenSec?: number };
    const standing = await this.standing(attempt);
    return {
      attempt: {
        id: attempt.id,
        mockTestId: attempt.mockTestId,
        quizId: attempt.mockTestId,
        status: attempt.status,
        startedAt: attempt.startedAt,
        submittedAt: attempt.submittedAt,
        durationSec: attempt.durationSec,
        score: attempt.score,
        maxScore: attempt.maxScore,
        correctCount: attempt.correctCount,
        wrongCount: attempt.wrongCount,
        skippedCount: attempt.skippedCount,
        accuracy: attempt.accuracy,
        timeTakenSec: metadata.timeTakenSec ?? null,
      },
      quiz: attempt.mockTest
        ? {
            id: attempt.mockTest.id,
            title: attempt.mockTest.title,
            description: attempt.mockTest.description,
            totalMarks: attempt.mockTest.totalMarks,
            durationSec: attempt.mockTest.durationSec,
          }
        : null,
      mockTest: attempt.mockTest,
      review,
      standing,
      subjects: subjectBreakdown(
        servedSet(mockQuestions, attempt.metadata).map((mq) => {
          const answer = answerByQuestion.get(mq.questionId);
          return {
            subjectId: mq.question.subjectId,
            subjectName: mq.question.subject?.name ?? null,
            selected: answer?.selectedKeys.length ?? 0,
            isCorrect: answer?.isCorrect ?? null,
            marksAwarded: answer?.marksAwarded ?? 0,
            marks: mq.marks,
          };
        }),
      ),
    };
  }

  /** Rank and percentile against each learner's best score on this paper. */
  private async standing(attempt: {
    userId: string;
    mockTestId: string | null;
    score: unknown;
  }) {
    if (attempt.score == null || !attempt.mockTestId) return null;
    const rows = await this.prisma.attempt.groupBy({
      by: ['userId'],
      where: {
        mockTestId: attempt.mockTestId,
        status: { in: [AttemptStatus.SUBMITTED, AttemptStatus.AUTO_SUBMITTED] },
        userId: { not: attempt.userId },
      },
      _max: { score: true },
    });
    const score = Number(attempt.score);
    return standingOf(score, [
      score,
      ...rows.map((r) => Number(r._max.score ?? 0)),
    ]);
  }

  private loadQuestionRows(mockTestId: string) {
    return this.prisma.mockTestQuestion.findMany({
      where: { mockTestId },
      orderBy: { sortOrder: 'asc' },
      include: {
        question: {
          include: {
            options: {
              select: {
                id: true,
                key: true,
                text: true,
                sortOrder: true,
              },
              orderBy: { sortOrder: 'asc' },
            },
          },
        },
      },
    });
  }
}
