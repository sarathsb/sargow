import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { EmailCodesService } from '../auth/email-codes.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { learnerDataDeletes } from './learner-data';

export const GRACE_DAYS = 30;
const DAY_MS = 86_400_000;
const BATCH = 100;
const LEARNER_ROLES = ['USER', 'PREMIUM_USER'];

export const removalDate = (requestedAt: Date) =>
  new Date(requestedAt.getTime() + GRACE_DAYS * DAY_MS);

const ACCOUNT_SELECT = {
  id: true,
  email: true,
  passwordHash: true,
  deletionRequestedAt: true,
  roles: { select: { role: { select: { code: true } } } },
} satisfies Prisma.UserSelect;

type Account = Prisma.UserGetPayload<{ select: typeof ACCOUNT_SELECT }>;

/**
 * Account deletion (FR-AUTH-09): a request starts a 30-day grace period, then a
 * nightly job removes personal data. The users row stays, anonymised, because
 * payments cascade from it.
 */
@Injectable()
export class AccountDeletionService {
  private readonly logger = new Logger(AccountDeletionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly codes: EmailCodesService,
    private readonly subscriptions: SubscriptionsService,
    private readonly audit: AuditService,
  ) {}

  private find(where: Prisma.UserWhereInput) {
    return this.prisma.user.findFirst({
      where: { ...where, deletedAt: null },
      select: ACCOUNT_SELECT,
    });
  }

  private emailOf(user: Account) {
    if (!user.email)
      throw new BadRequestException(
        'This account has no email address. Contact support.',
      );
    return user.email.toLowerCase();
  }

  async sendCode(userId: string) {
    const user = await this.find({ id: userId });
    if (!user) throw new NotFoundException('Account not found');
    await this.codes.send(this.emailOf(user), 'DELETE', user.id);
    return { sent: true };
  }

  async request(userId: string, proof: { password?: string; code?: string }) {
    const user = await this.find({ id: userId });
    if (!user) throw new NotFoundException('Account not found');
    if (proof.code) {
      await this.codes.consume(this.emailOf(user), 'DELETE', proof.code);
    } else if (
      !proof.password ||
      !user.passwordHash ||
      !(await bcrypt.compare(proof.password, user.passwordHash))
    ) {
      throw new UnauthorizedException('Password is not correct');
    }
    return this.schedule(user);
  }

  /** From the website. Same reply whether or not the account exists. */
  async publicCode(rawEmail: string) {
    const email = rawEmail.trim().toLowerCase();
    this.codes.assertAvailable();
    const user = await this.find({
      email: { equals: email, mode: 'insensitive' },
    });
    if (!user) return { sent: true };
    await this.codes.send(email, 'DELETE', user.id);
    return { sent: true };
  }

  async publicRequest(rawEmail: string, code: string) {
    const email = rawEmail.trim().toLowerCase();
    await this.codes.consume(email, 'DELETE', code);
    const user = await this.find({
      email: { equals: email, mode: 'insensitive' },
    });
    if (!user) throw new UnauthorizedException('Invalid or expired code');
    return this.schedule(user);
  }

  private async schedule(user: Account) {
    if (user.roles.some((r) => !LEARNER_ROLES.includes(r.role.code))) {
      throw new ForbiddenException(
        'Staff accounts are removed by an administrator.',
      );
    }
    if (user.deletionRequestedAt)
      return {
        deleteAfter: removalDate(user.deletionRequestedAt).toISOString(),
      };

    // First, so a failure leaves nothing scheduled while money is still being taken.
    try {
      await this.subscriptions.cancelAutopay(user.id);
    } catch (err) {
      if (!(err instanceof NotFoundException)) throw err;
    }

    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { deletionRequestedAt: now },
      }),
      this.prisma.userSession.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: now },
      }),
      this.prisma.deviceToken.deleteMany({ where: { userId: user.id } }),
    ]);
    await this.audit.log({
      actorId: user.id,
      action: 'ACCOUNT_DELETION_REQUESTED',
      entityType: 'User',
      entityId: user.id,
    });
    await this.tellParents(user.id);
    return { deleteAfter: removalDate(now).toISOString() };
  }

  private async tellParents(childId: string) {
    const links = await this.prisma.familyLink.findMany({
      where: { studentUserId: childId, status: 'ACTIVE' },
      select: { parentUserId: true },
    });
    if (!links.length) return;
    await this.prisma.notification.createMany({
      data: links.map((l) => ({
        userId: l.parentUserId,
        title: {
          en: 'Account deletion requested',
          ml: 'അക്കൗണ്ട് നീക്കാൻ അപേക്ഷിച്ചു',
        },
        body: {
          en: `Your child asked to delete their Sargow account. It is removed after ${GRACE_DAYS} days unless they sign in and keep it.`,
          ml: `നിങ്ങളുടെ കുട്ടി സർഗോ അക്കൗണ്ട് നീക്കാൻ അപേക്ഷിച്ചു. ${GRACE_DAYS} ദിവസത്തിനുള്ളിൽ സൈൻ ഇൻ ചെയ്ത് നിലനിർത്തിയില്ലെങ്കിൽ അത് നീക്കും.`,
        },
        sentAt: new Date(),
      })),
    });
  }

  async cancel(userId: string) {
    const out = await this.prisma.user.updateMany({
      where: { id: userId, anonymisedAt: null },
      data: { deletionRequestedAt: null },
    });
    if (out.count) {
      await this.audit.log({
        actorId: userId,
        action: 'ACCOUNT_DELETION_CANCELLED',
        entityType: 'User',
        entityId: userId,
      });
    }
    return { cancelled: true };
  }

  async purgeDue(now: Date = new Date()) {
    const cutoff = new Date(now.getTime() - GRACE_DAYS * DAY_MS);
    const due = await this.prisma.user.findMany({
      where: { anonymisedAt: null, deletionRequestedAt: { lte: cutoff } },
      select: { id: true, email: true },
      take: BATCH,
    });
    let removed = 0;
    for (const user of due) {
      try {
        if (await this.remove(user, cutoff, now)) removed += 1;
      } catch (err) {
        this.logger.error(
          `Account removal failed for ${user.id}: ${(err as Error).message}`,
        );
      }
    }
    return { removed };
  }

  private async remove(
    user: { id: string; email: string | null },
    cutoff: Date,
    now: Date,
  ) {
    const userId = user.id;
    const done = await this.prisma.$transaction(
      async (tx) => {
        // The claim: a cancel or a second instance leaves nothing to match.
        const claimed = await tx.user.updateMany({
          where: {
            id: userId,
            anonymisedAt: null,
            deletionRequestedAt: { lte: cutoff },
          },
          data: {
            email: null,
            phone: null,
            passwordHash: null,
            displayName: 'Deleted user',
            statusReason: null,
            emailVerified: false,
            phoneVerified: false,
            isActive: false,
            leaderboardHidden: true,
            deletedAt: now,
            anonymisedAt: now,
          },
        });
        if (!claimed.count) return false;
        // Child profiles this person ran go with them; the next run erases them.
        await tx.user.updateMany({
          where: { managedByUserId: userId, anonymisedAt: null },
          data: { isActive: false, deletionRequestedAt: new Date(0) },
        });
        const where = { userId };
        const ops = [
          ...learnerDataDeletes(tx, userId),
          tx.userPreference.deleteMany({ where }),
          tx.userXp.deleteMany({ where }),
          tx.userRole.deleteMany({ where }),
          tx.userSession.deleteMany({ where }),
          tx.deviceToken.deleteMany({ where }),
          tx.notification.deleteMany({ where }),
          tx.campaignDelivery.deleteMany({ where }),
          tx.otpChallenge.deleteMany({
            where: {
              OR: [
                { userId },
                ...(user.email ? [{ target: user.email.toLowerCase() }] : []),
              ],
            },
          }),
          tx.leaderboardEntry.deleteMany({ where }),
          tx.studyMaterialDownload.deleteMany({ where }),
          tx.blogComment.deleteMany({ where }),
          tx.blogLike.deleteMany({ where }),
          tx.contentReview.deleteMany({ where }),
          tx.userNote.deleteMany({ where }),
          tx.familyLink.deleteMany({
            where: {
              OR: [{ parentUserId: userId }, { studentUserId: userId }],
            },
          }),
          tx.familyInvite.deleteMany({ where: { studentUserId: userId } }),
          tx.parentStudentLink.deleteMany({ where: { parentUserId: userId } }),
          tx.analyticsEvent.updateMany({ where, data: { userId: null } }),
          tx.affiliateClick.updateMany({ where, data: { userId: null } }),
          tx.supportTicket.updateMany({
            where: { createdById: userId },
            data: { createdById: null },
          }),
          // Institute academic and fee records stay; contact details do not.
          tx.studentProfile.updateMany({
            where,
            data: {
              phone: null,
              address: null,
              photoUrl: null,
              dateOfBirth: null,
            },
          }),
          tx.staffProfile.updateMany({ where, data: { phone: null } }),
          tx.organizationMembership.updateMany({
            where,
            data: { status: 'LEFT' },
          }),
          tx.teacherProfile.updateMany({
            where,
            data: { status: 'SUSPENDED', headline: '', bio: '' },
          }),
        ];
        for (const op of ops) await op;
        return true;
      },
      { timeout: 60_000 },
    );
    if (done)
      await this.audit.log({
        action: 'ACCOUNT_REMOVED',
        entityType: 'User',
        entityId: userId,
      });
    return done;
  }
}
