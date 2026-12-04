import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PaymentPurpose } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { GrowthService } from '../growth/growth.service';
import { RazorpayClient } from '../payments/razorpay.client';

@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly razorpay: RazorpayClient,
    private readonly growth: GrowthService,
  ) {}

  /** `purchasable` is false when no payment can be taken, so clients can say so up front. */
  async listPlans() {
    const plans = await this.prisma.subscriptionPlan.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
    const purchasable = this.razorpay.canCharge();
    return plans.map((plan) => ({ ...plan, purchasable }));
  }

  /** The running subscription, or an auto-pay mandate still waiting for its first charge. */
  async getMine(userId: string) {
    const active = await this.prisma.subscription.findFirst({
      where: {
        userId,
        status: { in: ['ACTIVE', 'TRIAL', 'PAST_DUE'] },
        endsAt: { gt: new Date() },
      },
      include: { plan: true },
      orderBy: { endsAt: 'desc' },
    });
    if (active) return active;
    return this.prisma.subscription.findFirst({
      where: { userId, status: 'PENDING', mode: 'AUTOPAY', autoRenew: true },
      include: { plan: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Learner stops auto-pay. Paid time is kept; a mandate that was never
   * charged is simply cancelled.
   */
  async cancelAutopay(userId: string) {
    const sub = await this.prisma.subscription.findFirst({
      where: {
        userId,
        mode: 'AUTOPAY',
        autoRenew: true,
        status: { in: ['PENDING', 'ACTIVE', 'PAST_DUE'] },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!sub) throw new NotFoundException('No auto-pay to stop');
    const pending = sub.status === 'PENDING';
    if (sub.providerSubscriptionId) {
      await this.razorpay.cancelSubscription(
        sub.providerSubscriptionId,
        !pending,
      );
    }
    return this.prisma.subscription.update({
      where: { id: sub.id },
      data: {
        autoRenew: false,
        cancelledAt: new Date(),
        ...(pending ? { status: 'CANCELLED' } : {}),
      },
      include: { plan: true },
    });
  }

  async createCheckout(
    userId: string,
    planCode: string,
    couponCode?: string,
    mode: 'ONE_TIME' | 'AUTOPAY' = 'ONE_TIME',
  ) {
    const plan = await this.prisma.subscriptionPlan.findFirst({
      where: { code: planCode, isActive: true },
    });
    if (!plan) throw new NotFoundException('Plan not found');
    if (mode === 'AUTOPAY') return this.createAutopay(userId, plan, couponCode);

    let amountInPaise = plan.priceInPaise;
    let couponMeta: {
      couponId?: string;
      couponCode?: string;
      discountInPaise?: number;
    } = {};

    if (couponCode?.trim()) {
      const quote = await this.growth.quoteCoupon({
        code: couponCode,
        userId,
        amountInPaise: plan.priceInPaise,
        planCode: plan.code,
      });
      amountInPaise = quote.payableInPaise;
      couponMeta = {
        couponId: quote.couponId,
        couponCode: quote.code,
        discountInPaise: quote.discountInPaise,
      };
    }

    const order = await this.razorpay.createOrder({
      amountInPaise,
      currency: plan.currency,
      receipt: `sub-${plan.code}`.slice(0, 40),
      notes: {
        purpose: PaymentPurpose.SUBSCRIPTION,
        planCode: plan.code,
        userId,
        ...(couponMeta.couponCode ? { couponCode: couponMeta.couponCode } : {}),
      },
    });

    const payment = await this.prisma.payment.create({
      data: {
        userId,
        purpose: PaymentPurpose.SUBSCRIPTION,
        provider: 'razorpay',
        providerOrderId: order.id,
        amountInPaise,
        currency: plan.currency,
        status: 'CREATED',
        metadata: {
          planCode: plan.code,
          planId: plan.id,
          listPriceInPaise: plan.priceInPaise,
          stub: order.stub ?? false,
          createdBy: userId,
          ...couponMeta,
        },
      },
    });

    return {
      paymentId: payment.id,
      providerOrderId: order.id,
      amountInPaise,
      currency: plan.currency,
      keyId: this.razorpay.getKeyId(),
      plan,
      provider: 'razorpay',
      stub: order.stub ?? false,
      coupon: couponMeta.couponCode
        ? {
            code: couponMeta.couponCode,
            discountInPaise: couponMeta.discountInPaise,
          }
        : null,
    };
  }

  /**
   * Auto-pay: a Razorpay subscription (UPI Autopay or card mandate) on the
   * plan's synced Razorpay plan. Access starts when the first charge arrives
   * by webhook (subscription.charged), never from the client.
   */
  private async createAutopay(
    userId: string,
    plan: {
      id: string;
      code: string;
      priceInPaise: number;
      currency: string;
      allowAutopay: boolean;
      razorpayPlanId: string | null;
      interval: string;
    },
    couponCode?: string,
  ) {
    if (couponCode?.trim())
      throw new BadRequestException('Coupons work with one-time payments only');
    if (!plan.allowAutopay)
      throw new BadRequestException('Auto-pay is not offered for this plan');
    if (!plan.razorpayPlanId)
      throw new BadRequestException(
        'Auto-pay is not ready for this plan yet; pay once instead',
      );
    const running = await this.prisma.subscription.findFirst({
      where: {
        userId,
        mode: 'AUTOPAY',
        status: { in: ['PENDING', 'ACTIVE', 'PAST_DUE'] },
        autoRenew: true,
      },
    });
    if (running)
      throw new ConflictException('You already have auto-pay set up');
    // Razorpay needs a cycle count: about five years of renewals.
    const totalCount =
      plan.interval === 'year' ? 5 : plan.interval === 'quarter' ? 20 : 60;
    const rp = await this.razorpay.createSubscription({
      planId: plan.razorpayPlanId,
      totalCount,
      notes: { userId, planId: plan.id, planCode: plan.code },
    });
    const now = new Date();
    const sub = await this.prisma.subscription.create({
      data: {
        userId,
        planId: plan.id,
        status: 'PENDING',
        mode: 'AUTOPAY',
        autoRenew: true,
        startsAt: now,
        endsAt: now,
        providerSubscriptionId: rp.id,
      },
    });
    return {
      mode: 'AUTOPAY' as const,
      subscriptionId: sub.id,
      providerSubscriptionId: rp.id,
      shortUrl: rp.short_url,
      amountInPaise: plan.priceInPaise,
      currency: plan.currency,
      keyId: this.razorpay.getKeyId(),
      provider: 'razorpay',
      stub: rp.stub ?? false,
    };
  }
}
