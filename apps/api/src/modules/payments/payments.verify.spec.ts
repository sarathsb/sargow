import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PaymentStatus } from '@prisma/client';
import { PaymentsService } from './payments.service';

describe('PaymentsService.verifyClientPayment ownership', () => {
  const ownerId = 'user-owner';
  const strangerId = 'user-stranger';
  const paymentId = 'pay-1';

  function buildService(overrides?: {
    payment?: Record<string, unknown> | null;
    parentLink?: unknown;
    membership?: unknown;
    signatureOk?: boolean;
  }) {
    const payment =
      overrides && 'payment' in overrides
        ? overrides.payment
        : {
            id: paymentId,
            userId: ownerId,
            organizationId: 'org-a',
            studentProfileId: 'student-1',
            status: PaymentStatus.CREATED,
            providerOrderId: 'order_1',
            metadata: { createdBy: 'staff-1' },
          };

    const prisma = {
      payment: {
        findUnique: jest.fn().mockResolvedValue(payment),
      },
      parentStudentLink: {
        findFirst: jest.fn().mockResolvedValue(overrides?.parentLink ?? null),
      },
      organizationMembership: {
        findFirst: jest.fn().mockResolvedValue(overrides?.membership ?? null),
      },
      paymentTransaction: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
    };

    const razorpay = {
      verifyPaymentSignature: jest
        .fn()
        .mockReturnValue(overrides?.signatureOk ?? true),
    };

    const service = new PaymentsService(prisma as never, razorpay as never);
    jest.spyOn(service, 'markPaymentSuccess' as never).mockResolvedValue({
      id: paymentId,
      status: PaymentStatus.SUCCESS,
    } as never);

    return { service, prisma, razorpay };
  }

  it('allows the payment owner to verify', async () => {
    const { service } = buildService();
    const result = await service.verifyClientPayment({
      paymentId,
      providerPaymentId: 'rp_1',
      providerSignature: 'sig',
      actorUserId: ownerId,
    });
    expect(result.alreadyProcessed).toBe(false);
  });

  it('rejects IDOR verify by another user', async () => {
    const { service } = buildService();
    await expect(
      service.verifyClientPayment({
        paymentId,
        providerPaymentId: 'rp_1',
        providerSignature: 'sig',
        actorUserId: strangerId,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects verify for unknown payment', async () => {
    const { service } = buildService({ payment: null });
    await expect(
      service.verifyClientPayment({
        paymentId,
        providerPaymentId: 'rp_1',
        providerSignature: 'sig',
        actorUserId: ownerId,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('allows linked parent to verify institute fee payment', async () => {
    const { service } = buildService({
      parentLink: { id: 'link-1' },
    });
    await expect(
      service.verifyClientPayment({
        paymentId,
        providerPaymentId: 'rp_1',
        providerSignature: 'sig',
        actorUserId: 'parent-1',
      }),
    ).resolves.toMatchObject({ alreadyProcessed: false });
  });

  it('allows org staff membership to verify', async () => {
    const { service } = buildService({
      membership: { id: 'm-1' },
    });
    await expect(
      service.verifyClientPayment({
        paymentId,
        providerPaymentId: 'rp_1',
        providerSignature: 'sig',
        actorUserId: 'staff-other',
      }),
    ).resolves.toMatchObject({ alreadyProcessed: false });
  });

  it('allows checkout creator via metadata', async () => {
    const { service } = buildService();
    await expect(
      service.verifyClientPayment({
        paymentId,
        providerPaymentId: 'rp_1',
        providerSignature: 'sig',
        actorUserId: 'staff-1',
      }),
    ).resolves.toMatchObject({ alreadyProcessed: false });
  });

  it('does not allow org A staff pattern when membership missing (cross-tenant)', async () => {
    const { service, prisma } = buildService({
      payment: {
        id: paymentId,
        userId: ownerId,
        organizationId: 'org-b',
        studentProfileId: 'student-b',
        status: PaymentStatus.CREATED,
        providerOrderId: 'order_1',
        metadata: {},
      },
      membership: null,
    });
    await expect(
      service.verifyClientPayment({
        paymentId,
        providerPaymentId: 'rp_1',
        providerSignature: 'sig',
        actorUserId: 'org-a-admin',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.organizationMembership.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ organizationId: 'org-b' }),
      }),
    );
  });
});
