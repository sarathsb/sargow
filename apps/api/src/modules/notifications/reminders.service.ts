import { Injectable, Logger, Optional } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  FeeInstallmentStatus,
  NotificationKind,
  ParentLinkStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { QUEUE_NAMES } from '../queue/queue.constants';
import { QueueService } from '../queue/queue.service';
import { NotificationSettingsService } from './notification-settings.service';
import { NotificationsService } from './notifications.service';

@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly queue: QueueService,
    @Optional() private readonly settings?: NotificationSettingsService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async cronDispatch() {
    if (process.env.REMINDERS_CRON_ENABLED === 'false') return;
    if (this.queue.isEnabled()) {
      await this.queue.enqueue(
        QUEUE_NAMES.REMINDERS,
        'dispatch',
        {},
        {
          jobId: `reminders-hourly-${new Date().toISOString().slice(0, 13)}`,
        },
      );
      return;
    }
    await this.dispatchDueReminders();
  }

  async dispatchDueReminders(organizationId?: string) {
    // Switched off in the panel stops the hourly job; an institute can still press dispatch.
    const off =
      !organizationId &&
      (await this.settings?.get())?.instituteReminders.enabled === false;
    if (this.running) {
      return { skipped: true, reason: 'already_running' };
    }
    this.running = true;
    try {
      const overdue = await this.markOverdueInstallments(organizationId);
      const fee = off
        ? { sent: 0 }
        : await this.dispatchFeeReminders(organizationId);
      const exam = off
        ? { sent: 0 }
        : await this.dispatchExamReminders(organizationId);
      const scheduled =
        await this.publishScheduledAnnouncements(organizationId);
      this.logger.log(
        `Reminders dispatched overdue=${overdue.updated} fee=${fee.sent} exam=${exam.sent} announcements=${scheduled.published}`,
      );
      return { overdue, fee, exam, scheduled };
    } finally {
      this.running = false;
    }
  }

  private async markOverdueInstallments(organizationId?: string) {
    const result = await this.prisma.feeInstallment.updateMany({
      where: {
        ...(organizationId ? { organizationId } : {}),
        status: {
          in: [
            FeeInstallmentStatus.PENDING,
            FeeInstallmentStatus.PARTIALLY_PAID,
          ],
        },
        dueDate: { lt: new Date() },
      },
      data: { status: FeeInstallmentStatus.OVERDUE },
    });
    return { updated: result.count };
  }

  async notifyAssessmentResults(params: {
    organizationId: string;
    assessmentId: string;
    title: string;
    studentUserIds: string[];
  }) {
    return this.notifications.notifyUsers({
      organizationId: params.organizationId,
      userIds: params.studentUserIds,
      kind: NotificationKind.RESULT,
      title: `Results: ${params.title}`,
      body: 'Your institute exam results are available.',
      relatedEntityType: 'ScheduledAssessment',
      relatedEntityId: params.assessmentId,
      data: {
        type: 'result',
        assessmentId: params.assessmentId,
      },
    });
  }

  private async publishScheduledAnnouncements(organizationId?: string) {
    const due = await this.prisma.announcement.findMany({
      where: {
        status: 'SCHEDULED',
        publishAt: { lte: new Date() },
        ...(organizationId ? { organizationId } : {}),
      },
      take: 50,
    });
    for (const a of due) {
      await this.prisma.announcement.update({
        where: { id: a.id },
        data: {
          status: 'PUBLISHED',
          publishedAt: new Date(),
        },
      });
      await this.notifications.deliverAnnouncement(a.id);
    }
    return { published: due.length };
  }

  private async dispatchFeeReminders(organizationId?: string) {
    const now = new Date();
    const inThreeDays = new Date(now);
    inThreeDays.setDate(inThreeDays.getDate() + 3);

    const payable = await this.prisma.feeInstallment.findMany({
      where: {
        ...(organizationId ? { organizationId } : {}),
        status: {
          in: [
            FeeInstallmentStatus.PENDING,
            FeeInstallmentStatus.PARTIALLY_PAID,
            FeeInstallmentStatus.OVERDUE,
          ],
        },
        dueDate: { lte: inThreeDays },
      },
      include: {
        assignment: {
          include: { studentProfile: true, feePlan: true },
        },
      },
      take: 200,
    });

    let sent = 0;
    for (const inst of payable) {
      if (inst.paidAmountInPaise >= inst.amountInPaise) continue;
      const already = await this.prisma.notification.findFirst({
        where: {
          organizationId: inst.organizationId,
          kind: NotificationKind.FEE_REMINDER,
          relatedEntityId: inst.id,
          createdAt: { gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
        },
      });
      if (already) continue;

      const studentUserId = inst.assignment.studentProfile.userId;
      const parentLinks = await this.prisma.parentStudentLink.findMany({
        where: {
          organizationId: inst.organizationId,
          studentProfileId: inst.assignment.studentProfileId,
          status: ParentLinkStatus.ACTIVE,
        },
        select: { parentUserId: true },
      });
      const remaining = inst.amountInPaise - inst.paidAmountInPaise;
      const overdue = inst.dueDate < now;
      await this.notifications.notifyUsers({
        organizationId: inst.organizationId,
        userIds: [studentUserId, ...parentLinks.map((p) => p.parentUserId)],
        kind: NotificationKind.FEE_REMINDER,
        title: overdue ? 'Fee overdue' : 'Fee due soon',
        body: `${inst.assignment.feePlan.name} installment #${inst.sequence}: ₹${(remaining / 100).toFixed(2)} due ${inst.dueDate.toISOString().slice(0, 10)}`,
        relatedEntityType: 'FeeInstallment',
        relatedEntityId: inst.id,
        data: {
          type: 'fee_reminder',
          installmentId: inst.id,
        },
      });
      sent += 1;
    }

    return { sent, scanned: payable.length };
  }

  private async dispatchExamReminders(organizationId?: string) {
    const now = new Date();
    const inTwoDays = new Date(now);
    inTwoDays.setDate(inTwoDays.getDate() + 2);

    const assessments = await this.prisma.scheduledAssessment.findMany({
      where: {
        ...(organizationId ? { organizationId } : {}),
        status: { in: ['SCHEDULED', 'LIVE'] },
        startsAt: { gte: now, lte: inTwoDays },
      },
      include: {
        batch: {
          include: {
            enrollments: {
              where: { status: 'ACTIVE' },
              include: { student: { select: { userId: true } } },
            },
          },
        },
      },
      take: 100,
    });

    let sent = 0;
    for (const a of assessments) {
      const already = await this.prisma.notification.findFirst({
        where: {
          organizationId: a.organizationId,
          kind: NotificationKind.EXAM_REMINDER,
          relatedEntityId: a.id,
          createdAt: { gte: new Date(now.getTime() - 12 * 60 * 60 * 1000) },
        },
      });
      if (already) continue;

      const userIds = a.batch.enrollments.map((e) => e.student.userId);
      await this.notifications.notifyUsers({
        organizationId: a.organizationId,
        userIds,
        kind: NotificationKind.EXAM_REMINDER,
        title: `Exam soon: ${a.title}`,
        body: `Starts ${a.startsAt.toISOString()}. Duration ${Math.round(a.durationSec / 60)} min.`,
        relatedEntityType: 'ScheduledAssessment',
        relatedEntityId: a.id,
        data: {
          type: 'exam_reminder',
          assessmentId: a.id,
        },
      });
      sent += 1;
    }
    return { sent, scanned: assessments.length };
  }
}
