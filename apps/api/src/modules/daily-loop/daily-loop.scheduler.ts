import { Injectable, Logger, Optional } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { FamilyLinkStatus, NotificationKind } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import {
  type NotificationRows,
  NotificationsService,
} from '../notifications/notifications.service';
import { lastStudyDays, studyDayBounds } from '../progress/learner-tracking';
import { type ChildDay, type ParentCard, buildParentCard } from './parent-card';
import { isQuietHour } from './quiet-hours';
import {
  istHour,
  NotificationSettingsService,
} from '../notifications/notification-settings.service';
import {
  buildWeeklyEmail,
  buildWeeklyReport,
  summariseWeek,
  type ChildWeek,
} from './weekly-report';
import { istDay } from './today-tasks';
import { TodayService } from './today.service';
import { MailService } from '../engage/mail.service';

const PAGE = 200;
const CARD_ENTITY = 'ParentCard';

@Injectable()
export class DailyLoopScheduler {
  private readonly logger = new Logger(DailyLoopScheduler.name);
  /** Wall clock for the per-push quiet-hours check; tests replace it. */
  clock: () => Date = () => new Date();

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly today: TodayService,
    @Optional() private readonly settings?: NotificationSettingsService,
    @Optional() private readonly mail?: MailService,
  ) {}

  @Cron('0 7-21 * * *', { timeZone: 'Asia/Kolkata' })
  async cronParentCards() {
    if (process.env.DAILY_LOOP_CRON_ENABLED === 'false') return;
    const config = (await this.settings?.get())?.parentCards ?? {
      enabled: true,
      hour: 21,
    };
    if (!config.enabled || istHour(new Date()) !== config.hour) return;
    await this.sendParentCards();
  }

  @Cron('0 7-21 * * 0', { timeZone: 'Asia/Kolkata' })
  async cronWeeklyReport() {
    if (process.env.DAILY_LOOP_CRON_ENABLED === 'false') return;
    const config = (await this.settings?.get())?.weeklyReport ?? {
      enabled: true,
      hour: 18,
    };
    if (!config.enabled || istHour(new Date()) !== config.hour) return;
    await this.sendWeeklyReports();
  }

  /** Sunday Care Report: last 7 IST days per ACTIVE-linked child, once per parent per week. */
  async sendWeeklyReports(now: Date = new Date()) {
    if (isQuietHour(now)) return { processed: 0, sent: 0 };
    const weekStart = lastStudyDays(7, now)[0];
    const { date, day } = istDay(now);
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
      const logs = await this.prisma.dailyStudyLog.findMany({
        where: {
          userId: { in: [...new Set(links.map((l) => l.studentUserId))] },
          date: { gte: weekStart, lte: day },
        },
      });
      for (const parentId of parentIds) {
        const weeks: ChildWeek[] = links
          .filter((l) => l.parentUserId === parentId)
          .map((l) =>
            summariseWeek(
              l.studentUser?.displayName ?? '',
              logs.filter((g) => g.userId === l.studentUserId),
            ),
          );
        processed += 1;
        if (weeks.length === 0) continue;
        if (isQuietHour(this.clock())) return { processed, sent };
        const rows = await this.recordCard(
          parentId,
          date,
          {
            en: buildWeeklyReport(weeks, 'en'),
            ml: buildWeeklyReport(weeks, 'ml'),
          },
          'week',
        );
        if (!rows) continue;
        sent += 1;
        try {
          await this.notifications.pushForRows(rows);
        } catch (err) {
          this.logger.warn(
            `Weekly report push failed for ${parentId}: ${(err as Error).message}`,
          );
        }
        await this.emailWeekly(parentId, weeks);
      }
      after = parentIds[parentIds.length - 1];
      if (page.length < PAGE) break;
    }
    this.logger.log(`Weekly reports processed=${processed} sent=${sent}`);
    return { processed, sent };
  }

  /**
   * Same report by email, only to a parent with a verified address who has not
   * opted out. It runs once per week because it follows the in-app card's
   * once-a-week claim. A mail failure is logged, never raised.
   */
  private async emailWeekly(parentId: string, weeks: ChildWeek[]) {
    if (!this.mail?.isConfigured()) return;
    try {
      const parent = await this.prisma.user.findUnique({
        where: { id: parentId },
        select: {
          email: true,
          emailVerified: true,
          isActive: true,
          locale: true,
          preference: { select: { weeklyEmailOptOut: true } },
        },
      });
      if (
        !parent?.email ||
        !parent.emailVerified ||
        !parent.isActive ||
        parent.preference?.weeklyEmailOptOut
      )
        return;
      const mail = buildWeeklyEmail(
        weeks,
        parent.locale === 'ml' ? 'ml' : 'en',
      );
      await this.mail.send({ to: parent.email, ...mail });
    } catch (err) {
      this.logger.warn(
        `Weekly report email failed for ${parentId}: ${(err as Error).message}`,
      );
    }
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
      const result = await this.cardsForParents(parentIds, now);
      sent += result.sent;
      processed += parentIds.length;
      if (result.stopped) break;
      after = parentIds[parentIds.length - 1];
      if (page.length < PAGE) break;
    }
    this.logger.log(`Parent cards processed=${processed} sent=${sent}`);
    return { processed, sent };
  }

  private async cardsForParents(
    parentIds: string[],
    now: Date,
  ): Promise<{ sent: number; stopped: boolean }> {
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
    // One task list per child: due and done always come from the same source.
    const counts = new Map<string, { due: number; done: number }>();
    for (const id of childIds) {
      counts.set(id, await this.today.taskCountsFor(id, now));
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
      const { due, done } = counts.get(id) ?? { due: 0, done: 0 };
      if (due === 0 && !recentlyActive) return null;
      return {
        name,
        activeMinutes: Math.floor((row?.activeSeconds ?? 0) / 60),
        tasksDone: done,
        tasksDue: due,
      };
    };

    let sent = 0;
    for (const parentId of parentIds) {
      const children = links
        .filter((l) => l.parentUserId === parentId)
        .map((l) => childDay(l.studentUserId, l.studentUser?.displayName ?? ''))
        .filter((c): c is ChildDay => c !== null);
      if (children.length === 0) continue;
      if (isQuietHour(this.clock())) {
        this.logger.log('Parent cards stopped: quiet hours began');
        return { sent, stopped: true };
      }
      // Both languages in the row; pushForRows sends the parent's language.
      const rows = await this.recordCard(parentId, date, {
        en: buildParentCard(children, 'en'),
        ml: buildParentCard(children, 'ml'),
      });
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
    return { sent, stopped: false };
  }

  /**
   * In-app row, written at most once per parent per IST day (advisory lock plus
   * the cardKey check); null when the card already went out.
   */
  private async recordCard(
    parentId: string,
    date: string,
    card: { en: ParentCard; ml: ParentCard },
    prefix = 'card',
  ): Promise<NotificationRows | null> {
    const cardKey = `${prefix}:${parentId}:${date}`;
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${cardKey}))`;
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
        title: { en: card.en.title, ml: card.ml.title },
        body: { en: card.en.body, ml: card.ml.body },
        relatedEntityType: CARD_ENTITY,
        relatedEntityId: parentId,
        data: { type: 'parent_card', route: card.en.route, cardKey },
      });
    });
  }

  /**
   * Finalises yesterday's logs, and any older ones a missed run left open: fresh
   * tasksDue/tasksDone for each row's own IST day, then closedAt. Nothing else is touched.
   */
  async closeYesterday(now: Date = new Date()) {
    const yesterday = lastStudyDays(2, now)[0];
    let processed = 0;
    let after: string | undefined;
    for (;;) {
      const rows = await this.prisma.dailyStudyLog.findMany({
        where: {
          date: { lte: yesterday },
          closedAt: null,
          ...(after ? { id: { gt: after } } : {}),
        },
        orderBy: { id: 'asc' },
        take: PAGE,
        select: { id: true, userId: true, date: true },
      });
      if (rows.length === 0) break;
      for (const row of rows) {
        const { due, done } = await this.today.taskCountsFor(
          row.userId,
          studyDayBounds(row.date).start,
        );
        await this.prisma.dailyStudyLog.update({
          where: { id: row.id },
          data: { tasksDue: due, tasksDone: done, closedAt: now },
        });
        processed += 1;
      }
      after = rows[rows.length - 1].id;
      if (rows.length < PAGE) break;
    }
    this.logger.log(
      `Closed ${processed} study logs up to ${yesterday.toISOString().slice(0, 10)}`,
    );
    return { processed };
  }
}
