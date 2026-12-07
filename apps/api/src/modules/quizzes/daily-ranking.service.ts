import { Injectable, NotFoundException } from '@nestjs/common';
import { AttemptStatus, ContentStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { ADULT_AGE } from '../family/minor-rules';

const TOP = 50;

/** Who did best on one day's quiz. First attempt only; nicknames only. */
@Injectable()
export class DailyRankingService {
  constructor(private readonly prisma: PrismaService) {}

  async ranking(quizId: string, userId: string, district?: string) {
    const quiz = await this.prisma.quiz.findFirst({
      where: {
        id: quizId,
        isDaily: true,
        organizationId: null,
        status: ContentStatus.PUBLISHED,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!quiz) throw new NotFoundException('Quiz not found');
    const adultYear = new Date().getFullYear() - ADULT_AGE;
    const first = await this.prisma.attempt.findMany({
      where: {
        quizId,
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
          OR: [
            { parentalConsentAt: { not: null } },
            { preference: { is: { birthYear: { lte: adultYear } } } },
          ],
          ...(district ? { preference: { is: { district } } } : {}),
        },
      },
      distinct: ['userId'],
      orderBy: [{ userId: 'asc' }, { startedAt: 'asc' }],
      select: {
        userId: true,
        score: true,
        startedAt: true,
        submittedAt: true,
        user: {
          select: {
            preference: { select: { leaderboardNickname: true, avatar: true } },
          },
        },
      },
    });
    const rows = first
      .map((a) => ({
        ...a,
        timeTakenSec: a.submittedAt
          ? Math.round((a.submittedAt.getTime() - a.startedAt.getTime()) / 1000)
          : null,
      }))
      .sort(
        (a, b) =>
          Number(b.score) - Number(a.score) ||
          (a.timeTakenSec ?? Infinity) - (b.timeTakenSec ?? Infinity),
      )
      .map((a, i) => ({
        rank: i + 1,
        name: a.user.preference?.leaderboardNickname ?? 'Learner',
        avatar: a.user.preference?.avatar ?? null,
        score: Number(a.score),
        timeTakenSec: a.timeTakenSec,
        me: a.userId === userId,
      }));
    return {
      total: rows.length,
      top: rows.slice(0, TOP),
      mine: rows.find((r) => r.me) ?? null,
    };
  }
}
