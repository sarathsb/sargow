import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BillingService } from './billing.service';
import { PaymentsService } from './payments.service';
import { RazorpayClient, RefundRefusedException } from './razorpay.client';

type Row = Record<string, unknown> & { id: string };
type Where = Record<string, unknown>;

const matches = (row: Row, where: Where = {}) =>
  Object.entries(where).every(([key, want]) => {
    const have = row[key] ?? null;
    if (want && typeof want === 'object') {
      const cond = want as { in?: unknown[]; not?: unknown };
      if (cond.in) return cond.in.includes(have);
      if ('not' in cond) return have !== cond.not;
    }
    return have === want;
  });

/**
 * Test double for refunds: an in-memory database that honours row locks and
 * rollback, and a gateway that honours Razorpay's idempotency key and refuses
 * to refund more than was captured.
 */
function refundWorld(purpose: 'SUBSCRIPTION' | 'INSTITUTE_FEE') {
  const db: Record<string, Row[]> = {
    payment: [
      {
        id: 'p1',
        organizationId: 'org1',
        purpose,
        status: 'SUCCESS',
        method: 'upi',
        amountInPaise: 24900,
        providerPaymentId: 'pay_1',
        subscriptionId: 's1',
        feeInstallmentId: 'i1',
      },
    ],
    refund: [],
    subscription: [
      { id: 's1', status: 'ACTIVE', providerSubscriptionId: null },
    ],
    feeInstallment: [
      {
        id: 'i1',
        feeAssignmentId: 'a1',
        amountInPaise: 24900,
        paidAmountInPaise: 24900,
        dueDate: new Date('2099-01-01'),
        status: 'PAID',
      },
    ],
    feeAssignment: [
      {
        id: 'a1',
        netAmountInPaise: 24900,
        paidAmountInPaise: 24900,
        status: 'PAID',
      },
    ],
  };
  const faults = { nextWrite: false };
  let ids = 0;

  const table = (name: string) => {
    const find = (where?: Where) => db[name].filter((r) => matches(r, where));
    const view = (r?: Row) =>
      r
        ? {
            ...r,
            ...(name === 'payment'
              ? {
                  subscription:
                    db.subscription.find((s) => s.id === r.subscriptionId) ??
                    null,
                  platformRefunds: db.refund.map((x) => ({ ...x })),
                  refunds: db.refund.map((x) => ({ ...x })),
                }
              : {}),
          }
        : null;
    const write = async (rows: Row[], data: object) => {
      await Promise.resolve();
      if (faults.nextWrite) {
        faults.nextWrite = false;
        throw new Error('database connection lost');
      }
      rows.forEach((r) => Object.assign(r, data));
    };
    const one = async ({ where }: { where: Where }) => {
      await Promise.resolve();
      return view(find(where)[0]);
    };
    return {
      findFirst: one,
      findUnique: one,
      findUniqueOrThrow: one,
      findMany: async ({ where }: { where?: Where } = {}) => {
        await Promise.resolve();
        return find(where).map(view);
      },
      create: async ({ data }: { data: object }) => {
        const row = {
          id: `00000000-0000-4000-8000-${String(++ids).padStart(12, '0')}`,
          ...data,
        } as Row;
        await write([], {});
        db[name].push(row);
        return { ...row };
      },
      update: async ({ where, data }: { where: Where; data: object }) => {
        const [row] = find(where);
        await write([row], data);
        return { ...row };
      },
      updateMany: async ({ where, data }: { where: Where; data: object }) => {
        const rows = find(where);
        await write(rows, data);
        return { count: rows.length };
      },
    };
  };

  const client = {
    payment: table('payment'),
    paymentRefund: table('refund'),
    feeRefund: table('refund'),
    subscription: table('subscription'),
    feeInstallment: table('feeInstallment'),
    feeAssignment: table('feeAssignment'),
  };

  let queue: Promise<void> = Promise.resolve();
  const prisma = {
    ...client,
    $transaction: async (run: (tx: unknown) => Promise<unknown>) => {
      let release: (() => void) | undefined;
      let before: string | undefined;
      const tx = {
        ...client,
        // One lock stands in for every row lock: these tests use one payment.
        $executeRaw: async (sql: TemplateStringsArray) => {
          if (!sql.join('?').includes('FOR UPDATE') || release) return 1;
          const ahead = queue;
          queue = new Promise<void>((done) => (release = done));
          await ahead;
          before = JSON.stringify(db);
          return 1;
        },
      };
      try {
        return await run(tx);
      } catch (e) {
        if (before) Object.assign(db, JSON.parse(before));
        throw e;
      } finally {
        release?.();
      }
    },
  };

  const sent: number[] = [];
  const byKey = new Map<string, string>();
  const gateway = {
    /** 'lost': refund made but the answer never arrives. 'refused': not made. */
    next: 'ok' as 'ok' | 'lost' | 'refused',
    breakDatabaseAfter: false,
    lastNotes: undefined as Record<string, string> | undefined,
  };
  const razorpay = {
    createRefund: async (p: {
      amountInPaise: number;
      idempotencyKey?: string;
      notes?: Record<string, string>;
    }) => {
      const mode = gateway.next;
      gateway.next = 'ok';
      gateway.lastNotes = p.notes;
      await new Promise((r) => setTimeout(r, 5));
      if (mode === 'refused') throw new RefundRefusedException('Refused');
      let id = p.idempotencyKey && byKey.get(p.idempotencyKey);
      if (!id) {
        if (sent.reduce((t, n) => t + n, 0) + p.amountInPaise > 24900)
          throw new RefundRefusedException('Refused');
        sent.push(p.amountInPaise);
        id = `rfnd_${sent.length}`;
        if (p.idempotencyKey) byKey.set(p.idempotencyKey, id);
      }
      if (mode === 'lost') throw new ServiceUnavailableException('No answer');
      if (gateway.breakDatabaseAfter) {
        gateway.breakDatabaseAfter = false;
        faults.nextWrite = true;
      }
      return { id };
    },
    cancelSubscription: jest.fn().mockResolvedValue({}),
  };

  const billing = new BillingService(
    prisma as never,
    { log: jest.fn() } as never,
    razorpay as never,
  );
  const payments = new PaymentsService(
    prisma as never,
    razorpay as never,
    billing,
  );
  return { db, sent, gateway, billing, payments };
}

const finance = {
  id: 'f1',
  permissions: ['payment.read', 'payment.refund'],
};
type World = ReturnType<typeof refundWorld>;

describe.each([
  [
    'subscription',
    'SUBSCRIPTION' as const,
    (w: World, amountInPaise: number) =>
      w.billing.refund('p1', { amountInPaise, reason: 'Asked' }, finance),
  ],
  [
    'institute fee',
    'INSTITUTE_FEE' as const,
    (w: World, amountInPaise: number) =>
      w.payments.createRefund({
        organizationId: 'org1',
        paymentId: 'p1',
        amountInPaise,
        reason: 'Asked',
        actorUserId: 'f1',
      }),
  ],
])('%s refunds', (_name, purpose, refund) => {
  it('sends the money once when two requests arrive together', async () => {
    const w = refundWorld(purpose);
    await Promise.allSettled([refund(w, 10000), refund(w, 10000)]);
    expect(w.sent).toEqual([10000]);
    expect(w.db.refund).toHaveLength(1);
  });

  it('sends the money once when saving fails and staff try again', async () => {
    const w = refundWorld(purpose);
    w.gateway.breakDatabaseAfter = true;
    await expect(refund(w, 10000)).rejects.toThrow('database connection lost');
    await refund(w, 10000);
    expect(w.sent).toEqual([10000]);
    expect(w.db.refund).toHaveLength(1);
    expect(w.db.refund[0].providerRefundId).toBe('rfnd_1');
  });

  it('sends the money once when the gateway answer is lost', async () => {
    const w = refundWorld(purpose);
    w.gateway.next = 'lost';
    await expect(refund(w, 24900)).rejects.toThrow(ServiceUnavailableException);
    await refund(w, 24900);
    expect(w.sent).toEqual([24900]);
  });

  it('blocks a different amount while one refund is unconfirmed', async () => {
    const w = refundWorld(purpose);
    w.gateway.next = 'lost';
    await expect(refund(w, 10000)).rejects.toThrow();
    await expect(refund(w, 5000)).rejects.toThrow(/Rs\. 100\.00/);
    expect(w.sent).toEqual([10000]);
  });

  it('frees the amount again when the gateway refuses', async () => {
    const w = refundWorld(purpose);
    w.gateway.next = 'refused';
    await expect(refund(w, 24900)).rejects.toThrow();
    await refund(w, 20000);
    expect(w.sent).toEqual([20000]);
    expect(w.db.refund.map((r) => r.status)).toEqual([
      'FAILED',
      purpose === 'SUBSCRIPTION' ? 'PENDING' : 'SUCCESS',
    ]);
  });

  it('still allows two separate partial refunds', async () => {
    const w = refundWorld(purpose);
    await refund(w, 10000);
    await refund(w, 10000);
    expect(w.sent).toEqual([10000, 10000]);
    await expect(refund(w, 10000)).rejects.toThrow();
  });
});

describe('subscription refund bookkeeping', () => {
  const notes = (w: World) => w.gateway.lastNotes ?? {};
  const processed = (w: World, id: string) =>
    w.billing.handleEvent({
      event: 'refund.processed',
      payload: { refund: { entity: { id, notes: notes(w) } } },
    });

  it('still offers an unconfirmed refund for retry', async () => {
    const w = refundWorld('SUBSCRIPTION');
    w.gateway.next = 'lost';
    await expect(
      w.billing.refund('p1', { amountInPaise: 24900, reason: 'x' }, finance),
    ).rejects.toThrow();
    const p = await w.billing.payment('p1', finance);
    expect(p.refundableInPaise).toBe(24900);
  });

  it('the webhook completes a refund whose answer was lost', async () => {
    const w = refundWorld('SUBSCRIPTION');
    w.gateway.next = 'lost';
    await expect(
      w.billing.refund(
        'p1',
        { amountInPaise: 24900, reason: 'x', revokeAccess: true },
        finance,
      ),
    ).rejects.toThrow();
    await processed(w, 'rfnd_1');
    expect(w.db.refund[0]).toMatchObject({
      status: 'SUCCESS',
      providerRefundId: 'rfnd_1',
    });
    expect(w.db.payment[0].status).toBe('REFUNDED');
    expect(w.db.subscription[0].status).toBe('CANCELLED');
  });
});

describe('institute fee refund ledger', () => {
  it('takes a refund off the balance once', async () => {
    const w = refundWorld('INSTITUTE_FEE');
    w.db.payment[0].method = 'CASH';
    await w.payments.createRefund({
      organizationId: 'org1',
      paymentId: 'p1',
      amountInPaise: 10000,
      actorUserId: 'f1',
    });
    expect(w.sent).toEqual([]);
    expect(w.db.refund[0].status).toBe('SUCCESS');
    expect(w.db.feeInstallment[0].paidAmountInPaise).toBe(14900);
    expect(w.db.feeAssignment[0].paidAmountInPaise).toBe(14900);
  });
});

describe('RazorpayClient.createRefund', () => {
  const razorpay = new RazorpayClient(
    new ConfigService({
      NODE_ENV: 'production',
      RAZORPAY_KEY_ID: 'rzp_test_x',
      RAZORPAY_KEY_SECRET: 'keysecret',
    }),
  );
  const send = () =>
    razorpay.createRefund({
      providerPaymentId: 'pay_1',
      amountInPaise: 500,
      idempotencyKey: '00000000-0000-4000-8000-000000000001',
    });
  const answer = (status: number, body: unknown) =>
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify(body), { status }));
  afterEach(() => jest.restoreAllMocks());

  it("uses Razorpay's documented address and duplicate-protection header", async () => {
    const fetched = answer(200, { id: 'rfnd_1' });
    await send();
    const [url, init] = fetched.mock.calls[0];
    expect(url).toBe('https://api.razorpay.com/v1/payments/pay_1/refund');
    expect(init?.headers).toMatchObject({
      'X-Refund-Idempotency': '00000000-0000-4000-8000-000000000001',
    });
    expect(JSON.parse(init?.body as string).amount).toBe(500);
  });

  it('reports a refusal as refused, with the reason', async () => {
    answer(400, { error: { description: 'Not enough balance' } });
    const error = await send().catch((e: unknown) => e);
    expect((error as Error).constructor.name).toBe('RefundRefusedException');
    expect((error as Error).message).toContain('Not enough balance');
  });

  it.each([409, 429, 500])('treats %s as not known yet', async (status) => {
    answer(status, {});
    await expect(send()).rejects.toThrow(ServiceUnavailableException);
  });

  it('treats a dropped connection as not known yet', async () => {
    jest.spyOn(global, 'fetch').mockRejectedValue(new TypeError('failed'));
    await expect(send()).rejects.toThrow(ServiceUnavailableException);
  });
});
