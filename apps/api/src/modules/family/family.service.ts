import {
  BadRequestException,
  ConflictException,
  GoneException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  FamilyLinkSource,
  FamilyLinkStatus,
  NotificationKind,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { NotificationsService } from '../notifications/notifications.service';
import { generateInviteCode } from './invite-code';

export const MAX_OPEN_INVITES = 3;
export const MAX_ACTIVE_PARENTS = 4;
export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const INVITE_URL_BASE = 'https://sargow.in/join/';
const CODE_RETRIES = 5;

type Localized = { en?: string; ml?: string } | null;

@Injectable()
export class FamilyService {
  private readonly logger = new Logger(FamilyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async createInvite(studentUserId: string) {
    const now = new Date();
    const open = await this.prisma.familyInvite.count({
      where: { studentUserId, usedAt: null, expiresAt: { gt: now } },
    });
    if (open >= MAX_OPEN_INVITES) {
      throw new ConflictException('Too many open invites');
    }
    for (let attempt = 0; attempt < CODE_RETRIES; attempt += 1) {
      const code = generateInviteCode();
      try {
        const invite = await this.prisma.familyInvite.create({
          data: {
            code,
            studentUserId,
            expiresAt: new Date(now.getTime() + INVITE_TTL_MS),
          },
        });
        return {
          id: invite.id,
          code: invite.code,
          url: `${INVITE_URL_BASE}${invite.code}`,
          expiresAt: invite.expiresAt,
        };
      } catch (e) {
        const duplicate =
          e instanceof Prisma.PrismaClientKnownRequestError &&
          e.code === 'P2002';
        if (!duplicate) throw e;
      }
    }
    throw new ConflictException('Could not generate an invite code');
  }

  async previewInvite(code: string) {
    const invite = await this.prisma.familyInvite.findUnique({
      where: { code },
      select: { studentUserId: true, usedAt: true, expiresAt: true },
    });
    if (!invite) throw new NotFoundException('Invite not found');
    this.assertInviteUsable(invite);

    const { displayName, className } = await this.describeStudent(
      invite.studentUserId,
    );
    return { childDisplayName: displayName, className };
  }

  /** Display name and class (first preferred exam's English name) shown to a parent. */
  async describeStudent(studentUserId: string) {
    const student = await this.prisma.user.findUnique({
      where: { id: studentUserId },
      select: { displayName: true },
    });
    const prefs = await this.prisma.userPreference.findUnique({
      where: { userId: studentUserId },
      select: { preferredExamIds: true },
    });
    const examId = prefs?.preferredExamIds?.[0];
    const exam = examId
      ? await this.prisma.exam.findUnique({
          where: { id: examId },
          select: { name: true },
        })
      : null;
    const name = exam?.name as Localized | undefined;
    return {
      displayName: student?.displayName ?? null,
      className: name?.en ?? null,
    };
  }

  async acceptInvite(
    parentUserId: string,
    code: string,
    consentVersion: string,
  ) {
    const { link, studentUserId } = await this.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM family_invites WHERE code = ${code} FOR UPDATE`;
        const invite = await tx.familyInvite.findUnique({ where: { code } });
        if (!invite) throw new NotFoundException('Invite not found');
        this.assertInviteUsable(invite);
        if (invite.studentUserId === parentUserId) {
          throw new BadRequestException('You cannot accept your own invite');
        }

        const studentId = invite.studentUserId;
        const now = new Date();
        const others = await tx.familyLink.count({
          where: {
            studentUserId: studentId,
            status: FamilyLinkStatus.ACTIVE,
            parentUserId: { not: parentUserId },
          },
        });
        if (others >= MAX_ACTIVE_PARENTS) {
          throw new ConflictException('This child already has 4 parents');
        }

        const existing = await tx.familyLink.findUnique({
          where: {
            parentUserId_studentUserId: {
              parentUserId,
              studentUserId: studentId,
            },
          },
        });
        const consent = { consentAt: now, consentVersion };
        let result;
        if (!existing) {
          result = await tx.familyLink.create({
            data: {
              parentUserId,
              studentUserId: studentId,
              status: FamilyLinkStatus.ACTIVE,
              source: FamilyLinkSource.INVITE,
              ...consent,
            },
          });
        } else if (existing.status === FamilyLinkStatus.REVOKED) {
          result = await tx.familyLink.update({
            where: { id: existing.id },
            data: {
              status: FamilyLinkStatus.ACTIVE,
              revokedAt: null,
              ...consent,
            },
          });
        } else if (
          existing.status === FamilyLinkStatus.PENDING ||
          !existing.consentAt
        ) {
          result = await tx.familyLink.update({
            where: { id: existing.id },
            data: { status: FamilyLinkStatus.ACTIVE, ...consent },
          });
        } else {
          result = existing;
        }

        await tx.familyInvite.update({
          where: { id: invite.id },
          data: { usedAt: now, usedByUserId: parentUserId },
        });
        await this.recordChildConsent(tx, studentId, parentUserId, now);
        return { link: result, studentUserId: studentId };
      },
    );

    await this.notifyStudentJoined(parentUserId, studentUserId);
    return link;
  }

  async confirmLink(
    parentUserId: string,
    linkId: string,
    consentVersion: string,
  ) {
    const link = await this.prisma.familyLink.findFirst({
      where: {
        id: linkId,
        parentUserId,
        status: { not: FamilyLinkStatus.REVOKED },
      },
    });
    if (!link) throw new NotFoundException('Link not found');

    const now = new Date();
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.familyLink.update({
        where: { id: link.id },
        data: {
          status: FamilyLinkStatus.ACTIVE,
          consentAt: now,
          consentVersion,
        },
      });
      await this.recordChildConsent(tx, link.studentUserId, parentUserId, now);
      return updated;
    });
  }

  async revokeLink(userId: string, linkId: string) {
    const link = await this.prisma.familyLink.findFirst({
      where: {
        id: linkId,
        OR: [{ parentUserId: userId }, { studentUserId: userId }],
      },
    });
    if (!link) throw new NotFoundException('Link not found');
    if (link.status === FamilyLinkStatus.REVOKED) return link;
    return this.prisma.familyLink.update({
      where: { id: link.id },
      data: {
        status: FamilyLinkStatus.REVOKED,
        revokedAt: new Date(),
        consentAt: null,
        consentVersion: null,
      },
    });
  }

  listLinks(userId: string) {
    return this.prisma.familyLink.findMany({
      where: {
        status: { not: FamilyLinkStatus.REVOKED },
        OR: [{ parentUserId: userId }, { studentUserId: userId }],
      },
      select: {
        id: true,
        status: true,
        source: true,
        relationship: true,
        consentAt: true,
        createdAt: true,
        parentUserId: true,
        studentUserId: true,
        parentUser: { select: { displayName: true } },
        studentUser: { select: { displayName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  listInvites(studentUserId: string) {
    return this.prisma.familyInvite.findMany({
      where: { studentUserId, usedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, code: true, expiresAt: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async deleteInvite(studentUserId: string, id: string) {
    const invite = await this.prisma.familyInvite.findFirst({
      where: { id, studentUserId, usedAt: null },
      select: { id: true },
    });
    if (!invite) throw new NotFoundException('Invite not found');
    await this.prisma.familyInvite.delete({ where: { id } });
    return { deleted: true };
  }

  private assertInviteUsable(invite: { usedAt: Date | null; expiresAt: Date }) {
    if (invite.usedAt) throw new GoneException('Invite already used');
    if (invite.expiresAt.getTime() <= Date.now()) {
      throw new GoneException('Invite expired');
    }
  }

  private async recordChildConsent(
    tx: Prisma.TransactionClient,
    studentUserId: string,
    parentUserId: string,
    at: Date,
  ) {
    await tx.user.updateMany({
      where: { id: studentUserId, parentalConsentAt: null },
      data: { parentalConsentAt: at, parentalConsentByUserId: parentUserId },
    });
  }

  private async notifyStudentJoined(
    parentUserId: string,
    studentUserId: string,
  ) {
    try {
      const parent = await this.prisma.user.findUnique({
        where: { id: parentUserId },
        select: { displayName: true },
      });
      await this.notifications.notifyUsers({
        userIds: [studentUserId],
        kind: NotificationKind.GENERAL,
        title: 'Family',
        body: `${parent?.displayName ?? 'A parent'} joined your family on Sargow`,
        relatedEntityType: 'FamilyLink',
      });
    } catch (e) {
      this.logger.warn(`Family join notification failed: ${String(e)}`);
    }
  }
}
