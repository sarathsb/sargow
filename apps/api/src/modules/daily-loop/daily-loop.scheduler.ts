import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import {
  AttemptStatus,
  FamilyLinkStatus,
  NotificationKind,
  PlannerItemStatus,
  SubmissionStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import {
  type NotificationRows,
  NotificationsService,
} from '../notifications/notifications.service';
import { lastStudyDays, studyDay } from '../progress/learner-tracking';
import { type ChildDay, type ParentCard, buildParentCard } from './parent-card';
import { isQuietHour } from './quiet-hours';
import { istDay } from './today-tasks';
import { TodayService } from './today.service';

const PAGE = 200;
const DAY_MS = 86_400_000;
const CARD_ENTITY = 'ParentCard';

@Injectable()
export class DailyLoopScheduler {
  private readonly logger = new Logger(DailyLoopScheduler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly today: TodayService,
  ) {}

  @Cron('0 21 * * *', { timeZone: 'Asia/Kolkata' })
  async cronParentCards() {
    if (process.env.DAILY_LOOP_CRON_ENABLED === 'false') return;
    await this.sendParentCards();
  }

  @Cron('10 0 * * *', { timeZone: 'Asia/Kolkata' })
  async cronCloseDay() {
    if (process.env.DAILY_LOOP_CRON_ENABLED === 'false') return;
    await this.closeYesterday();
  }

  /** One push per parent with the day of each ACTIVE-linked child; safe to re-run. */
  async sendParentCards(now: Date = new Date()) {
    if (isQuietHour(now)) {
      this.logger.log('Parent cards skipped: quiet hours');
      return { processed: 0, sent: 0 };
    }
    let processed = 0;
    let sent = 0;
    let after: string | undefined;
    for (;;) {
      const page = await this.prisma.familyLink.findMany({
        where: {
          status: FamilyLinkStatus.ACTIVE,
          ...(after ? { parentUserId: { gt: after } } : {}),
        },
        distinct: ['parentUserId'],
        orderBy: { parentUserId: 'asc' },
        take: PAGE,
        select: { parentUserId: true },
      });
      if (page.length === 0) break;
      const parentIds = page.map((p) => p.parentUserId);
      sent += await this.cardsForParents(parentIds, now);
      processed += parentIds.length;
      after = parentIds[parentIds.length - 1];
      if (page.length < PAGE) break;
    }
    this.logger.log(`Parent cards processed=${processed} sent=${sent}`);
    return { processed, sent };
  }

  private async cardsForParents(parentIds: string[], now: Date) {
    const links = await this.prisma.familyLink.findMany({
      where: {
        status: FamilyLinkStatus.ACTIVE,
        parentUserId: { in: parentIds },
      },
      select: {
        parentUserId: true,
        studentUserId: true,
        studentUser: { select: { displayName: true } },
      },
    });
    const childIds = [...new Set(links.map((l) => l.studentUserId))];
    const weekStart = lastStudyDays(7, now)[0];
    const { date, day } = istDay(now);
    const logs = await this.prisma.dailyStudyLog.findMany({
      where: { userId: { in: childIds }, date: { gte: weekStart, lte: day } },
    });
    const prefs = await this.prisma.userPreference.findMany({
      where: { userId: { in: parentIds } },
      select: { userId: true, preferMalayalam: true },
    });
    const malayalam = new Set(
      prefs.filter((p) => p.preferMalayalam).map((p) => p.userId),
    );

    // Computed fresh: the stored tasksDue is only a copy from the child's last Today load.
    const due = new Map<string, number>();
    for (const id of childIds) {
      due.set(id, await this.today.dueCountFor(id, now));
    }

    const childDay = (id: string, name: string): ChildDay | null => {
      const mine = logs.filter((l) => l.userId === id);
      const row = mine.find((l) => l.date.getTime() === day.getTime());
      const recentlyActive = mine.some(
        (l) =>
          l.activeSeconds > 0 ||
          l.quizzesDone > 0 ||
          l.questionsAnswered > 0 ||
          l.tasksDone > 0,
      );
      const tasksDue = due.get(id) ?? 0;
      if (tasksDue === 0 && !recentlyActive) return null;
      return {
        name,
        activeMinutes: Math.floor((row?.activeSeconds ?? 0) / 60),
        tasksDone: row?.tasksDone ?? 0,
        tasksDue,
      };
    };

    let sent = 0;
    for (const parentId of parentIds) {
      const children = links
        .filter((l) => l.parentUserId === parentId)
        .map((l) => childDay(l.studentUserId, l.studentUser?.displayName ?? ''))
        .filter((c): c is ChildDay => c !== null);
      if (children.length === 0) continue;
      const card = buildParentCard(
        children,
        malayalam.has(parentId) ? 'ml' : 'en',
      );
      const rows = await this.recordCard(parentId, date, card);
      if (!rows) continue;
      sent += 1;
      try {
        await this.notifications.pushForRows(rows);
      } catch (err) {
        this.logger.warn(
          `Parent card push failed for ${parentId}: ${(err as Error).message}`,
        );
      }
    }
    return sent;
  }

  /**
   * In-app row, written at most once per parent per IST day (advisory lock plus
   * the cardKey check); null when the card already went out.
   */
  private async recordCard(
    parentId: string,
    date: string,
    card: ParentCard,
  ): Promise<NotificationRows | null> {
    const cardKey = `card:${parentId}:${date}`;
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${cardKey}))`;
      const existing = await tx.notification.findMany({
        where: {
          userId: parentId,
          relatedEntityType: CARD_ENTITY,
          data: { path: ['cardKey'], equals: cardKey },
        },
        select: { id: true },
        take: 1,
      });
      if (existing.length) return null;
      return this.notifications.createNotificationRows(tx, {
        userIds: [parentId],
        kind: NotificationKind.GENERAL,
        title: card.title,
        body: card.body,
        relatedEntityType: CARD_ENTITY,
        relatedEntityId: parentId,
        data: { type: 'parent_card', route: card.route, cardKey },
      });
    });
  }

  /** Finalises yesterday's logs: fresh tasksDue/tasksDone, then closedAt. Nothing else is touched. */
  async closeYesterday(now: Date = new Date()) {
    const yesterday = new Date(studyDay(now).getTime() - DAY_MS);
    const { date, start, end } = istDay(
      new Date(yesterday.getTime() + 12 * 3_600_000),
    );
    const at = new Date(start.getTime() + 12 * 3_600_000);
    let processed = 0;
    let after: string | undefined;
    for (;;) {
      const rows = await this.prisma.dailyStudyLog.findMany({
        where: {
          date: yesterday,
          closedAt: null,
          ...(after ? { id: { gt: after } } : {}),
        },
        orderBy: { id: 'asc' },
        take: PAGE,
        select: { id: true, userId: true },
      });
      if (rows.length === 0) break;
      const done = await this.tasksDoneBetween(
        rows.map((r) => r.userId),
        start,
        end,
      );
      for (const row of rows) {
        const tasksDue = await this.today.dueCountFor(row.userId, at);
        await this.prisma.dailyStudyLog.update({
          where: { id: row.id },
          data: {
            tasksDue,
            tasksDone: done.get(row.userId) ?? 0,
            closedAt: now,
          },
        });
        processed += 1;
      }
      after = rows[rows.length - 1].id;
      if (rows.length < PAGE) break;
    }
    this.logger.log(`Closed ${processed} study logs for ${date}`);
    return { processed };
  }

  /** Centre tests (one per assessment), submitted homework and done planner items of the window. */
  private async tasksDoneBetween(userIds: string[], start: Date, end: Date) {
    const [attempts, submissions, planner] = await Promise.all([
      this.prisma.attempt.findMany({
        where: {
          userId: { in: userIds },
          scheduledAssessmentId: { not: null },
          status: {
            in: [AttemptStatus.SUBMITTED, AttemptStatus.AUTO_SUBMITTED],
          },
          submittedAt: { gte: start, lt: end },
        },
        select: { userId: true, scheduledAssessmentId: true },
      }),
      this.prisma.assignmentSubmission.findMany({
        where: {
          studentProfile: { userId: { in: userIds } },
          status: { not: SubmissionStatus.NOT_STARTED },
          submittedAt: { gte: start, lt: end },
        },
        select: {
          assignmentId: true,
          studentProfile: { select: { userId: true } },
        },
      }),
      this.prisma.plannerItem.findMany({
        where: {
          userId: { in: userIds },
          status: PlannerItemStatus.DONE,
          scheduledAt: { gte: start, lt: end },
        },
        select: { userId: true },
      }),
    ]);
    const seen = new Set<string>();
    const counts = new Map<string, number>();
    const add = (userId: string, key: string) => {
      if (seen.has(key)) return;
      seen.add(key);
      counts.set(userId, (counts.get(userId) ?? 0) + 1);
    };
    for (const a of attempts) {
      add(a.userId, `T:${a.userId}:${a.scheduledAssessmentId}`);
    }
    for (const s of submissions) {
      const userId = s.studentProfile.userId;
      add(userId, `H:${userId}:${s.assignmentId}`);
    }
    planner.forEach((p, i) => add(p.userId, `P:${p.userId}:${i}`));
    return counts;
  }
}
