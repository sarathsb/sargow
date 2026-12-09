import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AttemptStatus, Prisma, SubscriptionStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import {
  MAX_REWARDED,
  REWARD_DAYS,
  REWARD_PLAN_CODE,
  generateReferralCode,
  mayTakePart,
  normaliseCode,
  rewardEnd,
  withinRedeemWindow,
} from './referrals';

type Db = Pick<
  PrismaService,
  '$transaction' | 'referral' | 'attempt' | 'subscription' | 'subscriptionPlan'
>;

async function grantDays(
  tx: Prisma.TransactionClient,
  userId: string,
  ref: string,
) {
  const plan = await tx.subscriptionPlan.upsert({
    where: { code: REWARD_PLAN_CODE },
    update: {},
    create: {
      code: REWARD_PLAN_CODE,
      name: { en: 'Referral reward', ml: 'റഫറൽ സമ്മാനം' },
      priceInPaise: 0,
      durationDays: REWARD_DAYS,
      allowAutopay: false,
      features: {},
      // Not for sale: it only carries reward days.
      isActive: false,
    },
  });
  const now = new Date();
  const current = await tx.subscription.findFirst({
    where: {
      userId,
      status: {
        in: [
          SubscriptionStatus.ACTIVE,
          SubscriptionStatus.TRIAL,
          SubscriptionStatus.PAST_DUE,
        ],
      },
      endsAt: { gt: now },
    },
    orderBy: { endsAt: 'desc' },
    select: { endsAt: true },
  });
  await tx.subscription.create({
    data: {
      userId,
      planId: plan.id,
      status: SubscriptionStatus.ACTIVE,
      startsAt: now,
      endsAt: rewardEnd(current?.endsAt ?? null, now),
      mode: 'ONE_TIME',
      autoRenew: false,
      externalReference: `referral:${ref}`,
    },
  });
}

/**
 * Pays a friend's pending referral once they have finished a first quiz. Safe to
 * call after every submit: the claim on rewardedAt makes the payout happen at
 * most once. Callers catch, so a failure never touches a quiz result.
 */
export async function settleReferralFor(prisma: Db, refereeId: string) {
  const ref = await prisma.referral.findUnique({ where: { refereeId } });
  if (!ref || ref.rewardedAt) return false;
  const done = await prisma.attempt.findFirst({
    where: {
      userId: refereeId,
      status: { in: [AttemptStatus.SUBMITTED, AttemptStatus.AUTO_SUBMITTED] },
    },
    select: { id: true },
  });
  if (!done) return false;
  return prisma.$transaction(async (tx) => {
    const claim = await tx.referral.updateMany({
      where: { id: ref.id, rewardedAt: null },
      data: { rewardedAt: new Date() },
    });
    if (claim.count === 0) return false;
    await grantDays(tx, refereeId, ref.id);
    const rewarded = await tx.referral.count({
      where: { referrerId: ref.referrerId, rewardedAt: { not: null } },
    });
    // The friend always gets theirs; the referrer stops earning at the cap.
    if (rewarded <= MAX_REWARDED) await grantDays(tx, ref.referrerId, ref.id);
    return true;
  });
}

@Injectable()
export class ReferralsService {
  constructor(private readonly prisma: PrismaService) {}

  private async birthYearOf(userId: string) {
    const p = await this.prisma.userPreference.findUnique({
      where: { userId },
      select: { birthYear: true },
    });
    return p?.birthYear ?? null;
  }

  private async codeFor(userId: string) {
    const have = await this.prisma.referralCode.findUnique({
      where: { userId },
    });
    if (have) return have.code;
    for (let tries = 0; tries < 5; tries += 1) {
      try {
        const made = await this.prisma.referralCode.create({
          data: { userId, code: generateReferralCode() },
        });
        return made.code;
      } catch (error) {
        if (!(
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ))
          throw error;
        // Either the code was taken or two requests raced: read again.
        const again = await this.prisma.referralCode.findUnique({
          where: { userId },
        });
        if (again) return again.code;
      }
    }
    throw new ConflictException('Could not make a code, try again');
  }

  async mine(userId: string) {
    const eligible = mayTakePart(await this.birthYearOf(userId));
    const [referred, made] = await Promise.all([
      this.prisma.referral.findUnique({ where: { refereeId: userId } }),
      this.prisma.referral.findMany({ where: { referrerId: userId } }),
    ]);
    // Pay anything that became due since the last look.
    for (const r of made) {
      if (!r.rewardedAt)
        await settleReferralFor(this.prisma, r.refereeId).catch(
          () => undefined,
        );
    }
    const fresh = await this.prisma.referral.findMany({
      where: { referrerId: userId },
    });
    const rewarded = fresh.filter((r) => r.rewardedAt).length;
    return {
      eligible,
      code: eligible ? await this.codeFor(userId) : null,
      rewardDays: REWARD_DAYS,
      maxRewarded: MAX_REWARDED,
      invited: fresh.length,
      rewarded,
      earnedDays: Math.min(rewarded, MAX_REWARDED) * REWARD_DAYS,
      referredBy: !!referred,
      referredRewarded: !!referred?.rewardedAt,
    };
  }

  async redeem(userId: string, rawCode: string) {
    const code = normaliseCode(rawCode);
    if (!mayTakePart(await this.birthYearOf(userId))) {
      throw new ForbiddenException({
        code: 'REFERRAL_ADULTS_ONLY',
        message: 'Referral rewards are for adults. Ask a parent to join.',
      });
    }
    const me = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { createdAt: true },
    });
    if (!me || !withinRedeemWindow(me.createdAt)) {
      throw new BadRequestException({
        code: 'REFERRAL_TOO_LATE',
        message: 'Codes can only be used in your first two weeks',
      });
    }
    const owner = await this.prisma.referralCode.findUnique({
      where: { code },
    });
    if (!owner) {
      throw new NotFoundException({
        code: 'REFERRAL_CODE_UNKNOWN',
        message: 'That code does not exist',
      });
    }
    if (owner.userId === userId) {
      throw new BadRequestException({
        code: 'REFERRAL_OWN_CODE',
        message: 'You cannot use your own code',
      });
    }
    if (!mayTakePart(await this.birthYearOf(owner.userId))) {
      throw new NotFoundException({
        code: 'REFERRAL_CODE_UNKNOWN',
        message: 'That code does not exist',
      });
    }
    try {
      await this.prisma.referral.create({
        data: { referrerId: owner.userId, refereeId: userId, code },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException({
          code: 'REFERRAL_ALREADY_USED',
          message: 'You have already used a referral code',
        });
      }
      throw error;
    }
    // A friend who already finished a quiz is paid straight away.
    await settleReferralFor(this.prisma, userId).catch(() => undefined);
    return this.mine(userId);
  }
}
