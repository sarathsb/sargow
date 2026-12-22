import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { recordMistakes, sameKeys } from './mistakes';
import { allowsInstantFeedback, mergeLocked } from './answer-check';
import { studyDay } from '../progress/learner-tracking';
import { awardXp } from '../progress/levels';
import { recordLeagueXp } from '../leagues/league-xp';
import { settleReferralFor } from '../referrals/referrals.service';
import { settleBattleForQuiz } from '../battles/battles.service';
import {
  AttemptStatus,
  AttemptType,
  ContentStatus,
  Prisma,
  ScheduledAssessmentStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { paginate } from '../../common/dto/pagination.dto';
import { EntitlementsService } from '../subscriptions/entitlements.service';
import { recordAttemptTracking } from '../progress/learner-tracking';
import { LeaderboardsService } from '../leaderboards/leaderboards.service';
import {
  attemptEndsAt,
  isAttemptExpired,
  isWithinSubmitGrace,
  scoreAttemptAnswers,
} from './scoring';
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
} from './served-questions';
import { createAttemptOnce } from './create-attempt-once';
import {
  MAX_OFFLINE_PACKS,
  OFFLINE_PACK_DAYS,
  offlineRefusal,
  offlineTiming,
} from './offline-pack';
import {
  checkTyped,
  correctAnswerOf,
  displayAnswer,
  typedAnswerOf,
  typedOf,
} from './typed-answers';

/** Scoring writes many rows; the 5 s default is too tight for long papers. */
const SUBMIT_TX = { maxWait: 5_000, timeout: 20_000 };
const OFFLINE_TX = { maxWait: 10_000, timeout: 10_000 };

@Injectable()
export class QuizzesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementsService,
    private readonly leaderboards: LeaderboardsService,
  ) {}

  async getDaily(examId?: string) {
    const today = indiaToday();
    const daily = await this.prisma.quiz.findFirst({
      where: {
        questions: hasServable,
        isDaily: true,
        dailyDate: today,
        status: ContentStatus.PUBLISHED,
        deletedAt: null,
        ...(examId ? { examId } : {}),
      },
      include: {
        _count: { select: { questions: true } },
        questions: askedQuery,
        exam: { select: { id: true, slug: true, name: true } },
      },
    });
    return daily && askedOnly(daily);
  }

  /** The newest current affairs quiz of the last 7 days. */
  async getCurrentAffairs(examId?: string) {
    const today = indiaToday();
    const quiz = await this.prisma.quiz.findFirst({
      where: {
        organizationId: null,
        quizType: 'CURRENT_AFFAIRS',
        dailyDate: {
          lte: today,
          gte: new Date(today.getTime() - 6 * 86_400_000),
        },
        questions: hasServable,
        status: ContentStatus.PUBLISHED,
        deletedAt: null,
        // A quiz without an exam is for everyone.
        ...(examId ? { OR: [{ examId }, { examId: null }] } : {}),
      },
      orderBy: { dailyDate: 'desc' },
      include: {
        _count: { select: { questions: true } },
        questions: askedQuery,
        exam: { select: { id: true, slug: true, name: true } },
      },
    });
    return quiz && askedOnly(quiz);
  }

  /** Platform quizzes only: institute quizzes are served through scheduled assessments. */
  async listPublished(filter: {
    examId?: string;
    subjectId?: string;
    topicId?: string;
    page?: number;
    limit?: number;
  }) {
    const { skip, take } = paginate(filter.page, filter.limit ?? 50);
    const quizzes = await this.prisma.quiz.findMany({
      where: {
        questions: hasServable,
        organizationId: null,
        // Past daily quizzes stay open for practice; today's and future ones are not listed here.
        OR: [
          { isDaily: false },
          { isDaily: true, dailyDate: { lt: indiaToday() } },
        ],
        // A current affairs quiz written ahead stays hidden until its date.
        // Battle quizzes belong to their two players and are never listed.
        NOT: [
          { quizType: 'CURRENT_AFFAIRS', dailyDate: { gt: indiaToday() } },
          { quizType: 'BATTLE' },
        ],
        status: ContentStatus.PUBLISHED,
        deletedAt: null,
        ...(filter.examId ? { examId: filter.examId } : {}),
        ...(filter.subjectId ? { subjectId: filter.subjectId } : {}),
        ...(filter.topicId ? { topicId: filter.topicId } : {}),
      },
      // id tiebreaker keeps pages stable when several quizzes share a publishedAt.
      orderBy: [{ sortOrder: 'asc' }, { publishedAt: 'desc' }, { id: 'asc' }],
      skip,
      take,
      select: {
        id: true,
        title: true,
        description: true,
        quizType: true,
        durationSec: true,
        totalMarks: true,
        isPremium: true,
        exam: { select: { id: true, slug: true, name: true } },
        _count: { select: { questions: true } },
        questions: askedQuery,
      },
    });
    return quizzes.map(askedOnly);
  }

  /**
   * Institute quizzes are shown only to learners they were set for; to everyone
   * else they look like a quiz that does not exist.
   */
  async getById(id: string, userId?: string) {
    const quiz = await this.findPublished(id);
    if (quiz && (await this.battleBlocked(quiz, userId))) return null;
    if (!quiz?.organizationId) return quiz;
    if (!userId) return null;
    const setForUser = await this.prisma.scheduledAssessment.findFirst({
      where: {
        quizId: id,
        organizationId: quiz.organizationId,
        deletedAt: null,
        status: { not: ScheduledAssessmentStatus.DRAFT },
        batch: {
          enrollments: { some: { status: 'ACTIVE', student: { userId } } },
        },
      },
      select: { id: true },
    });
    return setForUser ? quiz : null;
  }

  /** A battle quiz is only for its two players; to anyone else it does not exist. */
  private async battleBlocked(
    quiz: { id: string; quizType: string },
    userId?: string,
  ) {
    if (quiz.quizType !== 'BATTLE') return false;
    if (!userId) return true;
    const mine = await this.prisma.battle.findFirst({
      where: {
        quizId: quiz.id,
        OR: [{ challengerId: userId }, { opponentId: userId }],
      },
      select: { id: true },
    });
    return !mine;
  }

  private async findPublished(id: string) {
    const quiz = await this.prisma.quiz.findFirst({
      where: { id, deletedAt: null, status: ContentStatus.PUBLISHED },
      include: {
        _count: { select: { questions: true } },
        questions: askedQuery,
        exam: { select: { id: true, slug: true, name: true } },
      },
    });
    return quiz && askedOnly(quiz);
  }

  async start(userId: string, quizId: string) {
    const quiz = await this.findPublished(quizId);
    if (!quiz || (await this.battleBlocked(quiz, userId)))
      throw new NotFoundException('Quiz not found');
    if (quiz.organizationId) return this.resumeExam(userId, quizId);
    if (quiz.isPremium) {
      const premium = await this.entitlements.hasPremiumAccess(userId);
      if (!premium) {
        throw new ForbiddenException('Premium subscription required');
      }
    }

    const rows = await this.loadQuestionRows(quizId);

    const existing = await this.prisma.attempt.findFirst({
      where: {
        userId,
        quizId,
        status: AttemptStatus.IN_PROGRESS,
        scheduledAssessmentId: null,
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
          isCorrect: true,
        },
      });
      return {
        attempt: existing,
        questions: toPlayable(servedSet(rows, existing.metadata)),
        instantFeedback: allowsInstantFeedback(quiz, existing),
        savedAnswers: await this.withVerdicts(quizId, saved),
        resumed: true,
        endsAt: attemptEndsAt(existing.startedAt, existing.durationSec),
        serverNow: new Date().toISOString(),
      };
    }

    assertAttemptWindow(quiz);

    if (quiz.maxAttempts != null && quiz.maxAttempts > 0) {
      const completed = await this.prisma.attempt.count({
        where: {
          userId,
          quizId,
          scheduledAssessmentId: null,
          status: {
            in: [AttemptStatus.SUBMITTED, AttemptStatus.AUTO_SUBMITTED],
          },
        },
      });
      if (completed >= quiz.maxAttempts) {
        throw new ForbiddenException('Attempt limit reached');
      }
    }

    if (quiz.isDaily) {
      const dayStart = new Date();
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(dayStart);
      dayEnd.setDate(dayEnd.getDate() + 1);
      const todayDone = await this.prisma.attempt.count({
        where: {
          userId,
          quizId,
          status: {
            in: [AttemptStatus.SUBMITTED, AttemptStatus.AUTO_SUBMITTED],
          },
          submittedAt: { gte: dayStart, lt: dayEnd },
        },
      });
      if (todayDone >= 1) {
        throw new ForbiddenException('Daily quiz already completed today');
      }
    }

    const served = servableRows(rows);

    const { attempt, created } = await createAttemptOnce(
      this.prisma,
      `attempt:${userId}:${quizId}`,
      {
        userId,
        quizId,
        status: AttemptStatus.IN_PROGRESS,
        scheduledAssessmentId: null,
      },
      {
        userId,
        quizId,
        type: AttemptType.QUIZ,
        status: AttemptStatus.IN_PROGRESS,
        maxScore: maxScoreFor(rows, served, quiz.totalMarks),
        metadata: { questionIds: served.map((q) => q.questionId) },
        durationSec: quiz.durationSec ?? undefined,
      },
    );

    return {
      attempt,
      questions: toPlayable(servedSet(rows, attempt.metadata)),
      instantFeedback: allowsInstantFeedback(quiz, attempt),
      savedAnswers: [],
      // False when a parallel start created it a moment earlier.
      resumed: !created,
      endsAt: attemptEndsAt(attempt.startedAt, attempt.durationSec),
      serverNow: new Date().toISOString(),
    };
  }

  /**
   * An institute paper starts only on the organisation's exam route, which
   * checks the batch, the window and the attempt limit. Here the learner can
   * just carry on with the attempt that route opened.
   */
  private async resumeExam(userId: string, quizId: string) {
    const attempt = await this.prisma.attempt.findFirst({
      where: {
        userId,
        quizId,
        status: AttemptStatus.IN_PROGRESS,
        scheduledAssessmentId: { not: null },
      },
      include: { scheduledAssessment: { select: { endsAt: true } } },
      orderBy: { startedAt: 'desc' },
    });
    if (!attempt?.scheduledAssessment) {
      throw new NotFoundException('Quiz not found');
    }
    const windowEnd = attempt.scheduledAssessment.endsAt;
    if (
      Date.now() >= windowEnd.getTime() ||
      isAttemptExpired(attempt.startedAt, attempt.durationSec)
    ) {
      return this.submitAttempt(userId, attempt.id, [], { forceAuto: true });
    }

    const ownEnd = attemptEndsAt(attempt.startedAt, attempt.durationSec);
    const endsAt =
      ownEnd && new Date(ownEnd).getTime() < windowEnd.getTime()
        ? ownEnd
        : windowEnd.toISOString();
    const saved = await this.prisma.attemptAnswer.findMany({
      where: { attemptId: attempt.id },
      select: { questionId: true, selectedKeys: true, markedForReview: true },
    });
    return {
      attempt,
      questions: toPlayable(
        servedSet(await this.loadQuestionRows(quizId), attempt.metadata),
      ),
      instantFeedback: false,
      savedAnswers: saved,
      resumed: true,
      endsAt,
      serverNow: new Date().toISOString(),
    };
  }

  async saveProgress(
    userId: string,
    quizId: string,
    attemptId: string,
    answers: SubmitAnswer[],
  ) {
    const attempt = await this.prisma.attempt.findFirst({
      where: {
        id: attemptId,
        userId,
        quizId,
        status: AttemptStatus.IN_PROGRESS,
      },
      include: { scheduledAssessment: { select: { endsAt: true } } },
    });
    if (!attempt) throw new NotFoundException('Active attempt not found');
    if (
      isAttemptExpired(attempt.startedAt, attempt.durationSec) ||
      (attempt.scheduledAssessment &&
        Date.now() >= attempt.scheduledAssessment.endsAt.getTime())
    ) {
      throw new ConflictException('Attempt expired; submit instead');
    }

    const questionIds = new Set(
      servedSet(
        await this.prisma.quizQuestion.findMany({
          where: { quizId },
          select: { questionId: true },
        }),
        attempt.metadata,
      ).map((q) => q.questionId),
    );

    await this.prisma.$transaction(async (tx) => {
      const locked = new Set(
        (
          await tx.attemptAnswer.findMany({
            where: { attemptId, isCorrect: { not: null } },
            select: { questionId: true },
          })
        ).map((a) => a.questionId),
      );
      for (const a of answers) {
        if (!questionIds.has(a.questionId)) continue;
        if (locked.has(a.questionId)) {
          await tx.attemptAnswer.updateMany({
            where: { attemptId, questionId: a.questionId },
            data: { markedForReview: Boolean(a.markedForReview) },
          });
          continue;
        }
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

  /** Checks one answer and locks it. The first check wins. */
  async checkAnswer(
    userId: string,
    quizId: string,
    attemptId: string,
    questionId: string,
    selectedKeys: string[],
  ) {
    const attempt = await this.prisma.attempt.findFirst({
      where: {
        id: attemptId,
        userId,
        quizId,
        status: AttemptStatus.IN_PROGRESS,
      },
      include: { quiz: { select: { organizationId: true } } },
    });
    if (!attempt?.quiz) {
      throw new NotFoundException('Active attempt not found');
    }
    if (!allowsInstantFeedback(attempt.quiz, attempt)) {
      throw new ForbiddenException('Answers are shown after you submit');
    }
    if (isAttemptExpired(attempt.startedAt, attempt.durationSec)) {
      throw new ConflictException('Attempt expired; submit instead');
    }
    const link = await this.prisma.quizQuestion.findFirst({
      where: { quizId, questionId },
      select: {
        question: {
          select: {
            type: true,
            answerSpec: true,
            explanation: true,
            options: { select: { key: true, isCorrect: true } },
          },
        },
      },
    });
    // A question left out of this attempt must not give up its key.
    if (!link || !servedSet([{ questionId }], attempt.metadata).length) {
      throw new NotFoundException('Question not in this quiz');
    }

    const typed = typedOf(link.question);
    let keys: string[];
    let correctKeys: string[];
    let isCorrect: boolean;
    let correctAnswer: string | undefined;
    if (typed) {
      const text = typedAnswerOf(selectedKeys);
      if (!text) throw new BadRequestException('Type an answer first');
      keys = [text];
      correctKeys = [];
      isCorrect = typed.spec != null && checkTyped(typed.spec, text);
      correctAnswer = typed.spec ? displayAnswer(typed.spec) : undefined;
    } else {
      keys = [...new Set(selectedKeys)];
      const options = link.question.options;
      if (!keys.length || keys.some((k) => !options.some((o) => o.key === k))) {
        throw new BadRequestException('Choose from the listed options');
      }
      correctKeys = options.filter((o) => o.isCorrect).map((o) => o.key);
      isCorrect = sameKeys(keys, correctKeys);
    }

    // Atomic lock: only a row that is not yet checked can be written.
    await this.prisma.attemptAnswer.createMany({
      data: [{ attemptId, questionId, selectedKeys: keys }],
      skipDuplicates: true,
    });
    await this.prisma.attemptAnswer.updateMany({
      where: { attemptId, questionId, isCorrect: null },
      data: {
        selectedKeys: keys,
        isCorrect,
        answeredAt: new Date(),
      },
    });
    const row = await this.prisma.attemptAnswer.findUnique({
      where: { attemptId_questionId: { attemptId, questionId } },
    });
    return {
      questionId,
      correct: row?.isCorrect === true,
      selectedKeys: row?.selectedKeys ?? keys,
      correctKeys,
      ...(correctAnswer !== undefined ? { correctAnswer } : {}),
      explanation: link.question.explanation,
    };
  }

  /** Adds the verdict to checked answers; unchecked ones never get a key. */
  private async withVerdicts(
    quizId: string,
    saved: Array<{
      questionId: string;
      selectedKeys: string[];
      markedForReview: boolean;
      isCorrect?: boolean | null;
    }>,
  ) {
    const lockedIds = saved
      .filter((s) => s.isCorrect != null)
      .map((s) => s.questionId);
    const links = lockedIds.length
      ? await this.prisma.quizQuestion.findMany({
          where: { quizId, questionId: { in: lockedIds } },
          select: {
            questionId: true,
            question: {
              select: {
                type: true,
                answerSpec: true,
                explanation: true,
                options: { select: { key: true, isCorrect: true } },
              },
            },
          },
        })
      : [];
    const byId = new Map(links.map((l) => [l.questionId, l.question]));
    return saved.map(({ isCorrect, ...answer }) => {
      const question = byId.get(answer.questionId);
      if (isCorrect == null || !question) return answer;
      return {
        ...answer,
        correct: isCorrect,
        correctKeys: question.options
          .filter((o) => o.isCorrect)
          .map((o) => o.key),
        ...correctAnswerOf(question),
        explanation: question.explanation,
      };
    });
  }

  /** Backward-compatible submit by quizId (uses active attempt). */
  async submit(
    userId: string,
    quizId: string,
    answers: SubmitAnswer[],
    opts?: { forceAuto?: boolean; attemptId?: string },
  ) {
    if (opts?.attemptId) {
      return this.submitAttempt(userId, opts.attemptId, answers, {
        forceAuto: opts.forceAuto,
        expectedQuizId: quizId,
      });
    }
    const inProgress = await this.prisma.attempt.findFirst({
      where: {
        userId,
        quizId,
        status: AttemptStatus.IN_PROGRESS,
        scheduledAssessmentId: null,
      },
    });
    if (!inProgress) {
      const latest = await this.prisma.attempt.findFirst({
        where: {
          userId,
          quizId,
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
      expectedQuizId: quizId,
    });
  }

  async submitAttempt(
    userId: string,
    attemptId: string,
    answers: SubmitAnswer[],
    opts?: {
      forceAuto?: boolean;
      expectedQuizId?: string;
      /** Offline play: when it was finished and how long it took. */
      finishedAt?: Date;
      timeTakenSec?: number;
    },
  ) {
    const attempt = await this.prisma.attempt.findFirst({
      where: { id: attemptId, userId },
      include: { scheduledAssessment: { select: { endsAt: true } } },
    });
    if (!attempt) throw new NotFoundException('Attempt not found');
    if (
      opts?.expectedQuizId &&
      attempt.quizId &&
      attempt.quizId !== opts.expectedQuizId
    ) {
      throw new ForbiddenException('Attempt does not belong to this quiz');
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
    if (!attempt.quizId) {
      throw new BadRequestException('Attempt is not a quiz attempt');
    }

    const quizId = attempt.quizId;
    const expired = isAttemptExpired(attempt.startedAt, attempt.durationSec);
    const assessmentClosed =
      attempt.scheduledAssessment &&
      Date.now() >= attempt.scheduledAssessment.endsAt.getTime();
    const status =
      expired || assessmentClosed || opts?.forceAuto
        ? AttemptStatus.AUTO_SUBMITTED
        : AttemptStatus.SUBMITTED;

    // Merge saved progress when client sends empty/partial after crash/expiry.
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
    // On expiry, prefer saved answers over late client payload.
    // Institute and scheduled papers keep the hard deadline.
    const onTime =
      !expired ||
      (!attempt.scheduledAssessmentId &&
        isWithinSubmitGrace(attempt.startedAt, attempt.durationSec));
    if (onTime && !assessmentClosed) {
      for (const a of answers) answerMap.set(a.questionId, a);
    } else if (!assessmentClosed && answers.length && !saved.length) {
      // No saved progress — accept last payload once for auto-submit fairness.
      for (const a of answers) answerMap.set(a.questionId, a);
    }

    const finalAnswers = mergeLocked([...answerMap.values()], saved);
    const finalMap = new Map(finalAnswers.map((a) => [a.questionId, a]));

    const quiz = await this.prisma.quiz.findUnique({ where: { id: quizId } });
    const quizQuestions = servedSet(
      await this.prisma.quizQuestion.findMany({
        where: { quizId },
        include: { question: { include: { options: true } } },
        orderBy: { sortOrder: 'asc' },
      }),
      attempt.metadata,
    );

    const scored = scoreAttemptAnswers({
      negativeMark: quiz?.negativeMark,
      answers: quizQuestions.map((qq) => {
        const submitted = finalMap.get(qq.questionId);
        return {
          questionId: qq.questionId,
          selectedKeys: submitted?.selectedKeys ?? [],
          markedForReview: submitted?.markedForReview,
          marks: qq.marks,
          correctKeys: qq.question.options
            .filter((o) => o.isCorrect)
            .map((o) => o.key),
          validOptionKeys: qq.question.options.map((o) => o.key),
          typed: typedOf(qq.question),
        };
      }),
    });

    const submittedAt = opts?.finishedAt ?? new Date();
    const timeTakenSec =
      opts?.timeTakenSec ??
      Math.max(
        0,
        Math.floor(
          (submittedAt.getTime() - attempt.startedAt.getTime()) / 1000,
        ),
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
            negativeMark: Number(quiz?.negativeMark ?? 0),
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

      // Institute and scheduled papers keep their keys to themselves.
      if (!attempt.scheduledAssessmentId && !quiz?.organizationId) {
        await recordMistakes(
          tx,
          userId,
          scored.rows
            .filter((r) => r.selectedKeys.length > 0 && r.isCorrect === false)
            .map((r) => r.questionId),
          studyDay(submittedAt),
        );
      }

      // Award XP for completed attempts. A battle pays XP once, when both
      // players have finished (battles.service), so it cannot be farmed.
      const xpGain = Math.max(1, Math.round(Number(scored.score)));
      if (quiz?.quizType !== 'BATTLE') await awardXp(tx, userId, xpGain);

      const topicByQuestion = new Map(
        quizQuestions.map((q) => [q.questionId, q.question.topicId]),
      );
      await recordAttemptTracking(tx, {
        userId,
        submittedAt,
        timeTakenSec,
        scheduledAssessmentId: attempt.scheduledAssessmentId ?? undefined,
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

    if (quiz?.quizType === 'BATTLE') {
      void settleBattleForQuiz(this.prisma, quizId).catch(() => undefined);
    } else {
      void this.leaderboards
        .recomputeForUser(userId, quiz?.examId ?? null)
        .catch(() => undefined);
      void recordLeagueXp(
        this.prisma,
        userId,
        Math.max(1, Math.round(Number(scored.score))),
      ).catch(() => undefined);
      void settleReferralFor(this.prisma, userId).catch(() => undefined);
    }

    return this.buildResultPayload(attempt.id);
  }

  /**
   * Questions to answer offline (no key). Stored as a pack so the answers can
   * come back once and be scored against exactly these questions.
   */
  async offlinePack(userId: string, quizId: string) {
    const quiz = await this.findPublished(quizId);
    if (!quiz) throw new NotFoundException('Quiz not found');
    if (quiz.quizType === 'BATTLE')
      throw new ForbiddenException('Battles cannot be downloaded');
    const refusal = offlineRefusal(quiz);
    if (refusal) throw new ForbiddenException(refusal);
    if (quiz.isPremium) {
      const premium = await this.entitlements.hasPremiumAccess(userId);
      if (!premium) {
        throw new ForbiddenException('Premium subscription required');
      }
    }
    await this.assertAttemptsLeft(userId, quizId, quiz.maxAttempts);

    const rows = await this.loadQuestionRows(quizId);
    const served = servableRows(rows);
    const now = new Date();
    const pack = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`offline-packs:${userId}`}))`;
      await tx.offlinePack.deleteMany({
        where: { userId, attemptId: null, expiresAt: { lte: now } },
      });
      const live = await tx.offlinePack.count({
        where: { userId, attemptId: null },
      });
      if (live >= MAX_OFFLINE_PACKS) {
        throw new ConflictException(
          `You can keep ${MAX_OFFLINE_PACKS} quizzes offline. Play or remove one first.`,
        );
      }
      return tx.offlinePack.create({
        data: {
          userId,
          quizId,
          questionIds: served.map((q) => q.questionId),
          expiresAt: new Date(now.getTime() + OFFLINE_PACK_DAYS * 86_400_000),
        },
      });
    });
    return {
      packId: pack.id,
      expiresAt: pack.expiresAt.toISOString(),
      quiz: {
        id: quiz.id,
        title: quiz.title,
        description: quiz.description,
        durationSec: quiz.durationSec,
        totalMarks: maxScoreFor(rows, served, quiz.totalMarks),
        negativeMark: quiz.negativeMark,
        isPremium: quiz.isPremium,
        examId: quiz.examId,
        topicId: quiz.topicId,
        questionCount: served.length,
      },
      questions: toPlayable(served),
    };
  }

  /**
   * Scores answers played offline. Safe to retry: the first call makes the
   * attempt and later calls return its result.
   */
  async submitOffline(
    userId: string,
    packId: string,
    dto: {
      answers: SubmitAnswer[];
      startedAt?: string;
      finishedAt?: string;
      timeTakenSec?: number;
    },
  ) {
    const pack = await this.prisma.offlinePack.findFirst({
      where: { id: packId, userId },
    });
    if (!pack) throw new NotFoundException('Offline quiz not found');
    const now = new Date();
    const timing = offlineTiming(pack.createdAt, now, dto);

    let attemptId = pack.attemptId;
    if (!attemptId) {
      if (pack.expiresAt <= now) {
        throw new GoneException(
          'This offline quiz has expired. Download it again.',
        );
      }
      const quiz = await this.prisma.quiz.findFirst({
        where: {
          id: pack.quizId,
          deletedAt: null,
          status: ContentStatus.PUBLISHED,
        },
      });
      if (!quiz) throw new NotFoundException('Quiz not found');
      if (quiz.isPremium) {
        const premium = await this.entitlements.hasPremiumAccess(userId);
        if (!premium) {
          throw new ForbiddenException('Premium subscription required');
        }
      }
      await this.assertAttemptsLeft(userId, quiz.id, quiz.maxAttempts);
      const rows = await this.loadQuestionRows(quiz.id);
      const metadata = {
        questionIds: pack.questionIds,
        offline: true,
        offlinePackId: pack.id,
      };
      const served = servedSet(rows, metadata);
      attemptId = await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`offline:${pack.id}`}))`;
        const fresh = await tx.offlinePack.findUnique({
          where: { id: pack.id },
          select: { attemptId: true },
        });
        if (fresh?.attemptId) return fresh.attemptId;
        const attempt = await tx.attempt.create({
          data: {
            userId,
            quizId: quiz.id,
            type: AttemptType.QUIZ,
            status: AttemptStatus.IN_PROGRESS,
            startedAt: timing.startedAt,
            maxScore: maxScoreFor(rows, served, quiz.totalMarks),
            metadata,
          },
        });
        await tx.offlinePack.update({
          where: { id: pack.id },
          data: { attemptId: attempt.id },
        });
        return attempt.id;
      }, OFFLINE_TX);
    }
    return this.submitAttempt(userId, attemptId, dto.answers, {
      expectedQuizId: pack.quizId,
      finishedAt: timing.finishedAt,
      timeTakenSec: timing.timeTakenSec,
    });
  }

  private async assertAttemptsLeft(
    userId: string,
    quizId: string,
    maxAttempts: number | null,
  ) {
    if (maxAttempts == null || maxAttempts <= 0) return;
    const completed = await this.prisma.attempt.count({
      where: {
        userId,
        quizId,
        scheduledAssessmentId: null,
        status: { in: [AttemptStatus.SUBMITTED, AttemptStatus.AUTO_SUBMITTED] },
      },
    });
    if (completed >= maxAttempts) {
      throw new ForbiddenException('Attempt limit reached');
    }
  }

  async getAttemptReview(userId: string, quizId: string, attemptId: string) {
    const attempt = await this.prisma.attempt.findFirst({
      where: {
        id: attemptId,
        userId,
        quizId,
        status: {
          in: [AttemptStatus.SUBMITTED, AttemptStatus.AUTO_SUBMITTED],
        },
      },
    });
    if (!attempt) {
      throw new NotFoundException('Submitted attempt not found');
    }
    return this.buildResultPayload(attempt.id);
  }

  private async buildResultPayload(attemptId: string) {
    const attempt = await this.prisma.attempt.findUniqueOrThrow({
      where: { id: attemptId },
      include: {
        answers: true,
        quiz: {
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

    const quizQuestions = await this.prisma.quizQuestion.findMany({
      where: { quizId: attempt.quizId ?? undefined },
      orderBy: { sortOrder: 'asc' },
      include: {
        question: {
          include: {
            options: { orderBy: { sortOrder: 'asc' } },
          },
        },
      },
    });

    const answerByQuestion = new Map(
      attempt.answers.map((a) => [a.questionId, a]),
    );

    const review = servedSet(quizQuestions, attempt.metadata).map((qq) => {
      const answer = answerByQuestion.get(qq.questionId);
      const correctKeys = qq.question.options
        .filter((o) => o.isCorrect)
        .map((o) => o.key);
      return {
        questionId: qq.question.id,
        stem: qq.question.stem,
        explanation: qq.question.explanation,
        ...provenanceOf(qq.question),
        type: qq.question.type,
        marks: qq.marks,
        options: qq.question.options.map((o) => ({
          id: o.id,
          key: o.key,
          text: o.text,
          sortOrder: o.sortOrder,
          isCorrect: o.isCorrect,
        })),
        selectedKeys: answer?.selectedKeys ?? [],
        correctKeys,
        ...correctAnswerOf(qq.question),
        isCorrect: answer?.isCorrect ?? null,
        marksAwarded: answer?.marksAwarded ?? 0,
        markedForReview: answer?.markedForReview ?? false,
      };
    });

    const metadata = (attempt.metadata ?? {}) as { timeTakenSec?: number };
    return {
      attempt: {
        id: attempt.id,
        quizId: attempt.quizId,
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
      quiz: attempt.quiz,
      review,
    };
  }

  private loadQuestionRows(quizId: string) {
    return this.prisma.quizQuestion.findMany({
      where: { quizId },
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

/** Today's date in India as a UTC-midnight Date, matching a @db.Date column. */
export function indiaToday(now = new Date()): Date {
  const day = new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
  return new Date(day + 'T00:00:00.000Z');
}
