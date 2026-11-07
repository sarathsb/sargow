import { Injectable } from '@nestjs/common';
import { SubscriptionStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';

/**
 * Server-side premium entitlement checks.
 * Flutter must never be the sole authority for premium access.
 */
@Injectable()
export class EntitlementsService {
  constructor(private readonly prisma: PrismaService) {}

  async hasPremiumAccess(userId: string) {
    const now = new Date();
    const sub = await this.prisma.subscription.findFirst({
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
    });
    return Boolean(sub);
  }

  async getActiveSubscription(userId: string) {
    return this.prisma.subscription.findFirst({
      where: {
        userId,
        status: {
          in: [
            SubscriptionStatus.ACTIVE,
            SubscriptionStatus.TRIAL,
            SubscriptionStatus.PAST_DUE,
          ],
        },
        endsAt: { gt: new Date() },
      },
      include: { plan: true },
      orderBy: { endsAt: 'desc' },
    });
  }
}
