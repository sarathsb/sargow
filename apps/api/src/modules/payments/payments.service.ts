import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  FeeAssignmentStatus,
  FeeInstallmentStatus,
  FeeRefundStatus,
  PaymentPurpose,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../prisma/prisma.module';
import { assignReceiptNumberTx, BillingService } from './billing.service';
import { RazorpayClient } from './razorpay.client';
import { confirmLiveBookingPaymentTx } from '../live-classes/live-support';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly razorpay: RazorpayClient,
    // Optional so the existing unit specs can build the service without it.
    @Optional() private readonly billing?: BillingService,
  ) {}

  async createFeeCheckout(params: {
    organizationId: string;
    installmentId: string;
    actorUserId: string;
    idempotencyKey?: string;
  }) {
    if (params.idempotencyKey) {
      const existing = await this.prisma.payment.findUnique({
        where: { idempotencyKey: params.idempotencyKey },
      });
      if (existing) {
        return this.toCheckoutPayload(existing);
      }
    }

    const installment = await this.prisma.feeInstallment.findFirst({
      where: {
        id: params.installmentId,
        organizationId: params.organizationId,
      },
      include: {
        assignment: {
          include: {
            studentProfile: true,
          },
        },
      },
    });
    if (!installment) throw new NotFoundException('Installment not found');
    if (
      installment.status === FeeInstallmentStatus.PAID ||
      installment.status === FeeInstallmentStatus.CANCELLED ||
      installment.status === FeeInstallmentStatus.WAIVED
    ) {
      throw new BadRequestException('Installment is not payable');
    }

    // Serialize open-checkout creation per installment to avoid duplicate CREATED rows.
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        SELECT id FROM fee_installments
        WHERE id = ${installment.id}::uuid
        FOR UPDATE
      `;

      const openCheckout = await tx.payment.findFirst({
        where: {
          feeInstallmentId: installment.id,
          status: { in: [PaymentStatus.CREATED, PaymentStatus.PENDING] },
        },
        orderBy: { createdAt: 'desc' },
      });
      if (openCheckout) {
        return this.toCheckoutPayload(openCheckout);
      }

      const remaining =
        installment.amountInPaise - installment.paidAmountInPaise;
      if (remaining <= 0) {
        throw new BadRequestException('Installment has no outstanding balance');
      }

      const order = await this.razorpay.createOrder({
        amountInPaise: remaining,
        currency: installment.assignment.currency,
        receipt: `fee_${installment.id.slice(0, 8)}`,
        notes: {
          organizationId: params.organizationId,
          installmentId: installment.id,
          purpose: PaymentPurpose.INSTITUTE_FEE,
        },
      });

      const payment = await tx.payment.create({
        data: {
          userId: installment.assignment.studentProfile.userId,
          purpose: PaymentPurpose.INSTITUTE_FEE,
          organizationId: params.organizationId,
          studentProfileId: installment.assignment.studentProfileId,
          feeInstallmentId: installment.id,
          provider: 'razorpay',
          providerOrderId: order.id,
          amountInPaise: remaining,
          currency: installment.assignment.currency,
          status: PaymentStatus.CREATED,
          idempotencyKey: params.idempotencyKey,
          metadata: {
            createdBy: params.actorUserId,
            stub: order.stub ?? false,
          },
        },
      });

      return this.toCheckoutPayload(payment);
    });
  }

  /**
   * Client payment verification — ownership is never trusted from Flutter IDs alone.
   * Allowed actors:
   * - payment.userId (subscriber / student user)
   * - checkout creator (metadata.createdBy)
   * - linked parent of studentProfileId
   * - active org staff membership on payment.organizationId
   * - platform SUPER_ADMIN / ADMIN
   */
  async assertCanAccessPayment(params: {
    payment: {
      userId: string;
      organizationId: string | null;
      studentProfileId: string | null;
      metadata: Prisma.JsonValue;
    };
    actorUserId: string;
    actorRoles?: string[];
  }) {
    const { payment, actorUserId } = params;
    if (payment.userId === actorUserId) return;

    const isPlatformAdmin = (params.actorRoles ?? []).some((r) =>
      ['SUPER_ADMIN', 'ADMIN'].includes(r),
    );
    if (isPlatformAdmin) return;

    const meta =
      payment.metadata &&
      typeof payment.metadata === 'object' &&
      !Array.isArray(payment.metadata)
        ? (payment.metadata as Record<string, unknown>)
        : {};
    if (meta.createdBy === actorUserId) return;

    if (payment.studentProfileId) {
      const link = await this.prisma.parentStudentLink.findFirst({
        where: {
          parentUserId: actorUserId,
          studentProfileId: payment.studentProfileId,
          status: 'ACTIVE',
        },
        select: { id: true },
      });
      if (link) return;
    }

    if (payment.organizationId) {
      const membership = await this.prisma.organizationMembership.findFirst({
        where: {
          organizationId: payment.organizationId,
          userId: actorUserId,
          status: 'ACTIVE',
          role: {
            in: ['OWNER', 'ADMIN', 'STAFF', 'TEACHER'],
          },
        },
        select: { id: true },
      });
      if (membership) return;
    }

    throw new ForbiddenException('Payment does not belong to this user');
  }

  async verifyClientPayment(params: {
    paymentId: string;
    providerPaymentId: string;
    providerSignature: string;
    actorUserId: string;
    actorRoles?: string[];
  }) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: params.paymentId },
    });
    // Uniform not-found avoids payment UUID oracle across users.
    if (!payment) throw new NotFoundException('Payment not found');

    await this.assertCanAccessPayment({
      payment,
      actorUserId: params.actorUserId,
      actorRoles: params.actorRoles,
    });

    if (payment.status === PaymentStatus.SUCCESS) {
      return { payment, alreadyProcessed: true };
    }
    if (!payment.providerOrderId) {
      throw new BadRequestException('Payment has no provider order');
    }

    const ok = this.razorpay.verifyPaymentSignature({
      orderId: payment.providerOrderId,
      paymentId: params.providerPaymentId,
      signature: params.providerSignature,
    });
    if (!ok) throw new BadRequestException('Invalid payment signature');

    const updated = await this.markPaymentSuccess({
      paymentId: payment.id,
      providerPaymentId: params.providerPaymentId,
      eventType: 'payment.verified',
      providerEventId: `verify_${params.providerPaymentId}`,
      payload: {
        paymentId: params.paymentId,
        providerPaymentId: params.providerPaymentId,
        // Do not persist client signature material beyond verification.
      },
    });
    return { payment: updated, alreadyProcessed: false };
  }

  async handleWebhook(rawBody: string, signature: string | undefined) {
    if (!this.razorpay.verifyWebhookSignature(rawBody, signature)) {
      throw new BadRequestException('Invalid webhook signature');
    }

    const event = JSON.parse(rawBody) as {
      event?: string;
      id?: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            order_id?: string;
            status?: string;
            amount?: number;
          };
        };
      };
    };

    const providerEventId = event.id ?? null;
    if (providerEventId) {
      const seen = await this.prisma.paymentTransaction.findUnique({
        where: { providerEventId },
      });
      if (seen) {
        return { ok: true, duplicate: true };
      }
    }

    // Auto-pay, refund and failed-payment events.
    const billingResult = await this.billing?.handleEvent(event);
    if (billingResult) return billingResult;

    const entity = event.payload?.payment?.entity;
    if (!entity?.order_id || !entity.id) {
      return { ok: true, ignored: true };
    }

    // Only captured payments grant entitlements — authorized is not settlement.
    if (entity.status !== 'captured') {
      return { ok: true, ignored: true, reason: 'status_not_captured' };
    }

    const payment = await this.prisma.payment.findFirst({
      where: { providerOrderId: entity.order_id },
    });
    if (!payment) {
      return { ok: true, ignored: true };
    }

    if (
      typeof entity.amount === 'number' &&
      entity.amount !== payment.amountInPaise
    ) {
      throw new BadRequestException(
        'Webhook amount does not match payment amount',
      );
    }

    await this.markPaymentSuccess({
      paymentId: payment.id,
      providerPaymentId: entity.id,
      eventType: event.event ?? 'payment.captured',
      providerEventId: providerEventId ?? `wh_${entity.id}`,
      payload: event,
    });

    return { ok: true, duplicate: false };
  }

  async recordManualPayment(params: {
    organizationId: string;
    installmentId: string;
    amountInPaise: number;
    method: string;
    referenceNumber?: string;
    remarks?: string;
    actorUserId: string;
    paidAt?: Date;
  }) {
    const installment = await this.prisma.feeInstallment.findFirst({
      where: {
        id: params.installmentId,
        organizationId: params.organizationId,
      },
      include: { assignment: true },
    });
    if (!installment) throw new NotFoundException('Installment not found');

    const remaining = installment.amountInPaise - installment.paidAmountInPaise;
    if (params.amountInPaise <= 0 || params.amountInPaise > remaining) {
      throw new BadRequestException('Invalid payment amount');
    }

    const payment = await this.prisma.payment.create({
      data: {
        userId: (
          await this.prisma.studentProfile.findUniqueOrThrow({
            where: { id: installment.assignment.studentProfileId },
          })
        ).userId,
        purpose: PaymentPurpose.INSTITUTE_FEE,
        organizationId: params.organizationId,
        studentProfileId: installment.assignment.studentProfileId,
        feeInstallmentId: installment.id,
        provider: 'manual',
        amountInPaise: params.amountInPaise,
        currency: installment.assignment.currency,
        status: PaymentStatus.SUCCESS,
        method: params.method,
        referenceNumber: params.referenceNumber,
        remarks: params.remarks,
        recordedByUserId: params.actorUserId,
        paidAt: params.paidAt ?? new Date(),
        metadata: { source: 'manual' },
      },
    });

    await this.applySuccessfulFeePayment(payment.id);
    return this.prisma.payment.findUniqueOrThrow({
      where: { id: payment.id },
      include: { receipts: true },
    });
  }

  async listReceipts(organizationId: string, studentProfileId?: string) {
    return this.prisma.feeReceipt.findMany({
      where: {
        organizationId,
        ...(studentProfileId ? { payment: { studentProfileId } } : {}),
      },
      include: {
        payment: {
          select: {
            id: true,
            method: true,
            status: true,
            paidAt: true,
            studentProfileId: true,
          },
        },
        installment: {
          select: {
            id: true,
            sequence: true,
            label: true,
            dueDate: true,
          },
        },
      },
      orderBy: { issuedAt: 'desc' },
      take: 200,
    });
  }

  async createRefund(params: {
    organizationId: string;
    paymentId: string;
    amountInPaise: number;
    reason?: string;
    actorUserId: string;
  }) {
    const payment = await this.prisma.payment.findFirst({
      where: {
        id: params.paymentId,
        organizationId: params.organizationId,
        purpose: PaymentPurpose.INSTITUTE_FEE,
        status: PaymentStatus.SUCCESS,
      },
      include: { refunds: true },
    });
    if (!payment) throw new NotFoundException('Payment not found');

    const refunded = payment.refunds
      .filter((r) => r.status !== FeeRefundStatus.FAILED)
      .reduce((s, r) => s + r.amountInPaise, 0);
    const remaining = payment.amountInPaise - refunded;
    if (params.amountInPaise <= 0 || params.amountInPaise > remaining) {
      throw new BadRequestException('Invalid refund amount');
    }

    let providerRefundId = `manual_${randomUUID().slice(0, 12)}`;
    if (payment.providerPaymentId && payment.method !== 'CASH') {
      const providerRefund = await this.razorpay.createRefund({
        providerPaymentId: payment.providerPaymentId,
        amountInPaise: params.amountInPaise,
        notes: {
          organizationId: params.organizationId,
          paymentId: payment.id,
          reason: params.reason ?? '',
        },
      });
      providerRefundId = providerRefund.id;
    }

    return this.prisma.$transaction(async (tx) => {
      const refund = await tx.feeRefund.create({
        data: {
          organizationId: params.organizationId,
          paymentId: payment.id,
          amountInPaise: params.amountInPaise,
          reason: params.reason,
          status: FeeRefundStatus.SUCCESS,
          createdByUserId: params.actorUserId,
          processedAt: new Date(),
          providerRefundId,
        },
      });

      if (payment.feeInstallmentId) {
        const installment = await tx.feeInstallment.findUniqueOrThrow({
          where: { id: payment.feeInstallmentId },
        });
        const paid = Math.max(
          0,
          installment.paidAmountInPaise - params.amountInPaise,
        );
        const dueOverdue =
          installment.dueDate < new Date() && paid < installment.amountInPaise;
        await tx.feeInstallment.update({
          where: { id: installment.id },
          data: {
            paidAmountInPaise: paid,
            status:
              paid <= 0
                ? dueOverdue
                  ? FeeInstallmentStatus.OVERDUE
                  : FeeInstallmentStatus.PENDING
                : paid < installment.amountInPaise
                  ? dueOverdue
                    ? FeeInstallmentStatus.OVERDUE
                    : FeeInstallmentStatus.PARTIALLY_PAID
                  : FeeInstallmentStatus.PAID,
          },
        });

        const assignment = await tx.feeAssignment.findUniqueOrThrow({
          where: { id: installment.feeAssignmentId },
        });
        const assignmentPaid = Math.max(
          0,
          assignment.paidAmountInPaise - params.amountInPaise,
        );
        await tx.feeAssignment.update({
          where: { id: assignment.id },
          data: {
            paidAmountInPaise: assignmentPaid,
            status:
              assignmentPaid <= 0
                ? FeeAssignmentStatus.PENDING
                : assignmentPaid < assignment.netAmountInPaise
                  ? FeeAssignmentStatus.PARTIALLY_PAID
                  : FeeAssignmentStatus.PAID,
          },
        });
      }

      return refund;
    });
  }

  /** Ops reconciliation snapshot for payments (Phase 3). */
  async reconcile(params?: { organizationId?: string; limit?: number }) {
    const limit = Math.min(params?.limit ?? 100, 500);
    const stuck = await this.prisma.payment.findMany({
      where: {
        status: { in: [PaymentStatus.CREATED, PaymentStatus.PENDING] },
        createdAt: { lt: new Date(Date.now() - 60 * 60 * 1000) },
        ...(params?.organizationId
          ? { organizationId: params.organizationId }
          : {}),
      },
      orderBy: { createdAt: 'asc' },
      take: limit,
      select: {
        id: true,
        purpose: true,
        status: true,
        amountInPaise: true,
        providerOrderId: true,
        organizationId: true,
        userId: true,
        createdAt: true,
      },
    });
    const recentSuccess = await this.prisma.payment.count({
      where: {
        status: PaymentStatus.SUCCESS,
        paidAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
        ...(params?.organizationId
          ? { organizationId: params.organizationId }
          : {}),
      },
    });
    const recentFailed = await this.prisma.payment.count({
      where: {
        status: PaymentStatus.FAILED,
        updatedAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
        ...(params?.organizationId
          ? { organizationId: params.organizationId }
          : {}),
      },
    });
    return {
      generatedAt: new Date().toISOString(),
      providerConfigured: this.razorpay.isConfigured(),
      counts: {
        stuckOpenOlderThan1h: stuck.length,
        successLast24h: recentSuccess,
        failedLast24h: recentFailed,
      },
      stuckOpen: stuck,
    };
  }

  private async markPaymentSuccess(params: {
    paymentId: string;
    providerPaymentId: string;
    eventType: string;
    providerEventId: string;
    payload: unknown;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const existingEvent = await tx.paymentTransaction.findUnique({
        where: { providerEventId: params.providerEventId },
      });
      if (existingEvent) {
        return tx.payment.findUniqueOrThrow({
          where: { id: params.paymentId },
        });
      }

      const payment = await tx.payment.findUniqueOrThrow({
        where: { id: params.paymentId },
      });
      if (payment.status === PaymentStatus.SUCCESS) {
        await tx.paymentTransaction.create({
          data: {
            paymentId: payment.id,
            eventType: params.eventType,
            providerEventId: params.providerEventId,
            payload: params.payload as Prisma.InputJsonValue,
          },
        });
        return payment;
      }

      // Claim once — prevents double ledger apply. FAILED is claimable because
      // Razorpay lets the customer retry on the same order after a failed attempt.
      const claimed = await tx.payment.updateMany({
        where: {
          id: payment.id,
          status: {
            in: [
              PaymentStatus.CREATED,
              PaymentStatus.PENDING,
              PaymentStatus.FAILED,
            ],
          },
        },
        data: {
          status: PaymentStatus.SUCCESS,
          providerPaymentId: params.providerPaymentId,
          paidAt: new Date(),
        },
      });
      if (claimed.count === 0) {
        return tx.payment.findUniqueOrThrow({ where: { id: payment.id } });
      }

      const updated = await tx.payment.findUniqueOrThrow({
        where: { id: payment.id },
      });
      if (updated.purpose !== PaymentPurpose.INSTITUTE_FEE) {
        await assignReceiptNumberTx(
          tx,
          updated.id,
          updated.paidAt ?? new Date(),
        );
      }

      await tx.paymentTransaction.create({
        data: {
          paymentId: payment.id,
          eventType: params.eventType,
          providerEventId: params.providerEventId,
          payload: params.payload as Prisma.InputJsonValue,
        },
      });

      if (
        updated.purpose === PaymentPurpose.INSTITUTE_FEE &&
        updated.feeInstallmentId
      ) {
        await this.applySuccessfulFeePaymentTx(tx, updated.id);
      }

      if (updated.purpose === PaymentPurpose.LIVE_CLASS) {
        await confirmLiveBookingPaymentTx(tx, updated.id);
      }

      if (
        updated.purpose === PaymentPurpose.SUBSCRIPTION &&
        updated.metadata &&
        typeof updated.metadata === 'object'
      ) {
        const meta = updated.metadata as {
          planId?: string;
          couponId?: string;
          discountInPaise?: number;
        };
        if (meta.planId) {
          await this.activateOrExtendSubscriptionTx(tx, {
            userId: updated.userId,
            planId: meta.planId,
            paymentId: updated.id,
          });
        }
        if (meta.couponId) {
          await this.recordCouponRedemptionTx(tx, {
            couponId: meta.couponId,
            userId: updated.userId,
            paymentId: updated.id,
            discountInPaise: meta.discountInPaise ?? 0,
          });
        }
      }

      return updated;
    });
  }

  private async activateOrExtendSubscriptionTx(
    tx: Prisma.TransactionClient,
    params: { userId: string; planId: string; paymentId: string },
  ) {
    const plan = await tx.subscriptionPlan.findUnique({
      where: { id: params.planId },
    });
    if (!plan) return;

    const existing = await tx.subscription.findFirst({
      where: {
        userId: params.userId,
        status: { in: ['ACTIVE', 'TRIAL', 'PAST_DUE'] },
        endsAt: { gt: new Date() },
      },
      orderBy: { endsAt: 'desc' },
    });

    const now = new Date();
    if (existing) {
      const base = existing.endsAt > now ? existing.endsAt : now;
      const endsAt = new Date(base);
      endsAt.setDate(endsAt.getDate() + plan.durationDays);
      const sub = await tx.subscription.update({
        where: { id: existing.id },
        data: {
          planId: plan.id,
          status: 'ACTIVE',
          endsAt,
          cancelledAt: null,
        },
      });
      await tx.payment.update({
        where: { id: params.paymentId },
        data: { subscriptionId: sub.id },
      });
      return;
    }

    const startsAt = now;
    const endsAt = new Date(startsAt);
    endsAt.setDate(endsAt.getDate() + plan.durationDays);
    const sub = await tx.subscription.create({
      data: {
        userId: params.userId,
        planId: plan.id,
        status: 'ACTIVE',
        startsAt,
        endsAt,
      },
    });
    await tx.payment.update({
      where: { id: params.paymentId },
      data: { subscriptionId: sub.id },
    });
  }

  private async recordCouponRedemptionTx(
    tx: Prisma.TransactionClient,
    params: {
      couponId: string;
      userId: string;
      paymentId: string;
      discountInPaise: number;
    },
  ) {
    const existing = await tx.couponRedemption.findUnique({
      where: { paymentId: params.paymentId },
    });
    if (existing) return;

    const coupon = await tx.coupon.findUnique({
      where: { id: params.couponId },
    });
    if (!coupon || !coupon.isActive) {
      throw new BadRequestException('Coupon unavailable for redemption');
    }
    if (coupon.maxUsesPerUser != null) {
      const used = await tx.couponRedemption.count({
        where: { couponId: params.couponId, userId: params.userId },
      });
      if (used >= coupon.maxUsesPerUser) {
        throw new BadRequestException('Per-user coupon limit reached');
      }
    }

    // Atomic capacity claim — fails closed if maxUses already reached.
    const claimed = await tx.$executeRaw`
      UPDATE coupons
      SET used_count = used_count + 1
      WHERE id = ${params.couponId}::uuid
        AND (max_uses IS NULL OR used_count < max_uses)
    `;
    if (Number(claimed) === 0) {
      throw new BadRequestException('Coupon usage limit reached');
    }

    await tx.couponRedemption.create({
      data: {
        couponId: params.couponId,
        userId: params.userId,
        paymentId: params.paymentId,
        discountInPaise: params.discountInPaise,
      },
    });
  }

  private async applySuccessfulFeePayment(paymentId: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.applySuccessfulFeePaymentTx(tx, paymentId);
    });
  }

  private async applySuccessfulFeePaymentTx(
    tx: Prisma.TransactionClient,
    paymentId: string,
  ) {
    const payment = await tx.payment.findUniqueOrThrow({
      where: { id: paymentId },
    });
    if (!payment.feeInstallmentId || !payment.organizationId) return;

    const installment = await tx.feeInstallment.findUniqueOrThrow({
      where: { id: payment.feeInstallmentId },
    });

    const remaining = Math.max(
      0,
      installment.amountInPaise - installment.paidAmountInPaise,
    );
    const applied = Math.min(payment.amountInPaise, remaining);
    if (applied <= 0) return;

    const paidAmount = installment.paidAmountInPaise + applied;
    const installmentStatus =
      paidAmount >= installment.amountInPaise
        ? FeeInstallmentStatus.PAID
        : FeeInstallmentStatus.PARTIALLY_PAID;

    await tx.feeInstallment.update({
      where: { id: installment.id },
      data: {
        paidAmountInPaise: paidAmount,
        status: installmentStatus,
      },
    });

    const assignment = await tx.feeAssignment.findUniqueOrThrow({
      where: { id: installment.feeAssignmentId },
      include: { installments: true },
    });

    const assignmentPaid = assignment.paidAmountInPaise + applied;
    const allPaid = assignment.installments.every((i) =>
      i.id === installment.id
        ? installmentStatus === FeeInstallmentStatus.PAID
        : i.status === FeeInstallmentStatus.PAID ||
          i.status === FeeInstallmentStatus.WAIVED,
    );

    await tx.feeAssignment.update({
      where: { id: assignment.id },
      data: {
        paidAmountInPaise: assignmentPaid,
        status: allPaid
          ? FeeAssignmentStatus.PAID
          : assignmentPaid > 0
            ? FeeAssignmentStatus.PARTIALLY_PAID
            : FeeAssignmentStatus.PENDING,
      },
    });

    const existingReceipt = await tx.feeReceipt.findFirst({
      where: { paymentId: payment.id },
    });
    if (!existingReceipt) {
      const year = new Date().getFullYear();
      // Retry on unique receiptNumber races instead of naive count+1 only once.
      for (let attempt = 0; attempt < 5; attempt++) {
        const count = await tx.feeReceipt.count({
          where: { organizationId: payment.organizationId },
        });
        const receiptNumber = `RCP-${year}-${String(count + 1 + attempt).padStart(5, '0')}`;
        try {
          await tx.feeReceipt.create({
            data: {
              organizationId: payment.organizationId,
              feeInstallmentId: installment.id,
              paymentId: payment.id,
              receiptNumber,
              amountInPaise: applied,
              currency: payment.currency,
              method: payment.method ?? payment.provider,
              issuedByUserId: payment.recordedByUserId,
            },
          });
          break;
        } catch (err) {
          if (
            err instanceof Prisma.PrismaClientKnownRequestError &&
            err.code === 'P2002' &&
            attempt < 4
          ) {
            continue;
          }
          throw err;
        }
      }
    }
  }

  private toCheckoutPayload(payment: {
    id: string;
    amountInPaise: number;
    currency: string;
    providerOrderId: string | null;
    status: PaymentStatus;
  }) {
    return {
      paymentId: payment.id,
      amountInPaise: payment.amountInPaise,
      currency: payment.currency,
      provider: 'razorpay',
      providerOrderId: payment.providerOrderId,
      keyId: this.razorpay.getKeyId(),
      status: payment.status,
    };
  }
}
