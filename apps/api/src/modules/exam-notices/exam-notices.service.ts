import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import {
  ContentStatus,
  ExamNoticeKind,
  NotificationKind,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { studyDay } from '../progress/learner-tracking';
import type { SaveNoticeDto } from './exam-notices.dto';
import { reminderDates, reminderText } from './notice-reminders';

const ENTITY = 'EXAM_NOTICE';
const DAY_MS = 86_400_000;

@Injectable()
export class ExamNoticesService {
  private readonly logger = new Logger(ExamNoticesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  /** Published dates from today on, with whether this learner follows each. */
  async upcoming(userId: string, trackSlug?: string, now = new Date()) {
    const rows = await this.prisma.examNotice.findMany({
      where: {
        status: ContentStatus.PUBLISHED,
        date: { gte: studyDay(now) },
        ...(trackSlug
          ? { OR: [{ examId: null }, { exam: { slug: trackSlug } }] }
          : {}),
      },
      orderBy: { date: 'asc' },
      take: 100,
      select: {
        id: true,
        kind: true,
        title: true,
        date: true,
        sourceUrl: true,
        exam: { select: { slug: true, name: true } },
        follows: { where: { userId }, select: { userId: true } },
      },
    });
    return rows.map(({ follows, ...notice }) => ({
      ...notice,
      following: follows.length > 0,
    }));
  }

  async follow(userId: string, noticeId: string) {
    const notice = await this.prisma.examNotice.findFirst({
      where: { id: noticeId, status: ContentStatus.PUBLISHED },
      select: { id: true },
    });
    if (!notice) throw new NotFoundException('Notice not found');
    await this.prisma.examNoticeFollow.upsert({
      where: { userId_noticeId: { userId, noticeId } },
      create: { userId, noticeId },
      update: {},
    });
    return { following: true };
  }

  async unfollow(userId: string, noticeId: string) {
    await this.prisma.examNoticeFollow.deleteMany({
      where: { userId, noticeId },
    });
    return { following: false };
  }

  adminList() {
    return this.prisma.examNotice.findMany({
      orderBy: { date: 'desc' },
      take: 500,
      include: { exam: { select: { id: true, name: true } } },
    });
  }

  async create(dto: SaveNoticeDto, actorId: string) {
    const row = await this.prisma.examNotice.create({ data: this.data(dto) });
    await this.log('CREATED', row.id, actorId, undefined, row);
    return row;
  }

  async update(id: string, dto: SaveNoticeDto, actorId: string) {
    const before = await this.mustExist(id);
    const row = await this.prisma.examNotice.update({
      where: { id },
      data: this.data(dto),
    });
    await this.log('UPDATED', id, actorId, before, row);
    return row;
  }

  async remove(id: string, actorId: string) {
    const before = await this.mustExist(id);
    await this.prisma.examNotice.delete({ where: { id } });
    await this.log('DELETED', id, actorId, before, undefined);
    return { removed: true };
  }

  @Cron('0 9 * * *', { timeZone: 'Asia/Kolkata' })
  async cron() {
    if (process.env.DAILY_LOOP_CRON_ENABLED === 'false') return;
    await this.remind();
  }

  async remind(now: Date = new Date()) {
    const today = studyDay(now);
    const notices = await this.prisma.examNotice.findMany({
      where: {
        status: ContentStatus.PUBLISHED,
        date: { in: reminderDates(today) },
      },
      include: { follows: { select: { userId: true } } },
    });
    let sent = 0;
    for (const notice of notices) {
      const daysLeft = Math.round(
        (notice.date.getTime() - today.getTime()) / DAY_MS,
      );
      for (const { userId } of notice.follows) {
        try {
          if (await this.send(notice, userId, daysLeft)) sent += 1;
        } catch (err) {
          this.logger.warn(`Notice reminder failed: ${String(err)}`);
        }
      }
    }
    return { sent };
  }

  /** Once per learner, notice and days left, even if two instances run. */
  private async send(
    notice: { id: string; kind: ExamNoticeKind; title: unknown },
    userId: string,
    daysLeft: number,
  ) {
    const key = `notice:${notice.id}:${userId}:${daysLeft}`;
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
        kind: NotificationKind.EXAM_REMINDER,
        ...reminderText(notice.kind, notice.title, daysLeft),
        relatedEntityType: ENTITY,
        relatedEntityId: notice.id,
        data: { type: 'exam_notice', route: '/exam-dates', reminderKey: key },
      });
    });
    if (!rows) return false;
    await this.notifications.pushForRows(rows);
    return true;
  }

  private async mustExist(id: string) {
    const row = await this.prisma.examNotice.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Notice not found');
    return row;
  }

  private log(
    verb: string,
    id: string,
    actorId: string,
    before: unknown,
    after: unknown,
  ) {
    return this.audit.log({
      actorId,
      action: `EXAM_NOTICE_${verb}`,
      entityType: 'ExamNotice',
      entityId: id,
      before,
      after,
    });
  }

  private data(dto: SaveNoticeDto) {
    return {
      examId: dto.examId ?? null,
      kind: dto.kind,
      title: dto.title,
      date: new Date(`${dto.date}T00:00:00.000Z`),
      sourceUrl: dto.sourceUrl ?? null,
      status: dto.published ? ContentStatus.PUBLISHED : ContentStatus.DRAFT,
    };
  }
}
