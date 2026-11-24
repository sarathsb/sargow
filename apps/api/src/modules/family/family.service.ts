import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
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
import { isQuietHour } from '../daily-loop/quiet-hours';
import { NotificationsService } from '../notifications/notifications.service';
import { generateInviteCode } from './invite-code';
import { isMinor } from './minor-rules';

export const MAX_OPEN_INVITES = 3;
export const MAX_ACTIVE_PARENTS = 4;
export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const INVITE_URL_BASE = 'https://sargow.in/join/';
const CODE_RETRIES = 5;

type Localized = { en?: string; ml?: string } | null;
type PreferenceReader = Pick<PrismaService, 'userPreference'>;

@Injectable()
export class FamilyService {
  private readonly logger = new Logger(FamilyService.name);
  /** Wall clock for the quiet-hours check on the join notification; tests replace it. */
  clock: () => Date = () => new Date();

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async createInvite(studentUserId: string) {
    for (let attempt = 0; attempt < CODE_RETRIES; attempt += 1) {
      const code = generateInviteCode();
      try {
        // One transaction per attempt: a unique violation aborts the transaction.
        const invite = await this.prisma.$transaction(async (tx) => {
          await this.lockStudent(tx, studentUserId);
          const now = new Date();
          const open = await tx.familyInvite.count({
            where: { studentUserId, usedAt: null, expiresAt: { gt: now } },
          });
          if (open >= MAX_OPEN_INVITES) {
            throw new ConflictException('Too many open invites');
          }
          return tx.familyInvite.create({
            data: {
              code,
              studentUserId,
              expiresAt: new Date(now.getTime() + INVITE_TTL_MS),
            },
          });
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
    // Rejected before anything is written, so the code stays usable for a retry.
    await this.assertAdult(this.prisma, parentUserId);
    const target = await this.prisma.familyInvite.findUnique({
      where: { code },
      select: { studentUserId: true },
    });
    if (!target) throw new NotFoundException('Invite not found');

    const { link, studentUserId, changed } = await this.prisma.$transaction(
      async (tx) => {
        // Student lock first, then the invite row: same order everywhere.
        await this.lockStudent(tx, target.studentUserId);
        await tx.$queryRaw`SELECT id FROM family_invites WHERE code = ${code} FOR UPDATE`;
        const invite = await tx.familyInvite.findUnique({ where: { code } });
        if (!invite) throw new NotFoundException('Invite not found');
        this.assertInviteUsable(invite);
        if (invite.studentUserId === parentUserId) {
          throw new BadRequestException('You cannot accept your own invite');
        }
        await this.assertAdult(tx, parentUserId);

        const studentId = invite.studentUserId;
        const now = new Date();
        await this.assertParentCap(tx, studentId, parentUserId);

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
        let changed = true;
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
          changed = false;
        }

        await tx.familyInvite.update({
          where: { id: invite.id },
          data: { usedAt: now, usedByUserId: parentUserId },
        });
        await this.recordChildConsent(tx, studentId, parentUserId, now);
        return { link: result, studentUserId: studentId, changed };
      },
    );

    if (changed) await this.notifyStudentJoined(parentUserId, studentUserId);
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
    await this.assertAdult(this.prisma, parentUserId);

    return this.prisma.$transaction(async (tx) => {
      await this.lockStudent(tx, link.studentUserId);
      await this.assertAdult(tx, parentUserId);
      await this.assertParentCap(tx, link.studentUserId, parentUserId);

      const now = new Date();
      // Guarded write: a revoke that landed after the read above wins (404).
      const { count } = await tx.familyLink.updateMany({
        where: {
          id: linkId,
          parentUserId,
          status: { not: FamilyLinkStatus.REVOKED },
        },
        data: {
          status: FamilyLinkStatus.ACTIVE,
          consentAt: now,
          consentVersion,
        },
      });
      if (count === 0) throw new NotFoundException('Link not found');
      await this.recordChildConsent(tx, link.studentUserId, parentUserId, now);
      return tx.familyLink.findUnique({ where: { id: linkId } });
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
    return this.prisma.$transaction(async (tx) => {
      await this.lockStudent(tx, link.studentUserId);
      const revoked = await tx.familyLink.update({
        where: { id: link.id },
        data: {
          status: FamilyLinkStatus.REVOKED,
          revokedAt: new Date(),
          consentAt: null,
          consentVersion: null,
        },
      });
      if (link.consentAt) {
        await this.reassignChildConsent(tx, link.studentUserId, link.id);
      }
      return revoked;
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
    const { count } = await this.prisma.familyInvite.deleteMany({
      where: { id, studentUserId, usedAt: null },
    });
    if (count === 0) throw new NotFoundException('Invite not found');
    return { deleted: true };
  }

  private assertInviteUsable(invite: { usedAt: Date | null; expiresAt: Date }) {
    if (invite.usedAt) throw new GoneException('Invite already used');
    if (invite.expiresAt.getTime() <= Date.now()) {
      throw new GoneException('Invite expired');
    }
  }

  /** Serialises every family write for one child (invites, accept, confirm, revoke). */
  private async lockStudent(
    tx: Prisma.TransactionClient,
    studentUserId: string,
  ) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`family:${studentUserId}`}))`;
  }

  /** Only an adult can give parental consent; unknown age counts as a minor. */
  private async assertAdult(db: PreferenceReader, userId: string) {
    const pref = await db.userPreference.findUnique({
      where: { userId },
      select: { birthYear: true },
    });
    if (isMinor(pref?.birthYear ?? null)) {
      throw new ForbiddenException({
        code: 'PARENT_MUST_BE_ADULT',
        message:
          'Only an adult can link as a parent. Set your birth year and try again.',
      });
    }
  }

  private async assertParentCap(
    tx: Prisma.TransactionClient,
    studentUserId: string,
    parentUserId: string,
  ) {
    const others = await tx.familyLink.count({
      where: {
        studentUserId,
        status: FamilyLinkStatus.ACTIVE,
        parentUserId: { not: parentUserId },
      },
    });
    if (others >= MAX_ACTIVE_PARENTS) {
      throw new ConflictException('This child already has 4 parents');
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

  /**
   * After a consenting link is revoked: the child's consent moves to the
   * earliest remaining consenting ACTIVE link (its own consentAt), or is
   * cleared so the child is back in limited mode.
   */
  private async reassignChildConsent(
    tx: Prisma.TransactionClient,
    studentUserId: string,
    revokedLinkId: string,
  ) {
    const other = await tx.familyLink.findFirst({
      where: {
        studentUserId,
        id: { not: revokedLinkId },
        status: FamilyLinkStatus.ACTIVE,
        consentAt: { not: null },
      },
      orderBy: { consentAt: 'asc' },
      select: { parentUserId: true, consentAt: true },
    });
    await tx.user.update({
      where: { id: studentUserId },
      data: {
        parentalConsentAt: other?.consentAt ?? null,
        parentalConsentByUserId: other?.parentUserId ?? null,
      },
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
      const en = parent?.displayName ?? 'A parent';
      const ml = parent?.displayName ?? 'ഒരു രക്ഷിതാവ്';
      // Both languages are stored; the push goes out in the child's language.
      const params = {
        userIds: [studentUserId],
        kind: NotificationKind.GENERAL,
        title: { en: 'Family', ml: 'കുടുംബം' },
        body: {
          en: `${en} joined your family on Sargow`,
          ml: `${ml} നിങ്ങളുടെ കുടുംബത്തിൽ ചേർന്നു`,
        },
        relatedEntityType: 'FamilyLink',
      };
      // Quiet hours: the in-app row only, no push.
      if (isQuietHour(this.clock())) {
        await this.notifications.createNotificationRows(this.prisma, params);
        return;
      }
      await this.notifications.notifyUsers(params);
    } catch (e) {
      this.logger.warn(`Family join notification failed: ${String(e)}`);
    }
  }
}
