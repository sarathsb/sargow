import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PaymentPurpose, PaymentStatus, Prisma } from '@prisma/client';
import { parseSort } from '../../common/dto/list-query';
import { pageMeta, paginate } from '../../common/dto/pagination.dto';
import { pickLocalized } from '../../common/localized';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { istDayStart } from '../admin/metrics-days';
import {
  type CancelSubscriptionDto,
  type ExtendSubscriptionDto,
  type PaymentListQueryDto,
  PLAN_FEATURES,
  PLAN_INTERVALS,
  type RefundDto,
  type SavePlanDto,
  type SubscriptionListQueryDto,
} from './billing.dto';
import { RazorpayClient, RefundRefusedException } from './razorpay.client';
import { formatReceiptNumber, receiptPdf } from './receipt-pdf';

export type Caller = {
  id: string;
  roles?: string[];
  permissions?: string[];
  ip?: string;
};
type Tx = Prisma.TransactionClient;

const inr = (paise: number) =>
  `Rs. ${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
const can = (c: Caller, p: string) =>
  Boolean(c.roles?.includes('SUPER_ADMIN') || c.permissions?.includes(p));

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

type RefundRow = {
  id: string;
  amountInPaise: number;
  status: string;
  providerRefundId: string | null;
};

/**
 * What a new refund may do, given the payment's refunds so far. Call it with
 * the payment row locked. An unconfirmed refund (saved, but Razorpay's answer
 * never arrived) must be finished first: the same amount resumes it under the
 * same idempotency key, any other amount is refused.
 */
export function planRefund<T extends RefundRow>(
  paidInPaise: number,
  refunds: T[],
  amountInPaise: number,
): { resume: T | null } {
  const open = refunds.find(
    (r) => r.status === 'PENDING' && !r.providerRefundId,
  );
  if (open) {
    if (open.amountInPaise === amountInPaise) return { resume: open };
    throw new ConflictException(
      `A refund of ${inr(open.amountInPaise)} is not confirmed yet. Refund that same amount again to finish it first.`,
    );
  }
  const left =
    paidInPaise -
    refunds
      .filter((r) => r.status !== 'FAILED')
      .reduce((t, r) => t + r.amountInPaise, 0);
  if (amountInPaise <= 0 || amountInPaise > left)
    throw new BadRequestException(`At most ${inr(left)} can still be refunded`);
  return { resume: null };
}

export const lockPaymentTx = (tx: Tx, id: string) =>
  tx.$executeRaw`SELECT id FROM payments WHERE id = ${id}::uuid FOR UPDATE`;

/** Gives a platform payment its receipt number, once, from receipt_number_seq. */
export async function assignReceiptNumberTx(
  tx: Tx,
  paymentId: string,
  paidAt: Date,
) {
  const [row] = await tx.$queryRaw<
    Array<{ n: bigint }>
  >`SELECT nextval('receipt_number_seq') AS n`;
  const istYear = new Date(paidAt.getTime() + 330 * 60_000).getUTCFullYear();
  await tx.payment.updateMany({
    where: { id: paymentId, receiptNumber: null },
    data: { receiptNumber: formatReceiptNumber(istYear, row.n) },
  });
}

/**
 * Platform billing for staff: plans (synced to Razorpay for auto-pay),
 * transactions, refunds, subscriptions and receipts. Also handles the
 * auto-pay and refund webhooks.
 */
@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly razorpay: RazorpayClient,
  ) {}

  private need(caller: Caller, p: string) {
    if (!can(caller, p)) throw new ForbiddenException(`You need ${p}`);
  }

  private log(
    caller: Caller,
    action: string,
    entityType: string,
    entityId: string,
    before: unknown,
    after: unknown,
  ) {
    return this.audit.log({
      actorId: caller.id,
      action,
      entityType,
      entityId,
      before,
      after,
      ipAddress: caller.ip,
    });
  }

  // ── Plans ────────────────────────────────────────────────────────────────
  async listPlans(caller: Caller) {
    this.need(caller, 'subscription.read');
    const plans = await this.prisma.subscriptionPlan.findMany({
      orderBy: [{ sortOrder: 'asc' }, { priceInPaise: 'asc' }],
      include: { _count: { select: { subscriptions: true } } },
    });
    const active = await this.prisma.subscription.groupBy({
      by: ['planId'],
      where: {
        status: { in: ['ACTIVE', 'PAST_DUE'] },
        endsAt: { gt: new Date() },
      },
      _count: { _all: true },
    });
    return plans.map((p) => ({
      ...p,
      activeSubscribers:
        active.find((a) => a.planId === p.id)?._count._all ?? 0,
    }));
  }

  private planData(dto: SavePlanDto) {
    if (dto.features) {
      const bad = Object.keys(dto.features).filter(
        (k) => !(PLAN_FEATURES as readonly string[]).includes(k),
      );
      if (bad.length)
        throw new BadRequestException(`Unknown features: ${bad.join(', ')}`);
    }
    return Object.fromEntries(
      Object.entries({
        code: dto.code,
        name: dto.name,
        description:
          dto.description === null ? Prisma.JsonNull : dto.description,
        priceInPaise: dto.priceInPaise,
        interval: dto.interval,
        durationDays:
          dto.durationDays ??
          (dto.interval ? PLAN_INTERVALS[dto.interval] : undefined),
        features: dto.features,
        allowAutopay: dto.allowAutopay,
        isActive: dto.isActive,
        sortOrder: dto.sortOrder,
      }).filter(([, v]) => v !== undefined),
    );
  }

  async createPlan(dto: SavePlanDto, caller: Caller) {
    this.need(caller, 'plan.manage');
    if (!dto.code || !dto.name || !dto.priceInPaise)
      throw new BadRequestException('Code, name and price are required');
    try {
      const plan = await this.prisma.subscriptionPlan.create({
        data: {
          features: {},
          durationDays: PLAN_INTERVALS[dto.interval ?? 'month'],
          ...this.planData(dto),
        } as Prisma.SubscriptionPlanCreateInput,
      });
      await this.log(
        caller,
        'PLAN_CREATED',
        'SubscriptionPlan',
        plan.id,
        undefined,
        plan,
      );
      return plan;
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      )
        throw new ConflictException('That code is already used');
      throw e;
    }
  }

  /**
   * A new price or period no longer matches the Razorpay plan, so the link is
   * cleared and must be synced again before auto-pay is offered. Existing
   * auto-pay learners keep the price they signed up for.
   */
  async updatePlan(id: string, dto: SavePlanDto, caller: Caller) {
    this.need(caller, 'plan.manage');
    const before = await this.prisma.subscriptionPlan.findUnique({
      where: { id },
    });
    if (!before) throw new NotFoundException('Plan not found');
    if (dto.code && dto.code !== before.code)
      throw new BadRequestException(
        "A plan's code can't change; create a new plan",
      );
    const data: Record<string, unknown> = this.planData(dto);
    const billingChanged =
      (dto.priceInPaise !== undefined &&
        dto.priceInPaise !== before.priceInPaise) ||
      (dto.interval !== undefined && dto.interval !== before.interval);
    if (billingChanged) data.razorpayPlanId = null;
    const after = await this.prisma.subscriptionPlan.update({
      where: { id },
      data,
    });
    await this.log(
      caller,
      'PLAN_UPDATED',
      'SubscriptionPlan',
      id,
      before,
      after,
    );
    return after;
  }

  async syncPlan(id: string, caller: Caller) {
    this.need(caller, 'plan.manage');
    const plan = await this.prisma.subscriptionPlan.findUnique({
      where: { id },
    });
    if (!plan) throw new NotFoundException('Plan not found');
    const period =
      plan.interval === 'year'
        ? { period: 'yearly' as const, interval: 1 }
        : {
            period: 'monthly' as const,
            interval: plan.interval === 'quarter' ? 3 : 1,
          };
    const rp = await this.razorpay.createPlan({
      ...period,
      name: `Sargow ${pickLocalized(plan.name)}`,
      amountInPaise: plan.priceInPaise,
      currency: plan.currency,
      notes: { planId: plan.id, code: plan.code },
    });
    const after = await this.prisma.subscriptionPlan.update({
      where: { id },
      data: { razorpayPlanId: rp.id },
    });
    await this.log(
      caller,
      'PLAN_SYNCED',
      'SubscriptionPlan',
      id,
      { razorpayPlanId: plan.razorpayPlanId },
      { razorpayPlanId: rp.id, stub: rp.stub ?? false },
    );
    return after;
  }

  // ── Transactions ─────────────────────────────────────────────────────────
  async listPayments(q: PaymentListQueryDto, caller: Caller) {
    this.need(caller, 'payment.read');
    const { skip, take, page, limit } = paginate(q.page, q.limit);
    const sort = parseSort(
      q.sort,
      ['createdAt', 'amountInPaise', 'paidAt'] as const,
      { field: 'createdAt', dir: 'desc' },
    );
    const search = q.search?.trim();
    const where: Prisma.PaymentWhereInput = {
      // Institute fees belong to each institute's own Fees page.
      purpose: q.purpose
        ? (q.purpose as PaymentPurpose)
        : { not: PaymentPurpose.INSTITUTE_FEE },
      ...(q.status ? { status: q.status as PaymentStatus } : {}),
      ...(q.from || q.to
        ? {
            createdAt: {
              ...(q.from ? { gte: istDayStart(q.from.slice(0, 10)) } : {}),
              ...(q.to
                ? {
                    lt: new Date(
                      istDayStart(q.to.slice(0, 10)).getTime() + 86_400_000,
                    ),
                  }
                : {}),
            },
          }
        : {}),
      ...(search
        ? {
            OR: [
              { receiptNumber: { contains: search, mode: 'insensitive' } },
              { providerPaymentId: { contains: search } },
              { providerOrderId: { contains: search } },
              { user: { email: { contains: search, mode: 'insensitive' } } },
              {
                user: {
                  displayName: { contains: search, mode: 'insensitive' },
                },
              },
            ],
          }
        : {}),
    };
    const order =
      sort.field === 'paidAt'
        ? { paidAt: { sort: sort.dir, nulls: 'last' as const } }
        : { [sort.field]: sort.dir };
    const [items, total, sums] = await this.prisma.$transaction([
      this.prisma.payment.findMany({
        where,
        skip,
        take,
        orderBy: [order, { id: 'asc' }],
        select: {
          id: true,
          purpose: true,
          status: true,
          amountInPaise: true,
          currency: true,
          method: true,
          provider: true,
          providerPaymentId: true,
          receiptNumber: true,
          paidAt: true,
          createdAt: true,
          metadata: true,
          user: { select: { id: true, displayName: true, email: true } },
          platformRefunds: {
            where: { status: { not: 'FAILED' } },
            select: { amountInPaise: true },
          },
        },
      }),
      this.prisma.payment.count({ where }),
      this.prisma.payment.aggregate({
        where: { ...where, status: PaymentStatus.SUCCESS },
        _sum: { amountInPaise: true },
      }),
    ]);
    return {
      items: items.map(({ platformRefunds, metadata, ...p }) => ({
        ...p,
        planCode: (metadata as { planCode?: string } | null)?.planCode ?? null,
        refundedInPaise: platformRefunds.reduce(
          (t, r) => t + r.amountInPaise,
          0,
        ),
      })),
      meta: pageMeta(total, page, limit),
      totals: { successInPaise: sums._sum.amountInPaise ?? 0 },
    };
  }

  async payment(id: string, caller: Caller) {
    this.need(caller, 'payment.read');
    const p = await this.prisma.payment.findFirst({
      where: { id, purpose: { not: PaymentPurpose.INSTITUTE_FEE } },
      include: {
        user: {
          select: { id: true, displayName: true, email: true, phone: true },
        },
        subscription: {
          include: { plan: { select: { id: true, code: true, name: true } } },
        },
        transactions: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            eventType: true,
            providerEventId: true,
            createdAt: true,
          },
        },
        platformRefunds: {
          orderBy: { createdAt: 'desc' },
          include: {
            createdBy: { select: { displayName: true, email: true } },
          },
        },
        couponRedemption: { include: { coupon: { select: { code: true } } } },
      },
    });
    if (!p) throw new NotFoundException('Payment not found');
    const refunded = p.platformRefunds
      .filter((r) => r.status !== 'FAILED')
      .reduce((t, r) => t + r.amountInPaise, 0);
    // Stays refundable so staff can send it again and settle it.
    const unconfirmed = p.platformRefunds
      .filter((r) => r.status === 'PENDING' && !r.providerRefundId)
      .reduce((t, r) => t + r.amountInPaise, 0);
    return {
      ...p,
      refundedInPaise: refunded,
      refundableInPaise:
        p.status === 'SUCCESS' || p.status === 'REFUNDED'
          ? p.amountInPaise - refunded + unconfirmed
          : 0,
    };
  }

  // ── Refunds ──────────────────────────────────────────────────────────────
  /**
   * Refunds a subscription payment through Razorpay (full or partial). The
   * refund is PENDING until Razorpay confirms it by webhook (stubbed in dev).
   * It is saved before Razorpay is called, so it can't be sent twice.
   */
  async refund(id: string, dto: RefundDto, caller: Caller) {
    this.need(caller, 'payment.refund');
    const p = await this.payment(id, caller);
    if (p.purpose !== PaymentPurpose.SUBSCRIPTION) {
      throw new BadRequestException(
        'Live-class refunds are handled from Live classes → bookings',
      );
    }
    if (p.status !== 'SUCCESS' && p.status !== 'REFUNDED')
      throw new BadRequestException('Only successful payments can be refunded');
    if (!p.providerPaymentId)
      throw new BadRequestException(
        'This payment has no gateway payment id to refund',
      );
    const reserved = await this.prisma.$transaction(async (tx) => {
      await lockPaymentTx(tx, p.id);
      const { resume } = planRefund(
        p.amountInPaise,
        await tx.paymentRefund.findMany({ where: { paymentId: p.id } }),
        dto.amountInPaise,
      );
      if (resume)
        return tx.paymentRefund.update({
          where: { id: resume.id },
          data: {
            revokedAccess: resume.revokedAccess || Boolean(dto.revokeAccess),
          },
        });
      return tx.paymentRefund.create({
        data: {
          paymentId: p.id,
          amountInPaise: dto.amountInPaise,
          reason: dto.reason.trim(),
          status: 'PENDING',
          revokedAccess: Boolean(dto.revokeAccess),
          createdByUserId: caller.id,
        },
      });
    });
    let provider: { id: string; stub?: boolean };
    try {
      provider = await this.razorpay.createRefund({
        providerPaymentId: p.providerPaymentId,
        amountInPaise: reserved.amountInPaise,
        idempotencyKey: reserved.id,
        // A retry must send the same body, so only use what was saved.
        notes: {
          paymentId: p.id,
          refundId: reserved.id,
          reason: reserved.reason.slice(0, 200),
        },
      });
    } catch (e) {
      if (e instanceof RefundRefusedException)
        await this.prisma.paymentRefund.updateMany({
          where: { id: reserved.id, providerRefundId: null },
          data: { status: 'FAILED', processedAt: new Date() },
        });
      throw e;
    }
    const refund = await this.confirmRefund(
      reserved.id,
      p.id,
      provider.id,
      // The dev stub has no webhook, so it settles at once.
      Boolean(provider.stub),
    );
    await this.log(
      caller,
      'PAYMENT_REFUNDED',
      'Payment',
      p.id,
      { status: p.status },
      {
        refundId: refund.id,
        amountInPaise: dto.amountInPaise,
        reason: dto.reason,
        revokeAccess: Boolean(dto.revokeAccess),
      },
    );
    return refund;
  }

  /** Records Razorpay's refund id and applies the refund's effects, once. */
  private async confirmRefund(
    refundId: string,
    paymentId: string,
    providerRefundId: string,
    settled: boolean,
  ) {
    const { refund, autopayId } = await this.prisma.$transaction(async (tx) => {
      await lockPaymentTx(tx, paymentId);
      const claimed = await tx.paymentRefund.updateMany({
        where: { id: refundId, providerRefundId: null },
        data: {
          providerRefundId,
          status: settled ? 'SUCCESS' : 'PENDING',
          processedAt: settled ? new Date() : null,
        },
      });
      const refund = await tx.paymentRefund.findUniqueOrThrow({
        where: { id: refundId },
      });
      if (!claimed.count) return { refund, autopayId: null };
      const payment = await tx.payment.findUniqueOrThrow({
        where: { id: paymentId },
        include: { subscription: true, platformRefunds: true },
      });
      const refunded = payment.platformRefunds
        .filter((r) => r.status !== 'FAILED')
        .reduce((t, r) => t + r.amountInPaise, 0);
      if (refunded >= payment.amountInPaise)
        await tx.payment.update({
          where: { id: paymentId },
          data: { status: PaymentStatus.REFUNDED },
        });
      if (!refund.revokedAccess || !payment.subscriptionId)
        return { refund, autopayId: null };
      await tx.subscription.update({
        where: { id: payment.subscriptionId },
        data: {
          status: 'CANCELLED',
          cancelledAt: new Date(),
          endsAt: new Date(),
          autoRenew: false,
        },
      });
      return {
        refund,
        autopayId: payment.subscription?.providerSubscriptionId ?? null,
      };
    });
    if (autopayId)
      await this.razorpay
        .cancelSubscription(autopayId, false)
        .catch((e) =>
          this.logger.error(
            `Could not cancel auto-pay after refund: ${(e as Error).message}`,
          ),
        );
    return refund;
  }

  // ── Subscriptions ────────────────────────────────────────────────────────
  async listSubscriptions(q: SubscriptionListQueryDto, caller: Caller) {
    this.need(caller, 'subscription.read');
    const { skip, take, page, limit } = paginate(q.page, q.limit);
    const sort = parseSort(
      q.sort,
      ['endsAt', 'startsAt', 'createdAt'] as const,
      { field: 'createdAt', dir: 'desc' },
    );
    const search = q.search?.trim();
    const where: Prisma.SubscriptionWhereInput = {
      ...(q.status
        ? { status: q.status as Prisma.EnumSubscriptionStatusFilter['equals'] }
        : {}),
      ...(q.mode ? { mode: q.mode } : {}),
      ...(q.planId ? { planId: q.planId } : {}),
      ...(q.endingInDays
        ? {
            endsAt: {
              gt: new Date(),
              lte: new Date(Date.now() + Number(q.endingInDays) * 86_400_000),
            },
          }
        : {}),
      ...(search
        ? {
            user: {
              OR: [
                { email: { contains: search, mode: 'insensitive' } },
                { displayName: { contains: search, mode: 'insensitive' } },
              ],
            },
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.subscription.findMany({
        where,
        skip,
        take,
        orderBy: [{ [sort.field]: sort.dir }, { id: 'asc' }],
        include: {
          user: { select: { id: true, displayName: true, email: true } },
          plan: {
            select: { id: true, code: true, name: true, priceInPaise: true },
          },
          _count: { select: { payments: true } },
        },
      }),
      this.prisma.subscription.count({ where }),
    ]);
    return { items, meta: pageMeta(total, page, limit) };
  }

  async cancelSubscription(
    id: string,
    dto: CancelSubscriptionDto,
    caller: Caller,
  ) {
    this.need(caller, 'subscription.manage');
    const before = await this.prisma.subscription.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Subscription not found');
    if (before.status === 'CANCELLED' || before.status === 'EXPIRED')
      throw new ConflictException('Already ended');
    const atPeriodEnd = dto.atPeriodEnd !== false;
    if (before.providerSubscriptionId)
      await this.razorpay.cancelSubscription(
        before.providerSubscriptionId,
        atPeriodEnd,
      );
    const after = await this.prisma.subscription.update({
      where: { id },
      data: atPeriodEnd
        ? { autoRenew: false, cancelledAt: new Date() }
        : {
            autoRenew: false,
            cancelledAt: new Date(),
            status: 'CANCELLED',
            endsAt: new Date(),
          },
    });
    await this.log(
      caller,
      'SUBSCRIPTION_CANCELLED',
      'Subscription',
      id,
      before,
      { ...after, reason: dto.reason, atPeriodEnd },
    );
    return after;
  }

  /** Free extra days (goodwill, outage); recorded in the audit log, no payment. */
  async extendSubscription(
    id: string,
    dto: ExtendSubscriptionDto,
    caller: Caller,
  ) {
    this.need(caller, 'subscription.manage');
    const before = await this.prisma.subscription.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Subscription not found');
    const base = before.endsAt > new Date() ? before.endsAt : new Date();
    const after = await this.prisma.subscription.update({
      where: { id },
      data: {
        endsAt: new Date(base.getTime() + dto.days * 86_400_000),
        ...(before.status === 'EXPIRED' || before.status === 'PAST_DUE'
          ? { status: 'ACTIVE' }
          : {}),
      },
    });
    await this.log(
      caller,
      'SUBSCRIPTION_EXTENDED',
      'Subscription',
      id,
      before,
      { ...after, days: dto.days, reason: dto.reason },
    );
    return after;
  }

  // ── Receipts ─────────────────────────────────────────────────────────────
  /** PDF receipt. Staff with payment.read can open any; learners only their own. */
  async receipt(id: string, caller: Caller, asStaff: boolean) {
    const p = await this.prisma.payment.findFirst({
      where: {
        id,
        purpose: { not: PaymentPurpose.INSTITUTE_FEE },
        ...(asStaff ? {} : { userId: caller.id }),
      },
      include: {
        user: { select: { displayName: true, email: true, phone: true } },
        subscription: { include: { plan: true } },
        platformRefunds: { where: { status: 'SUCCESS' } },
        couponRedemption: { include: { coupon: { select: { code: true } } } },
      },
    });
    if (asStaff) this.need(caller, 'payment.read');
    // Not found and not yours look the same (no enumeration).
    if (!p || !p.receiptNumber || !p.paidAt)
      throw new NotFoundException('Receipt not found');
    const meta = (p.metadata ?? {}) as {
      planCode?: string;
      listPriceInPaise?: number;
      discountInPaise?: number;
    };
    const plan = p.subscription?.plan;
    const what =
      p.purpose === 'LIVE_CLASS'
        ? 'Live class booking'
        : plan
          ? `${pickLocalized(plan.name)} plan (${plan.durationDays} days)`
          : `Plan ${meta.planCode ?? ''}`;
    const ascii = (s: string | null | undefined) =>
      s && /^[\x20-\x7e]+$/.test(s) ? s : null;
    const name =
      ascii(p.user.displayName) ?? p.user.email ?? p.user.phone ?? 'Learner';
    const date = new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'long',
      timeStyle: 'short',
      timeZone: 'Asia/Kolkata',
    }).format(p.paidAt);
    const refunded = p.platformRefunds.reduce((t, r) => t + r.amountInPaise, 0);
    return {
      filename: `${p.receiptNumber}.pdf`,
      pdf: receiptPdf([
        { text: 'Sargow', size: 22, bold: true, gap: 0 },
        { text: 'Where Minds Grow Bright', size: 10, gap: 18 },
        {
          text: 'Payment receipt',
          size: 16,
          bold: true,
          gap: 40,
          right: p.receiptNumber,
        },
        { text: '', gap: 18 },
        { text: 'Billed to', bold: true, gap: 22 },
        { text: name },
        ...(p.user.email && name !== p.user.email
          ? [{ text: p.user.email }]
          : []),
        { text: '', gap: 22 },
        { text: 'Paid on', right: date, gap: 22 },
        { text: 'Payment method', right: p.method ?? 'Online (Razorpay)' },
        { text: 'Gateway payment ID', right: p.providerPaymentId ?? '-' },
        ...(p.subscription?.mode === 'AUTOPAY'
          ? [{ text: 'Billing', right: 'Auto-pay' }]
          : []),
        { text: '', gap: 22 },
        { text: 'Item', bold: true, right: 'Amount', gap: 22 },
        { text: what, right: inr(meta.listPriceInPaise ?? p.amountInPaise) },
        ...(meta.discountInPaise
          ? [
              {
                text: `Coupon ${p.couponRedemption?.coupon.code ?? ''}`.trim(),
                right: `- ${inr(meta.discountInPaise)}`,
              },
            ]
          : []),
        {
          text: 'Total paid',
          bold: true,
          size: 13,
          right: inr(p.amountInPaise),
          gap: 26,
        },
        ...(refunded
          ? [{ text: 'Refunded', right: `- ${inr(refunded)}` }]
          : []),
        { text: '', gap: 30 },
        {
          text: 'This is a computer-generated receipt and needs no signature.',
          size: 9,
          gap: 24,
        },
        { text: 'Questions? Write to support from the Sargow app.', size: 9 },
      ]),
    };
  }

  /** A learner's own platform payments, newest first, for the app's payment history. */
  async myPayments(userId: string) {
    const rows = await this.prisma.payment.findMany({
      where: {
        userId,
        purpose: { not: PaymentPurpose.INSTITUTE_FEE },
        status: {
          in: [
            PaymentStatus.SUCCESS,
            PaymentStatus.REFUNDED,
            PaymentStatus.FAILED,
          ],
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        purpose: true,
        status: true,
        amountInPaise: true,
        currency: true,
        receiptNumber: true,
        paidAt: true,
        createdAt: true,
        subscription: {
          select: { mode: true, plan: { select: { code: true, name: true } } },
        },
        platformRefunds: {
          where: { status: 'SUCCESS' },
          select: { amountInPaise: true },
        },
      },
    });
    return rows.map(({ platformRefunds, subscription, ...p }) => ({
      ...p,
      planName: subscription ? pickLocalized(subscription.plan.name) : null,
      autopay: subscription?.mode === 'AUTOPAY',
      refundedInPaise: platformRefunds.reduce((t, r) => t + r.amountInPaise, 0),
    }));
  }

  // ── Webhooks: auto-pay and refunds ───────────────────────────────────────
  /** Returns null when the event isn't one this service handles. */
  async handleEvent(event: {
    event?: string;
    id?: string;
    payload?: {
      subscription?: {
        entity?: {
          id?: string;
          status?: string;
          current_start?: number;
          current_end?: number;
          notes?: Record<string, string>;
        };
      };
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          amount?: number;
          method?: string;
          status?: string;
        };
      };
      refund?: {
        entity?: {
          id?: string;
          status?: string;
          notes?: Record<string, string>;
        };
      };
    };
  }) {
    const type = event.event ?? '';
    if (type.startsWith('subscription.'))
      return this.onSubscriptionEvent(type, event);
    if (type === 'refund.processed' || type === 'refund.failed') {
      const rid = event.payload?.refund?.entity?.id;
      if (!rid) return { ok: true, ignored: true };
      // Our own call may not have saved the refund id (yet): find it by note.
      const notes = event.payload?.refund?.entity?.notes;
      if (type === 'refund.processed' && UUID.test(notes?.refundId ?? '')) {
        const open = await this.prisma.paymentRefund.findFirst({
          where: { id: notes!.refundId, providerRefundId: null },
        });
        if (open) await this.confirmRefund(open.id, open.paymentId, rid, false);
      }
      const res = await this.prisma.paymentRefund.updateMany({
        where: { providerRefundId: rid, status: 'PENDING' },
        data: {
          status: type === 'refund.processed' ? 'SUCCESS' : 'FAILED',
          processedAt: new Date(),
        },
      });
      return { ok: true, updated: res.count };
    }
    if (type === 'payment.failed') {
      const orderId = event.payload?.payment?.entity?.order_id;
      if (!orderId) return { ok: true, ignored: true };
      const res = await this.prisma.payment.updateMany({
        where: {
          providerOrderId: orderId,
          status: { in: [PaymentStatus.CREATED, PaymentStatus.PENDING] },
        },
        data: { status: PaymentStatus.FAILED },
      });
      return { ok: true, updated: res.count };
    }
    return null;
  }

  private async onSubscriptionEvent(
    type: string,
    event: Parameters<BillingService['handleEvent']>[0],
  ) {
    const sub = event.payload?.subscription?.entity;
    if (!sub?.id) return { ok: true, ignored: true };
    const local = await this.prisma.subscription.findUnique({
      where: { providerSubscriptionId: sub.id },
      include: { plan: true },
    });
    if (!local)
      return { ok: true, ignored: true, reason: 'unknown_subscription' };
    const periodEnd = sub.current_end ? new Date(sub.current_end * 1000) : null;

    if (type === 'subscription.charged') {
      const pay = event.payload?.payment?.entity;
      if (!pay?.id) return { ok: true, ignored: true };
      // One payment row per Razorpay charge; repeats of the event are no-ops.
      const key = `rzp_sub_charge:${pay.id}`;
      const exists = await this.prisma.payment.findUnique({
        where: { idempotencyKey: key },
      });
      if (exists) return { ok: true, duplicate: true };
      if (
        typeof pay.amount === 'number' &&
        pay.amount !== local.plan.priceInPaise
      ) {
        this.logger.warn(
          `Auto-pay charge ${pay.id} amount ${pay.amount} differs from plan price ${local.plan.priceInPaise}`,
        );
      }
      await this.prisma.$transaction(async (tx) => {
        const now = new Date();
        const base = local.endsAt > now ? local.endsAt : now;
        const endsAt =
          periodEnd && periodEnd > now
            ? periodEnd
            : new Date(base.getTime() + local.plan.durationDays * 86_400_000);
        await tx.subscription.update({
          where: { id: local.id },
          data: {
            status: 'ACTIVE',
            autoRenew: true,
            endsAt,
            ...(local.status === 'PENDING' ? { startsAt: now } : {}),
          },
        });
        const payment = await tx.payment.create({
          data: {
            userId: local.userId,
            subscriptionId: local.id,
            purpose: PaymentPurpose.SUBSCRIPTION,
            provider: 'razorpay',
            providerPaymentId: pay.id,
            providerOrderId: pay.order_id ?? null,
            amountInPaise: pay.amount ?? local.plan.priceInPaise,
            currency: local.plan.currency,
            status: PaymentStatus.SUCCESS,
            method: pay.method ?? null,
            idempotencyKey: key,
            paidAt: now,
            metadata: {
              planId: local.planId,
              planCode: local.plan.code,
              listPriceInPaise: local.plan.priceInPaise,
              autopay: true,
            },
          },
        });
        await tx.paymentTransaction.create({
          data: {
            paymentId: payment.id,
            eventType: type,
            providerEventId: event.id ?? `sub_charge_${pay.id}`,
            payload: event,
          },
        });
        await assignReceiptNumberTx(tx, payment.id, now);
      });
      return { ok: true };
    }

    const statusFor: Record<string, Prisma.SubscriptionUpdateInput> = {
      'subscription.activated': {
        status: local.status === 'PENDING' ? 'PENDING' : 'ACTIVE',
        autoRenew: true,
      },
      'subscription.pending': { status: 'PAST_DUE' },
      'subscription.halted': { status: 'PAST_DUE', autoRenew: false },
      'subscription.cancelled': { autoRenew: false, cancelledAt: new Date() },
      'subscription.completed': { autoRenew: false },
    };
    const data = statusFor[type];
    if (!data) return { ok: true, ignored: true };
    await this.prisma.subscription.update({ where: { id: local.id }, data });
    return { ok: true };
  }
}
