import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ContentStatus, NotificationKind } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { NotificationsService } from '../notifications/notifications.service';
import { studyDay } from '../progress/learner-tracking';

const ENTITY = 'REVISION_DUE';

/** One evening nudge a day to learners with cards that have come back. */
@Injectable()
export class RevisionReminders {
  private readonly logger = new Logger(RevisionReminders.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  @Cron('0 18 * * *', { timeZone: 'Asia/Kolkata' })
  async cron() {
    if (process.env.DAILY_LOOP_CRON_ENABLED === 'false') return;
    await this.remind();
  }

  async remind(now: Date = new Date()) {
    const today = studyDay(now);
    const due = await this.prisma.revisionReview.groupBy({
      by: ['userId'],
      where: {
        dueOn: { lte: today },
        card: { status: ContentStatus.PUBLISHED },
      },
      _count: { _all: true },
    });
    let sent = 0;
    for (const row of due) {
      try {
        if (await this.send(row.userId, row._count._all, today)) sent++;
      } catch (err) {
        this.logger.warn(`Revision reminder failed: ${String(err)}`);
      }
    }
    return { sent };
  }

  /** Once per learner per day, even if two instances run. */
  private async send(userId: string, count: number, today: Date) {
    const key = `revision:${userId}:${today.toISOString().slice(0, 10)}`;
    const rows = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
      const existing = await tx.notification.findFirst({
        where: {
          userId,
          relatedEntityType: ENTITY,
          data: { path: ['reminderKey'], equals: key },
        },
        select: { id: true },
      });
      if (existing) return null;
      return this.notifications.createNotificationRows(tx, {
        userIds: [userId],
        kind: NotificationKind.GENERAL,
        title: { en: 'Time to revise', ml: 'റിവിഷൻ സമയം' },
        body: {
          en: `Cards waiting for you: ${count}`,
          ml: `ആവർത്തിക്കാനുള്ള കാർഡുകൾ: ${count}`,
        },
        relatedEntityType: ENTITY,
        data: { type: 'revision_due', route: '/revision', reminderKey: key },
      });
    });
    if (!rows) return false;
    await this.notifications.pushForRows(rows);
    return true;
  }
}
