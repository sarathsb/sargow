import { PaymentsService } from '../payments/payments.service';

type Coupon = {
  isActive: boolean;
  usedCount: number;
  maxUses: number | null;
  maxUsesPerUser: number | null;
};

/**
 * Coupon limits are enforced at checkout (GrowthService.quoteCoupon). By the
 * time a capture arrives the learner has paid, so nothing about the coupon may
 * stop the subscription: over-use is recorded instead.
 */
async function capture(coupon: Coupon | null, usedByLearner = 0) {
  const payment = {
    id: 'pay-1',
    userId: 'user-1',
    status: 'CREATED',
    providerOrderId: 'order_1',
    amountInPaise: 5000,
    purpose: 'SUBSCRIPTION',
    metadata: { planId: 'plan-1', couponId: 'c1', discountInPaise: 4900 },
  };
  const redemptions: unknown[] = [];
  const subscriptions: unknown[] = [];
  const use = () => {
    if (coupon) coupon.usedCount += 1;
    return coupon ? 1 : 0;
  };
  const read = async () => Promise.resolve({ ...payment });
  const tx = {
    payment: {
      findFirst: read,
      findUniqueOrThrow: read,
      update: jest.fn(),
      updateMany: async ({ data }: { data: object }) => {
        Object.assign(payment, data);
        return Promise.resolve({ count: 1 });
      },
    },
    paymentTransaction: {
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
    },
    subscriptionPlan: {
      findUnique: jest
        .fn()
        .mockResolvedValue({ id: 'plan-1', durationDays: 30 }),
    },
    subscription: {
      findFirst: jest.fn().mockResolvedValue(null),
      create: async ({ data }: { data: unknown }) => {
        subscriptions.push(data);
        return Promise.resolve({ id: 's1' });
      },
    },
    coupon: {
      findUnique: async () => Promise.resolve(coupon && { ...coupon }),
      updateMany: async () => Promise.resolve({ count: use() }),
    },
    couponRedemption: {
      findUnique: jest.fn().mockResolvedValue(null),
      count: jest.fn().mockResolvedValue(usedByLearner),
      create: async ({ data }: { data: unknown }) =>
        Promise.resolve(redemptions.push(data)),
    },
    $queryRaw: jest.fn().mockResolvedValue([{ n: 1n }]),
    $executeRaw: async () =>
      Promise.resolve(
        coupon && (coupon.maxUses == null || coupon.usedCount < coupon.maxUses)
          ? use()
          : 0,
      ),
  };
  const service = new PaymentsService(
    {
      ...tx,
      $transaction: async (run: (t: typeof tx) => Promise<unknown>) => run(tx),
    } as never,
    { verifyWebhookSignature: () => true } as never,
  );
  const result = await service
    .handleWebhook(
      JSON.stringify({
        id: 'evt_1',
        event: 'payment.captured',
        payload: {
          payment: {
            entity: {
              id: 'pay_x',
              order_id: 'order_1',
              status: 'captured',
              amount: 5000,
            },
          },
        },
      }),
      'sig',
    )
    .catch((e: Error) => e.message);
  return { result, redemptions, subscriptions, coupon };
}

const coupon = (over: Partial<Coupon> = {}): Coupon => ({
  isActive: true,
  usedCount: 0,
  maxUses: null,
  maxUsesPerUser: null,
  ...over,
});
const accepted = { ok: true, duplicate: false };

describe('a coupon on a payment that has gone through', () => {
  it('is counted once when it is still valid', async () => {
    const r = await capture(coupon({ maxUses: 10, usedCount: 9 }));
    expect(r.result).toEqual(accepted);
    expect(r.coupon?.usedCount).toBe(10);
    expect(r.redemptions).toHaveLength(1);
  });

  it.each([
    ['ran out', coupon({ maxUses: 10, usedCount: 10 }), 0],
    ['was switched off', coupon({ isActive: false }), 0],
    ['was already used by this learner', coupon({ maxUsesPerUser: 1 }), 1],
  ])(
    'still gives access and records the use when it %s after checkout',
    async (_why, c, usedByLearner) => {
      const before = c.usedCount;
      const r = await capture(c, usedByLearner);
      expect(r.result).toEqual(accepted);
      expect(r.subscriptions).toHaveLength(1);
      expect(r.redemptions).toHaveLength(1);
      expect(r.coupon?.usedCount).toBe(before + 1);
    },
  );

  it('still gives access when the coupon was deleted', async () => {
    const r = await capture(null);
    expect(r.result).toEqual(accepted);
    expect(r.subscriptions).toHaveLength(1);
    expect(r.redemptions).toHaveLength(0);
  });
});
