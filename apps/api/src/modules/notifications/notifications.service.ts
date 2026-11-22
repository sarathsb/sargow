import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AnnouncementAudience,
  AnnouncementStatus,
  MembershipStatus,
  NotificationChannel,
  NotificationKind,
  OrganizationMemberRole,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { QUEUE_NAMES } from '../queue/queue.constants';
import { QueueService } from '../queue/queue.service';
import {
  CreateAnnouncementDto,
  RegisterDeviceTokenDto,
} from './dto/notifications.dto';
import { FcmClient } from './fcm.client';

type Localized = { en: string };

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly fcm: FcmClient,
    private readonly audit: AuditService,
    private readonly queue: QueueService,
  ) {}

  registerDevice(userId: string, dto: RegisterDeviceTokenDto) {
    return this.prisma.deviceToken.upsert({
      where: { token: dto.token },
      update: {
        userId,
        platform: dto.platform,
        isActive: true,
      },
      create: {
        userId,
        token: dto.token,
        platform: dto.platform,
        isActive: true,
      },
    });
  }

  async deactivateDevice(userId: string, token: string) {
    if (!token?.trim()) {
      throw new BadRequestException('token is required');
    }
    const existing = await this.prisma.deviceToken.findFirst({
      where: { token: token.trim(), userId },
    });
    if (!existing) throw new NotFoundException('Device token not found');
    return this.prisma.deviceToken.update({
      where: { token: token.trim() },
      data: { isActive: false },
    });
  }

  listInbox(userId: string, organizationId?: string, unreadOnly = false) {
    return this.prisma.notification.findMany({
      where: {
        userId,
        ...(organizationId ? { organizationId } : {}),
        ...(unreadOnly ? { readAt: null } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async unreadCount(userId: string, organizationId?: string) {
    const count = await this.prisma.notification.count({
      where: {
        userId,
        readAt: null,
        ...(organizationId ? { organizationId } : {}),
      },
    });
    return { unreadCount: count };
  }

  async markRead(userId: string, notificationId: string) {
    const n = await this.prisma.notification.findFirst({
      where: { id: notificationId, userId },
    });
    if (!n) throw new NotFoundException('Notification not found');
    if (n.readAt) return n;
    if (n.relatedEntityType === 'MarketingCampaign' && n.relatedEntityId) {
      // Counts as an open in the campaign's delivery stats.
      await this.prisma.campaignDelivery.updateMany({
        where: {
          campaignId: n.relatedEntityId,
          userId,
          channel: 'IN_APP',
          openedAt: null,
        },
        data: { openedAt: new Date() },
      });
    }
    return this.prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: new Date() },
    });
  }

  markAllRead(userId: string, organizationId?: string) {
    return this.prisma.notification.updateMany({
      where: {
        userId,
        readAt: null,
        ...(organizationId ? { organizationId } : {}),
      },
      data: { readAt: new Date() },
    });
  }

  listAnnouncements(organizationId: string, includeDrafts: boolean) {
    return this.prisma.announcement.findMany({
      where: {
        organizationId,
        ...(includeDrafts ? {} : { status: AnnouncementStatus.PUBLISHED }),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        batch: { select: { id: true, name: true, code: true } },
        course: { select: { id: true, name: true, code: true } },
      },
    });
  }

  async createAnnouncement(
    organizationId: string,
    dto: CreateAnnouncementDto,
    actorId: string,
  ) {
    this.validateAudience(dto);
    const publishNow = dto.publishNow === true;
    const publishAt = dto.publishAt ? new Date(dto.publishAt) : null;

    const announcement = await this.prisma.announcement.create({
      data: {
        organizationId,
        title: dto.title.trim(),
        body: dto.body.trim(),
        audience: dto.audience,
        batchId: dto.batchId,
        courseId: dto.courseId,
        roleTarget: dto.roleTarget as OrganizationMemberRole | undefined,
        status: publishNow
          ? AnnouncementStatus.PUBLISHED
          : publishAt
            ? AnnouncementStatus.SCHEDULED
            : AnnouncementStatus.DRAFT,
        publishAt,
        publishedAt: publishNow ? new Date() : null,
        createdByUserId: actorId,
      },
    });

    if (publishNow) {
      await this.deliverAnnouncement(announcement.id);
    }

    await this.audit.log({
      actorId,
      organizationId,
      action: 'ANNOUNCEMENT_CREATED',
      entityType: 'Announcement',
      entityId: announcement.id,
      after: announcement,
    });
    return announcement;
  }

  async publishAnnouncement(
    organizationId: string,
    announcementId: string,
    actorId: string,
  ) {
    const announcement = await this.prisma.announcement.findFirst({
      where: { id: announcementId, organizationId },
    });
    if (!announcement) throw new NotFoundException('Announcement not found');
    if (announcement.status === AnnouncementStatus.PUBLISHED) {
      return announcement;
    }

    const updated = await this.prisma.announcement.update({
      where: { id: announcementId },
      data: {
        status: AnnouncementStatus.PUBLISHED,
        publishedAt: new Date(),
      },
    });
    await this.deliverAnnouncement(announcementId);
    await this.audit.log({
      actorId,
      organizationId,
      action: 'ANNOUNCEMENT_PUBLISHED',
      entityType: 'Announcement',
      entityId: announcementId,
      after: updated,
    });
    return updated;
  }

  async deliverAnnouncement(announcementId: string) {
    const announcement = await this.prisma.announcement.findUniqueOrThrow({
      where: { id: announcementId },
    });
    const userIds = await this.resolveAudienceUserIds(announcement);
    const payload = {
      organizationId: announcement.organizationId,
      userIds,
      kind: NotificationKind.ANNOUNCEMENT,
      title: announcement.title,
      body: announcement.body,
      announcementId: announcement.id,
      relatedEntityType: 'Announcement',
      relatedEntityId: announcement.id,
      data: {
        type: 'announcement',
        announcementId: announcement.id,
      },
    };

    // Fan-out via queue when Redis is available.
    // Large audiences → campaigns queue (chunked); smaller → notifications queue.
    if (this.queue.isEnabled() && userIds.length > 0) {
      if (userIds.length > 25) {
        const chunkSize = 100;
        const jobs = [];
        for (let i = 0; i < userIds.length; i += chunkSize) {
          jobs.push(
            this.queue.enqueue(QUEUE_NAMES.CAMPAIGNS, 'announce-chunk', {
              ...payload,
              userIds: userIds.slice(i, i + chunkSize),
            }),
          );
        }
        const queued = await Promise.all(jobs);
        return {
          queued: true,
          queue: QUEUE_NAMES.CAMPAIGNS,
          chunks: queued.length,
          audience: userIds.length,
        };
      }

      const job = await this.queue.enqueue(
        QUEUE_NAMES.NOTIFICATIONS,
        'announce',
        payload,
        { jobId: `announce-${announcement.id}` },
      );
      return {
        queued: true,
        queue: QUEUE_NAMES.NOTIFICATIONS,
        chunks: 1,
        audience: userIds.length,
        jobId: job.jobId,
      };
    }

    return this.notifyUsers(payload);
  }

  async notifyUsers(params: {
    organizationId?: string;
    userIds: string[];
    kind: NotificationKind;
    title: string;
    body: string;
    announcementId?: string;
    relatedEntityType?: string;
    relatedEntityId?: string;
    data?: Record<string, string>;
    channel?: NotificationChannel;
  }) {
    const unique = [...new Set(params.userIds.filter(Boolean))];
    if (!unique.length) {
      return {
        created: 0,
        push: {
          successCount: 0,
          failureCount: 0,
          stub: false,
          configured: false,
          delivered: false,
          invalidTokens: [],
        },
      };
    }

    const titleJson: Localized = { en: params.title };
    const bodyJson: Localized = { en: params.body };
    const now = new Date();

    await this.prisma.notification.createMany({
      data: unique.map((userId) => ({
        userId,
        organizationId: params.organizationId,
        announcementId: params.announcementId,
        kind: params.kind,
        channel: params.channel ?? NotificationChannel.IN_APP,
        title: titleJson,
        body: bodyJson,
        data: params.data ?? {},
        relatedEntityType: params.relatedEntityType,
        relatedEntityId: params.relatedEntityId,
        sentAt: now,
      })),
    });

    const tokens = await this.prisma.deviceToken.findMany({
      where: { userId: { in: unique }, isActive: true },
      select: { token: true },
    });
    const push = await this.fcm.sendToTokens({
      tokens: tokens.map((t) => t.token),
      title: params.title,
      body: params.body,
      data: params.data,
    });
    if (push.invalidTokens.length) {
      await this.prisma.deviceToken.updateMany({
        where: { token: { in: push.invalidTokens } },
        data: { isActive: false },
      });
    }

    return { created: unique.length, push };
  }

  async resolveAudienceUserIds(announcement: {
    organizationId: string;
    audience: AnnouncementAudience;
    batchId: string | null;
    courseId: string | null;
    roleTarget: OrganizationMemberRole | null;
  }) {
    if (announcement.audience === AnnouncementAudience.ALL_MEMBERS) {
      const members = await this.prisma.organizationMembership.findMany({
        where: {
          organizationId: announcement.organizationId,
          status: MembershipStatus.ACTIVE,
        },
        select: { userId: true },
      });
      return members.map((m) => m.userId);
    }

    if (announcement.audience === AnnouncementAudience.ROLE) {
      if (!announcement.roleTarget) {
        throw new BadRequestException('roleTarget required for ROLE audience');
      }
      const members = await this.prisma.organizationMembership.findMany({
        where: {
          organizationId: announcement.organizationId,
          status: MembershipStatus.ACTIVE,
          role: announcement.roleTarget,
        },
        select: { userId: true },
      });
      return members.map((m) => m.userId);
    }

    if (announcement.audience === AnnouncementAudience.BATCH) {
      if (!announcement.batchId) {
        throw new BadRequestException('batchId required for BATCH audience');
      }
      const enrollments = await this.prisma.batchEnrollment.findMany({
        where: {
          organizationId: announcement.organizationId,
          batchId: announcement.batchId,
          status: 'ACTIVE',
        },
        include: { student: { select: { userId: true } } },
      });
      const teachers = await this.prisma.batchTeacher.findMany({
        where: {
          organizationId: announcement.organizationId,
          batchId: announcement.batchId,
          status: 'ACTIVE',
        },
        include: { staff: { select: { userId: true } } },
      });
      return [
        ...enrollments.map((e) => e.student.userId),
        ...teachers.map((t) => t.staff.userId),
      ];
    }

    if (announcement.audience === AnnouncementAudience.COURSE) {
      if (!announcement.courseId) {
        throw new BadRequestException('courseId required for COURSE audience');
      }
      const students = await this.prisma.studentProfile.findMany({
        where: {
          organizationId: announcement.organizationId,
          courseId: announcement.courseId,
          status: 'ACTIVE',
        },
        select: { userId: true },
      });
      return students.map((s) => s.userId);
    }

    return [];
  }

  private validateAudience(dto: CreateAnnouncementDto) {
    if (dto.audience === 'BATCH' && !dto.batchId) {
      throw new BadRequestException('batchId required for BATCH audience');
    }
    if (dto.audience === 'COURSE' && !dto.courseId) {
      throw new BadRequestException('courseId required for COURSE audience');
    }
    if (dto.audience === 'ROLE' && !dto.roleTarget) {
      throw new BadRequestException('roleTarget required for ROLE audience');
    }
  }
}
