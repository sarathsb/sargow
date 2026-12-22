import { PaymentPurpose, PaymentStatus } from '@prisma/client';
import { BillingService } from './billing.service';
import { PaymentsService } from './payments.service';

/**
 * Razorpay lets a customer retry on the same order, so `payment.failed` can be
 * followed by a successful payment. The real webhook handlers over one row.
 */
function build(status: PaymentStatus = PaymentStatus.CREATED) {
  const row = {
    id: 'pay-1',
    userId: 'user-1',
    status,
    providerOrderId: 'order_1',
    amountInPaise: 50000,
    purpose: PaymentPurpose.SUBSCRIPTION,
    metadata: { planId: 'plan-1' },
  };
  const payment = {
    findFirst: jest.fn(async () => ({ ...row })),
    findUnique: jest.fn(async () => ({ ...row })),
    findUniqueOrThrow: jest.fn(async () => ({ ...row })),
    updateMany: jest.fn(
      async (args: {
        where: { status?: { in: PaymentStatus[] } };
        data: Partial<typeof row>;
      }) => {
        const allowed = args.where.status?.in;
        if (allowed && !allowed.includes(row.status)) return { count: 0 };
        Object.assign(row, args.data);
        return { count: 1 };
      },
    ),
  };
  const prisma = {
    payment,
    paymentTransaction: {
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
    },
    $queryRaw: jest.fn().mockResolvedValue([{ n: 1n }]),
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation(
    async (run: (tx: typeof prisma) => unknown) => run(prisma),
  );
  const razorpay = {
    verifyWebhookSignature: jest.fn().mockReturnValue(true),
    verifyPaymentSignature: jest.fn().mockReturnValue(true),
  };
  const billing = new BillingService(
    prisma as never,
    {} as never,
    razorpay as never,
  );
  const service = new PaymentsService(
    prisma as never,
    razorpay as never,
    billing,
  );
  const grant = jest
    .spyOn(service, 'activateOrExtendSubscriptionTx' as never)
    .mockResolvedValue(undefined as never);
  return { service, row, grant };
}

const webhook = (id: string, event: string, status: string) =>
  JSON.stringify({
    id,
    event,
    payload: {
      payment: {
        entity: {
          id: `pay_${id}`,
          order_id: 'order_1',
          status,
          amount: 50000,
        },
      },
    },
  });

describe('a retry after a failed payment attempt', () => {
  const failed = webhook('evt_1', 'payment.failed', 'failed');
  const captured = webhook('evt_2', 'payment.captured', 'captured');

  it('grants the subscription when the retry is captured', async () => {
    const { service, row, grant } = build();
    await service.handleWebhook(failed, 'sig');
    expect(row.status).toBe(PaymentStatus.FAILED);

    await service.handleWebhook(captured, 'sig');

    expect(row.status).toBe(PaymentStatus.SUCCESS);
    expect(grant).toHaveBeenCalledTimes(1);
  });

  it('grants the subscription when the app verifies the retry', async () => {
    const { service, row, grant } = build(PaymentStatus.FAILED);

    await service.verifyClientPayment({
      paymentId: 'pay-1',
      providerPaymentId: 'pay_retry',
      providerSignature: 'sig',
      actorUserId: 'user-1',
    });

    expect(row.status).toBe(PaymentStatus.SUCCESS);
    expect(grant).toHaveBeenCalledTimes(1);
  });

  it('keeps a paid row paid when the failure event arrives late', async () => {
    const { service, row, grant } = build();
    await service.handleWebhook(captured, 'sig');
    await service.handleWebhook(failed, 'sig');

    expect(row.status).toBe(PaymentStatus.SUCCESS);
    expect(grant).toHaveBeenCalledTimes(1);
  });

  it('never reopens a refunded payment', async () => {
    const { service, row, grant } = build(PaymentStatus.REFUNDED);
    await service.handleWebhook(captured, 'sig');

    expect(row.status).toBe(PaymentStatus.REFUNDED);
    expect(grant).not.toHaveBeenCalled();
  });
});
