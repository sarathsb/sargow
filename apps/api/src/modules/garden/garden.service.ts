import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.module';
import { plantFor, sortPlants } from './garden';

/** Memory Garden: one plant per practised topic. Doing any quiz on the topic waters it. */
@Injectable()
export class GardenService {
  constructor(private readonly prisma: PrismaService) {}

  async get(userId: string, now: Date = new Date()) {
    const rows = await this.prisma.userTopicProgress.findMany({
      where: {
        userId,
        questionsAttempted: { gt: 0 },
        lastPracticedAt: { not: null },
        topic: {
          deletedAt: null,
          status: 'PUBLISHED',
          subject: { deletedAt: null, exam: { deletedAt: null } },
        },
      },
      select: {
        topicId: true,
        masteryScore: true,
        lastPracticedAt: true,
        topic: {
          select: {
            name: true,
            subject: { select: { exam: { select: { slug: true } } } },
          },
        },
      },
      take: 200,
    });
    const plants = sortPlants(
      rows.map((r) => ({
        topicId: r.topicId,
        name: r.topic.name,
        examSlug: r.topic.subject.exam.slug,
        mastery: Math.round(Number(r.masteryScore)),
        lastPracticedAt: r.lastPracticedAt,
        ...plantFor(Number(r.masteryScore), r.lastPracticedAt as Date, now),
      })),
    );
    return {
      plants,
      needWater: plants.filter((p) => p.state !== 'HEALTHY').length,
    };
  }
}
