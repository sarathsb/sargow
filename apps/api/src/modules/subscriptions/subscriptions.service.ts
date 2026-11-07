import { Injectable, NotFoundException } from '@nestjs/common';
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

  listPlans() {
    return this.prisma.subscriptionPlan.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
  }

  async getMine(userId: string) {
    return this.prisma.subscription.findFirst({
      where: {
        userId,
        status: { in: ['ACTIVE', 'TRIAL', 'PAST_DUE'] },
        endsAt: { gt: new Date() },
      },
      include: { plan: true },
      orderBy: { endsAt: 'desc' },
    });
  }

  async createCheckout(
    userId: string,
    planCode: string,
    couponCode?: string,
  ) {
    const plan = await this.prisma.subscriptionPlan.findFirst({
      where: { code: planCode, isActive: true },
    });
    if (!plan) throw new NotFoundException('Plan not found');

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
        ...(couponMeta.couponCode
          ? { couponCode: couponMeta.couponCode }
          : {}),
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
}
