import { PaymentPurpose, PaymentStatus } from '@prisma/client';
import { PaymentsService } from './payments.service';

describe('PaymentsService.reconcile', () => {
  it('returns stuck payments and 24h counters', async () => {
    const stuck = [
      {
        id: 'p1',
        purpose: PaymentPurpose.SUBSCRIPTION,
        status: PaymentStatus.PENDING,
        amountInPaise: 10000,
        providerOrderId: 'order_1',
        organizationId: null,
        userId: 'u1',
        createdAt: new Date('2020-01-01'),
      },
    ];
    const prisma = {
      payment: {
        findMany: jest.fn().mockResolvedValue(stuck),
        count: jest
          .fn()
          .mockResolvedValueOnce(3)
          .mockResolvedValueOnce(1),
      },
    };
    const service = new PaymentsService(prisma as never, {
      isConfigured: () => true,
    } as never);

    const result = await service.reconcile({ limit: 50 });
    expect(result.stuckOpen).toHaveLength(1);
    expect(result.stuckOpen[0].id).toBe('p1');
    expect(result.counts.successLast24h).toBe(3);
    expect(result.counts.failedLast24h).toBe(1);
    expect(result.providerConfigured).toBe(true);
    expect(prisma.payment.findMany).toHaveBeenCalled();
  });
});
