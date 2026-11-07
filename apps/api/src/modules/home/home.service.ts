import { Injectable } from '@nestjs/common';
import { ContentStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { displayStreak } from '../progress/learner-tracking';
import { QuizzesService } from '../quizzes/quizzes.service';

@Injectable()
export class HomeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly quizzes: QuizzesService,
  ) {}

  async dashboard(userId: string) {
    const [user, preference, progressTopics, materials, mocks, blogs] =
      await Promise.all([
        this.prisma.user.findUnique({
          where: { id: userId },
          select: {
            id: true,
            displayName: true,
            locale: true,
            streak: true,
            xp: true,
            subscriptions: {
              where: { status: 'ACTIVE', endsAt: { gt: new Date() } },
              include: { plan: { select: { code: true, name: true } } },
              take: 1,
            },
          },
        }),
        this.prisma.userPreference.findUnique({ where: { userId } }),
        this.prisma.userTopicProgress.findMany({
          where: { userId },
          orderBy: { accuracy: 'asc' },
          take: 5,
          include: {
            topic: {
              select: {
                id: true,
                name: true,
                slug: true,
                subject: { select: { exam: { select: { slug: true } } } },
              },
            },
          },
        }),
        this.prisma.studyMaterial.findMany({
          where: { status: ContentStatus.PUBLISHED, deletedAt: null },
          orderBy: { publishedAt: 'desc' },
          take: 6,
          select: {
            id: true,
            title: true,
            materialType: true,
            isPremium: true,
            examId: true,
          },
        }),
        this.prisma.mockTest.findMany({
          where: { status: ContentStatus.PUBLISHED, deletedAt: null },
          orderBy: { createdAt: 'desc' },
          take: 4,
          select: {
            id: true,
            title: true,
            durationSec: true,
            totalMarks: true,
            isPremium: true,
            _count: { select: { questions: true } },
          },
        }),
        this.prisma.blog.findMany({
          where: { status: ContentStatus.PUBLISHED, deletedAt: null },
          orderBy: { publishedAt: 'desc' },
          take: 3,
          select: { id: true, slug: true, title: true, excerpt: true },
        }),
      ]);

    const preferredExamId = preference?.preferredExamIds?.[0];
    const dailyQuiz = await this.quizzes.getDaily(preferredExamId);

    const weakTopics = progressTopics
      .filter((p) => Number(p.accuracy ?? 100) < 70)
      .map((p) => ({
        topicId: p.topicId,
        name: p.topic.name,
        accuracy: Number(p.accuracy ?? 0),
        examSlug: p.topic.subject.exam.slug,
      }));

    return {
      learner: {
        id: user?.id,
        displayName: user?.displayName,
        locale: user?.locale,
        streak: displayStreak(user?.streak),
        xp: user?.xp?.totalXp ?? 0,
        level: user?.xp?.level ?? 1,
        plan: user?.subscriptions?.[0]?.plan ?? null,
      },
      preference: preference ?? {
        onboardingCompleted: false,
        dailyStudyTargetMin: 30,
        preferredExamIds: [],
      },
      dailyQuiz,
      weakTopics,
      recommendedMaterials: materials,
      recommendedMocks: mocks,
      blogs,
      dailyGoalMinutes: preference?.dailyStudyTargetMin ?? 30,
    };
  }
}
