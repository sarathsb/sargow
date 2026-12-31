import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { assignReceiptNumberTx, BillingService } from './billing.service';
import { formatReceiptNumber, receiptPdf } from './receipt-pdf';

const finance = {
  id: 'f1',
  roles: ['ADMIN'],
  permissions: [
    'payment.read',
    'payment.refund',
    'plan.manage',
    'subscription.read',
    'subscription.manage',
  ],
};
const reader = {
  id: 'r1',
  roles: ['SUPPORT_AGENT'],
  permissions: ['payment.read'],
};

function make(over: Record<string, unknown> = {}) {
  const tx = {
    paymentRefund: {
      create: jest.fn().mockImplementation(({ data }) => ({
        id: 'rf1',
        ...data,
      })),
      findMany: jest.fn().mockResolvedValue(paid.platformRefunds),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUniqueOrThrow: jest
        .fn()
        .mockResolvedValue({ id: 'rf1', revokedAccess: true }),
    },
    payment: {
      update: jest.fn(),
      create: jest.fn().mockResolvedValue({ id: 'p-new' }),
      updateMany: jest.fn(),
      findUniqueOrThrow: jest.fn().mockResolvedValue({
        ...paid,
        platformRefunds: [
          ...paid.platformRefunds,
          { status: 'PENDING', amountInPaise: 14900 },
        ],
      }),
    },
    subscription: { update: jest.fn() },
    paymentTransaction: { create: jest.fn() },
    $queryRaw: jest.fn().mockResolvedValue([{ n: 42n }]),
    $executeRaw: jest.fn(),
  };
  const prisma = {
    payment: {
      findFirst: jest.fn(),
      findUnique: jest.fn().mockResolvedValue(null),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    subscription: { findUnique: jest.fn(), update: jest.fn() },
    subscriptionPlan: {
      findUnique: jest.fn(),
      update: jest.fn().mockImplementation(({ data }) => data),
    },
    paymentRefund: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
    ...over,
  };
  const razorpay = {
    createRefund: jest.fn().mockResolvedValue({ id: 'rfnd_1' }),
    cancelSubscription: jest.fn().mockResolvedValue({}),
    createPlan: jest.fn().mockResolvedValue({ id: 'plan_rp' }),
  };
  const audit = { log: jest.fn() };
  return {
    svc: new BillingService(prisma as never, audit as never, razorpay as never),
    prisma,
    tx,
    razorpay,
    audit,
  };
}

const paid = {
  id: 'p1',
  purpose: 'SUBSCRIPTION',
  status: 'SUCCESS',
  amountInPaise: 19900,
  providerPaymentId: 'pay_1',
  subscriptionId: 's1',
  subscription: null,
  platformRefunds: [{ status: 'SUCCESS', amountInPaise: 5000 }],
};

describe('receipts', () => {
  it('formats numbers from the sequence and writes a valid PDF', () => {
    expect(formatReceiptNumber(2026, 42)).toBe('SGW-RCPT-2026-000042');
    const pdf = receiptPdf([
      { text: 'Sargow', bold: true },
      { text: 'Total', right: '₹199.00' },
    ]).toString('latin1');
    expect(pdf.startsWith('%PDF-1.4')).toBe(true);
    expect(pdf).toContain('(Rs. 199.00)');
    expect(pdf.trimEnd().endsWith('%%EOF')).toBe(true);
    const xref = Number(/startxref\n(\d+)/.exec(pdf)![1]);
    expect(pdf.slice(xref, xref + 4)).toBe('xref');
  });

  it('numbers a payment once, in the India year', async () => {
    const { tx } = make();
    await assignReceiptNumberTx(
      tx as never,
      'p1',
      new Date('2026-12-31T20:00:00Z'),
    );
    expect(tx.payment.updateMany).toHaveBeenCalledWith({
      where: { id: 'p1', receiptNumber: null },
      data: { receiptNumber: 'SGW-RCPT-2027-000042' },
    });
  });

  it("learners can't open someone else's receipt", async () => {
    const { svc, prisma } = make();
    prisma.payment.findFirst.mockResolvedValue(null);
    await expect(svc.receipt('p1', { id: 'learner' }, false)).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.payment.findFirst.mock.calls[0][0].where.userId).toBe(
      'learner',
    );
  });
});

describe('refunds', () => {
  it('need payment.refund', async () => {
    const { svc } = make();
    await expect(
      svc.refund('p1', { amountInPaise: 1000, reason: 'dup' }, reader),
    ).rejects.toThrow(ForbiddenException);
  });

  it('cannot exceed what is left after earlier refunds', async () => {
    const { svc, prisma } = make();
    prisma.payment.findFirst.mockResolvedValue(paid);
    await expect(
      svc.refund('p1', { amountInPaise: 15000, reason: 'too much' }, finance),
    ).rejects.toThrow(/At most Rs. 149/);
  });

  it('full refund marks the payment refunded and can end access', async () => {
    const { svc, prisma, tx, razorpay, audit } = make();
    prisma.payment.findFirst.mockResolvedValue(paid);
    await svc.refund(
      'p1',
      { amountInPaise: 14900, reason: 'Charged twice', revokeAccess: true },
      finance,
    );
    expect(razorpay.createRefund).toHaveBeenCalledWith(
      expect.objectContaining({
        providerPaymentId: 'pay_1',
        amountInPaise: 14900,
      }),
    );
    expect(tx.paymentRefund.create.mock.calls[0][0].data.status).toBe(
      'PENDING',
    );
    expect(tx.payment.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { status: 'REFUNDED' },
    });
    expect(tx.subscription.update.mock.calls[0][0].data.status).toBe(
      'CANCELLED',
    );
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PAYMENT_REFUNDED' }),
    );
  });

  it('live-class payments are refunded from bookings', async () => {
    const { svc, prisma } = make();
    prisma.payment.findFirst.mockResolvedValue({
      ...paid,
      purpose: 'LIVE_CLASS',
    });
    await expect(
      svc.refund('p1', { amountInPaise: 1000, reason: 'x y z' }, finance),
    ).rejects.toThrow(BadRequestException);
  });
});

describe('plans', () => {
  it('a new price unlinks the Razorpay plan so it must be synced again', async () => {
    const { svc, prisma } = make();
    prisma.subscriptionPlan.findUnique.mockResolvedValue({
      id: 'pl',
      code: 'monthly',
      priceInPaise: 9900,
      interval: 'month',
      razorpayPlanId: 'plan_old',
    });
    const after = await svc.updatePlan('pl', { priceInPaise: 14900 }, finance);
    expect(after.razorpayPlanId).toBeNull();
    const same = await svc.updatePlan(
      'pl',
      { name: { en: 'Monthly' } },
      finance,
    );
    expect('razorpayPlanId' in same).toBe(false);
  });

  it('rejects unknown feature flags', async () => {
    const { svc, prisma } = make();
    prisma.subscriptionPlan.findUnique.mockResolvedValue({
      id: 'pl',
      code: 'm',
    });
    await expect(
      svc.updatePlan('pl', { features: { freeLunch: true } }, finance),
    ).rejects.toThrow(/Unknown features/);
  });
});

describe('auto-pay webhooks', () => {
  const local = {
    id: 's1',
    userId: 'u1',
    planId: 'pl',
    status: 'PENDING',
    endsAt: new Date('2026-01-01'),
    plan: {
      priceInPaise: 9900,
      durationDays: 30,
      currency: 'INR',
      code: 'monthly',
    },
  };
  const charged = (paymentId: string) => ({
    event: 'subscription.charged',
    id: `evt_${paymentId}`,
    payload: {
      subscription: { entity: { id: 'sub_rp', current_end: 1893456000 } },
      payment: { entity: { id: paymentId, amount: 9900, method: 'upi' } },
    },
  });

  it('a charge activates access, records the payment and numbers its receipt', async () => {
    const { svc, prisma, tx } = make();
    prisma.subscription.findUnique.mockResolvedValue(local);
    await svc.handleEvent(charged('pay_a'));
    const upd = tx.subscription.update.mock.calls[0][0].data;
    expect(upd.status).toBe('ACTIVE');
    expect(upd.endsAt).toEqual(new Date(1893456000 * 1000));
    expect(tx.payment.create.mock.calls[0][0].data).toEqual(
      expect.objectContaining({
        idempotencyKey: 'rzp_sub_charge:pay_a',
        status: 'SUCCESS',
      }),
    );
    expect(tx.$queryRaw).toHaveBeenCalled();
  });

  it('the same charge twice is ignored', async () => {
    const { svc, prisma, tx } = make();
    prisma.subscription.findUnique.mockResolvedValue(local);
    prisma.payment.findUnique.mockResolvedValue({ id: 'already' });
    expect(await svc.handleEvent(charged('pay_a'))).toEqual({
      ok: true,
      duplicate: true,
    });
    expect(tx.payment.create).not.toHaveBeenCalled();
  });

  it('halted mandates become past due; unknown events fall through', async () => {
    const { svc, prisma } = make();
    prisma.subscription.findUnique.mockResolvedValue(local);
    await svc.handleEvent({
      event: 'subscription.halted',
      payload: { subscription: { entity: { id: 'sub_rp' } } },
    });
    expect(prisma.subscription.update.mock.calls[0][0].data).toEqual({
      status: 'PAST_DUE',
      autoRenew: false,
    });
    expect(await svc.handleEvent({ event: 'payment.captured' })).toBeNull();
  });

  it('refund.processed settles the pending refund', async () => {
    const { svc, prisma } = make();
    await svc.handleEvent({
      event: 'refund.processed',
      payload: { refund: { entity: { id: 'rfnd_1' } } },
    });
    expect(prisma.paymentRefund.updateMany.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        where: { providerRefundId: 'rfnd_1', status: 'PENDING' },
      }),
    );
  });
});

describe('auto-pay checkout', () => {
  function subs(plan: Record<string, unknown>, running: unknown = null) {
    const prisma = {
      subscriptionPlan: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'pl',
          code: 'monthly',
          priceInPaise: 9900,
          currency: 'INR',
          interval: 'month',
          allowAutopay: true,
          razorpayPlanId: 'plan_rp',
          ...plan,
        }),
      },
      subscription: {
        findFirst: jest.fn().mockResolvedValue(running),
        create: jest.fn().mockResolvedValue({ id: 's-new' }),
      },
    };
    const razorpay = {
      createSubscription: jest
        .fn()
        .mockResolvedValue({ id: 'sub_rp', short_url: null }),
      getKeyId: () => 'rzp_test',
    };
    return {
      svc: new SubscriptionsService(
        prisma as never,
        razorpay as never,
        {} as never,
      ),
      prisma,
      razorpay,
    };
  }

  it('needs a synced plan, no coupon and no running mandate', async () => {
    await expect(
      subs({ razorpayPlanId: null }).svc.createCheckout(
        'u1',
        'monthly',
        undefined,
        'AUTOPAY',
      ),
    ).rejects.toThrow(/not ready/);
    await expect(
      subs({}).svc.createCheckout('u1', 'monthly', 'SAVE10', 'AUTOPAY'),
    ).rejects.toThrow(/one-time/);
    await expect(
      subs({}, { id: 'x' }).svc.createCheckout(
        'u1',
        'monthly',
        undefined,
        'AUTOPAY',
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('creates a pending subscription that only the first charge activates', async () => {
    const { svc, prisma, razorpay } = subs({});
    const out = await svc.createCheckout('u1', 'monthly', undefined, 'AUTOPAY');
    expect(razorpay.createSubscription).toHaveBeenCalledWith(
      expect.objectContaining({ planId: 'plan_rp', totalCount: 60 }),
    );
    expect(prisma.subscription.create.mock.calls[0][0].data).toEqual(
      expect.objectContaining({
        status: 'PENDING',
        mode: 'AUTOPAY',
        providerSubscriptionId: 'sub_rp',
      }),
    );
    expect(out).toEqual(
      expect.objectContaining({
        mode: 'AUTOPAY',
        providerSubscriptionId: 'sub_rp',
      }),
    );
  });
});

describe('learner auto-pay and payment history', () => {
  it('stopping a never-charged mandate cancels it now; a paid one keeps its time', async () => {
    const update = jest.fn().mockResolvedValue({});
    const cancel = jest.fn().mockResolvedValue({});
    const make = (status: string) =>
      new SubscriptionsService(
        {
          subscription: {
            findFirst: jest.fn().mockResolvedValue({
              id: 's',
              status,
              providerSubscriptionId: 'sub_rp',
            }),
            update,
          },
        } as never,
        { cancelSubscription: cancel } as never,
        {} as never,
      );
    await make('PENDING').cancelAutopay('u1');
    expect(cancel).toHaveBeenLastCalledWith('sub_rp', false);
    expect(update.mock.calls[0][0].data.status).toBe('CANCELLED');
    await make('ACTIVE').cancelAutopay('u1');
    expect(cancel).toHaveBeenLastCalledWith('sub_rp', true);
    expect(update.mock.calls[1][0].data.status).toBeUndefined();
  });

  it('payment history lists only the learner’s own platform payments', async () => {
    const { svc, prisma } = make({
      payment: { findMany: jest.fn().mockResolvedValue([]) },
    });
    await svc.myPayments('u1');
    const where = (prisma.payment as unknown as { findMany: jest.Mock })
      .findMany.mock.calls[0][0].where;
    expect(where.userId).toBe('u1');
    expect(where.purpose).toEqual({ not: 'INSTITUTE_FEE' });
  });
});
