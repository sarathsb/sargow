import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.module';
import { attemptSeconds, displayStreak, studyDay } from './learner-tracking';

/** Enough history to fill any month view. */
const CALENDAR_DAYS = 42;

@Injectable()
export class ProgressService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview(userId: string) {
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const since = studyDay(
      new Date(Date.now() - (CALENDAR_DAYS - 1) * 24 * 60 * 60 * 1000),
    );
    const [
      topicProgress,
      recentAttempts,
      streak,
      xp,
      totals,
      weekAttempts,
      studyLogs,
    ] = await Promise.all([
      this.prisma.userTopicProgress.findMany({
        where: { userId },
        include: {
          topic: {
            select: {
              id: true,
              slug: true,
              name: true,
              subject: {
                select: {
                  id: true,
                  slug: true,
                  name: true,
                  exam: { select: { slug: true } },
                },
              },
            },
          },
        },
        orderBy: { masteryScore: 'asc' },
        take: 20,
      }),
      this.prisma.attempt.findMany({
        where: { userId, status: { in: ['SUBMITTED', 'AUTO_SUBMITTED'] } },
        orderBy: { submittedAt: 'desc' },
        take: 10,
        select: {
          id: true,
          type: true,
          score: true,
          maxScore: true,
          accuracy: true,
          submittedAt: true,
          quizId: true,
          mockTestId: true,
        },
      }),
      this.prisma.userStreak.findUnique({ where: { userId } }),
      this.prisma.userXp.findUnique({ where: { userId } }),
      this.prisma.userTopicProgress.aggregate({
        where: { userId },
        _sum: { correctCount: true, questionsAttempted: true },
      }),
      this.prisma.attempt.findMany({
        where: {
          userId,
          status: { in: ['SUBMITTED', 'AUTO_SUBMITTED'] },
          submittedAt: { gte: weekAgo },
        },
        select: { startedAt: true, submittedAt: true, durationSec: true },
      }),
      this.prisma.dailyStudyLog.findMany({
        where: {
          userId,
          date: { gte: since },
          OR: [
            { activeSeconds: { gt: 0 } },
            { quizzesDone: { gt: 0 } },
            { tasksDone: { gt: 0 } },
          ],
        },
        orderBy: { date: 'asc' },
        select: { date: true },
      }),
    ]);

    const attempted = totals._sum.questionsAttempted ?? 0;
    const correct = totals._sum.correctCount ?? 0;
    const weeklySeconds = weekAttempts.reduce(
      (sum, attempt) => sum + attemptSeconds(attempt),
      0,
    );

    const weakTopics = topicProgress
      .filter((p) => Number(p.accuracy) < 60)
      .slice(0, 5);
    const strongTopics = [...topicProgress]
      .sort((a, b) => Number(b.accuracy) - Number(a.accuracy))
      .filter((p) => Number(p.accuracy) >= 75)
      .slice(0, 5);

    return {
      streak: streak
        ? { ...streak, currentStreak: displayStreak(streak) }
        : streak,
      xp,
      accuracy: attempted > 0 ? Math.round((correct / attempted) * 100) : null,
      weeklyMinutes: Math.round(weeklySeconds / 60),
      weakTopics,
      strongTopics,
      recentAttempts,
      topicProgress,
      /** IST calendar days with any study, as YYYY-MM-DD. */
      studyDays: studyLogs.map((log) => log.date.toISOString().slice(0, 10)),
    };
  }
}
