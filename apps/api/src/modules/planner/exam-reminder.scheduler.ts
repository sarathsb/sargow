import { Injectable, Logger, Optional } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { NotificationKind } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import {
  DEFAULT_SETTINGS,
  istHour,
  NotificationSettingsService,
} from '../notifications/notification-settings.service';
import { NotificationsService } from '../notifications/notifications.service';
import { studyDay } from '../progress/learner-tracking';
import { addDays, formatDay } from './plan-generator';

export const REMIND_DAYS_BEFORE = 2;
const PAGE = 200;
const ENTITY = 'EXAM_REMINDER';

/** Names one sending time, so each is sent once. */
export type ReminderSlot = string;

type Localized = { en?: string; ml?: string } | null;

/**
 * Reminds a learner with a study plan two days before each exam, at the hours
 * set in the panel (default 8, 13 and 18 IST). A paused plan is still reminded: the exam still happens.
 */
@Injectable()
export class ExamReminderScheduler {
  private readonly logger = new Logger(ExamReminderScheduler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    @Optional() private readonly settings?: NotificationSettingsService,
  ) {}

  /** Runs hourly and sends at the hours chosen in the panel. */
  @Cron('0 7-21 * * *', { timeZone: 'Asia/Kolkata' })
  async hourly() {
    await this.run(new Date());
  }

  async run(now: Date) {
    if (process.env.DAILY_LOOP_CRON_ENABLED === 'false') return;
    const config =
      (await this.settings?.get())?.examReminders ??
      DEFAULT_SETTINGS.examReminders;
    const hour = istHour(now);
    if (!config.enabled || !config.hours.includes(hour)) return;
    await this.remind(`h${hour}`, now);
  }

  async remind(slot: ReminderSlot, now: Date = new Date()) {
    const today = formatDay(studyDay(now).getTime());
    const examDay = new Date(
      `${addDays(today, REMIND_DAYS_BEFORE)}T00:00:00.000Z`,
    );
    let after: string | undefined;
    let sent = 0;
    for (;;) {
      const plans = await this.prisma.studyPlan.findMany({
        where: {
          subjects: { some: { examDate: examDay } },
          ...(after ? { id: { gt: after } } : {}),
        },
        orderBy: { id: 'asc' },
        take: PAGE,
        select: {
          id: true,
          userId: true,
          subjects: {
            where: { examDate: examDay },
            select: { subject: { select: { name: true } } },
          },
        },
      });
      if (plans.length === 0) break;
      for (const plan of plans) {
        try {
          const names = plan.subjects.map((s) => s.subject.name as Localized);
          if (await this.send(plan.id, plan.userId, names, slot, today))
            sent += 1;
        } catch (err) {
          this.logger.warn(
            `Exam reminder failed for a learner: ${String(err)}`,
          );
        }
      }
      after = plans[plans.length - 1].id;
    }
    this.logger.log(`Exam reminders (${slot}): ${sent} sent`);
    return { sent };
  }

  /** Once per learner, day and slot, even if two instances run the job. */
  private async send(
    planId: string,
    userId: string,
    names: Localized[],
    slot: ReminderSlot,
    today: string,
  ): Promise<boolean> {
    const key = `exam:${userId}:${today}:${slot}`;
    const en = names.map((n) => n?.en || n?.ml || '').join(', ');
    const ml = names.map((n) => n?.ml || n?.en || '').join(', ');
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
        title: { en: 'Exam in 2 days', ml: 'പരീക്ഷയ്ക്ക് 2 ദിവസം' },
        body: {
          en: `${en}: revise and get your things ready.`,
          ml: `${ml}: ആവർത്തിക്കൂ, സാധനങ്ങൾ ഒരുക്കൂ.`,
        },
        relatedEntityType: ENTITY,
        relatedEntityId: planId,
        data: { type: 'exam_reminder', route: '/study-plan', reminderKey: key },
      });
    });
    if (!rows) return false;
    await this.notifications.pushForRows(rows);
    return true;
  }
}
