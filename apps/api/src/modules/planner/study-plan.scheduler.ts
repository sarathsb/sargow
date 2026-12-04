import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PlannerItemStatus, StudyPlanStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { studyDay, studyDayBounds } from '../progress/learner-tracking';
import { StudyPlanService } from './study-plan.service';

const PAGE = 100;

/** Nightly: learners who missed planned work get their plan rebuilt from today. */
@Injectable()
export class StudyPlanScheduler {
  private readonly logger = new Logger(StudyPlanScheduler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly plans: StudyPlanService,
  ) {}

  @Cron('30 3 * * *', { timeZone: 'Asia/Kolkata' })
  async cronReplan() {
    if (process.env.DAILY_LOOP_CRON_ENABLED === 'false') return;
    await this.replanMissed();
  }

  async replanMissed(now: Date = new Date()) {
    const { start } = studyDayBounds(now);
    let after: string | undefined;
    let replanned = 0;
    let failed = 0;
    for (;;) {
      const page = await this.prisma.plannerItem.findMany({
        where: {
          planId: { not: null },
          status: PlannerItemStatus.PENDING,
          scheduledAt: { lt: start },
          plan: {
            status: StudyPlanStatus.ACTIVE,
            endsOn: { gte: studyDay(now) },
          },
          ...(after ? { userId: { gt: after } } : {}),
        },
        distinct: ['userId'],
        orderBy: { userId: 'asc' },
        take: PAGE,
        select: { userId: true },
      });
      if (page.length === 0) break;
      for (const { userId } of page) {
        try {
          await this.plans.replan(userId, now, true);
          replanned += 1;
        } catch (err) {
          failed += 1;
          this.logger.warn(`Re-plan failed for a learner: ${String(err)}`);
        }
      }
      after = page[page.length - 1].userId;
    }
    this.logger.log(
      `Study plan re-plan: ${replanned} rebuilt, ${failed} failed`,
    );
    return { replanned, failed };
  }
}
