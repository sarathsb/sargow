import { Injectable } from '@nestjs/common';
import { AttemptStatus, AttemptType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import {
  BADGES,
  MASTERY_THRESHOLD,
  qualifiedBadges,
  type BadgeStats,
} from './badges';

const DONE = [AttemptStatus.SUBMITTED, AttemptStatus.AUTO_SUBMITTED];

@Injectable()
export class BadgesService {
  constructor(private readonly prisma: PrismaService) {}

  async stats(userId: string): Promise<BadgeStats> {
    const [quizzesDone, mocksDone, streak, xp, masteredTopics] =
      await Promise.all([
        this.prisma.attempt.count({
          where: {
            userId,
            status: { in: DONE },
            type: { in: [AttemptType.QUIZ, AttemptType.PRACTICE] },
          },
        }),
        this.prisma.attempt.count({
          where: { userId, status: { in: DONE }, type: AttemptType.MOCK_TEST },
        }),
        this.prisma.userStreak.findUnique({
          where: { userId },
          select: { longestStreak: true },
        }),
        this.prisma.userXp.findUnique({
          where: { userId },
          select: { level: true },
        }),
        this.prisma.userTopicProgress.count({
          where: { userId, masteryScore: { gte: MASTERY_THRESHOLD } },
        }),
      ]);
    return {
      quizzesDone,
      mocksDone,
      longestStreak: streak?.longestStreak ?? 0,
      level: xp?.level ?? 1,
      masteredTopics,
    };
  }

  /** Awards anything newly earned, then lists the whole catalogue with progress. */
  async list(userId: string) {
    const stats = await this.stats(userId);
    const existing = await this.prisma.userBadge.findMany({
      where: { userId },
      select: { code: true, earnedAt: true },
    });
    const have = new Set(existing.map((b) => b.code));
    const fresh = qualifiedBadges(stats).filter((c) => !have.has(c));
    if (fresh.length) {
      await this.prisma.userBadge.createMany({
        data: fresh.map((code) => ({ userId, code })),
        skipDuplicates: true,
      });
    }
    const earnedAt = new Map(existing.map((b) => [b.code, b.earnedAt]));
    const now = new Date();
    for (const code of fresh) earnedAt.set(code, now);

    return {
      earnedCount: earnedAt.size,
      newlyEarned: fresh,
      badges: BADGES.map((b) => ({
        code: b.code,
        title: b.title,
        description: b.description,
        target: b.target,
        current: Math.min(stats[b.stat], b.target),
        earnedAt: earnedAt.get(b.code) ?? null,
      })),
    };
  }
}
