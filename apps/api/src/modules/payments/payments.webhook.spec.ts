import { BadRequestException } from '@nestjs/common';
import { PaymentsService } from './payments.service';

describe('PaymentsService.handleWebhook', () => {
  function build(opts?: {
    signatureOk?: boolean;
    duplicate?: boolean;
    payment?: Record<string, unknown> | null;
  }) {
    const prisma = {
      paymentTransaction: {
        findUnique: jest
          .fn()
          .mockResolvedValue(opts?.duplicate ? { id: 'tx-1' } : null),
      },
      payment: {
        findFirst: jest.fn().mockResolvedValue(
          opts && 'payment' in opts
            ? opts.payment
            : {
                id: 'pay-1',
                status: 'CREATED',
                providerOrderId: 'order_1',
                amountInPaise: 50000,
              },
        ),
      },
    };
    const razorpay = {
      verifyWebhookSignature: jest
        .fn()
        .mockReturnValue(opts?.signatureOk ?? true),
    };
    const service = new PaymentsService(prisma as never, razorpay as never);
    jest
      .spyOn(service, 'markPaymentSuccess' as never)
      .mockResolvedValue({ id: 'pay-1' } as never);
    return { service, prisma, razorpay };
  }

  const raw = JSON.stringify({
    id: 'evt_1',
    event: 'payment.captured',
    payload: {
      payment: {
        entity: {
          id: 'pay_rzp_1',
          order_id: 'order_1',
          status: 'captured',
          amount: 50000,
        },
      },
    },
  });

  it('rejects invalid signature', async () => {
    const { service } = build({ signatureOk: false });
    await expect(service.handleWebhook(raw, 'bad')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('is idempotent on duplicate provider event', async () => {
    const { service } = build({ duplicate: true });
    await expect(service.handleWebhook(raw, 'sig')).resolves.toEqual({
      ok: true,
      duplicate: true,
    });
  });

  it('ignores unknown payment orders', async () => {
    const { service } = build({ payment: null });
    await expect(service.handleWebhook(raw, 'sig')).resolves.toEqual({
      ok: true,
      ignored: true,
    });
  });

  it('processes valid captured webhook once', async () => {
    const { service } = build();
    await expect(service.handleWebhook(raw, 'sig')).resolves.toEqual({
      ok: true,
      duplicate: false,
    });
  });

  it('ignores authorized (non-captured) payments', async () => {
    const { service } = build();
    const authorized = JSON.stringify({
      id: 'evt_2',
      event: 'payment.authorized',
      payload: {
        payment: {
          entity: {
            id: 'pay_rzp_2',
            order_id: 'order_1',
            status: 'authorized',
            amount: 50000,
          },
        },
      },
    });
    await expect(service.handleWebhook(authorized, 'sig')).resolves.toEqual({
      ok: true,
      ignored: true,
      reason: 'status_not_captured',
    });
  });

  it('rejects amount mismatch', async () => {
    const { service } = build({
      payment: {
        id: 'pay-1',
        status: 'CREATED',
        providerOrderId: 'order_1',
        amountInPaise: 99999,
      },
    });
    await expect(service.handleWebhook(raw, 'sig')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
