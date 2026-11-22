import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.module';
import { studyDay } from '../progress/learner-tracking';
import { upsertDailyLog } from './study-log';

@Injectable()
export class StudyTimeService {
  constructor(private readonly prisma: PrismaService) {}

  /** Adds reading time to today's log. Never touches the streak. */
  async addSeconds(
    userId: string,
    input: { seconds: number; topicId?: string },
  ): Promise<{ activeSecondsToday: number }> {
    const at = new Date();
    let topicIds: string[] = [];
    if (input.topicId) {
      const topic = await this.prisma.topic.findUnique({
        where: { id: input.topicId },
        select: { id: true },
      });
      if (topic) topicIds = [topic.id];
    }
    await upsertDailyLog(this.prisma, {
      userId,
      at,
      activeSeconds: input.seconds,
      topicIds,
    });
    const log = await this.prisma.dailyStudyLog.findUnique({
      where: { userId_date: { userId, date: studyDay(at) } },
      select: { activeSeconds: true },
    });
    return { activeSecondsToday: log?.activeSeconds ?? 0 };
  }
}
