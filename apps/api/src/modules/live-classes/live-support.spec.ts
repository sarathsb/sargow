// @nestjs/schedule ships ESM that Jest can't load; the cron decorator isn't under test.
jest.mock('@nestjs/schedule', () => ({
  Cron: () => () => undefined,
  CronExpression: { EVERY_5_MINUTES: '*/5 * * * *' },
}));

import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from '../../common/decorators/auth.decorators';
import { AdminLiveController } from './admin-live.controller';
import { confirmLiveBookingPaymentTx, isHostOverlap } from './live-support';

function txWith(booking: unknown) {
  return {
    liveBooking: {
      findUnique: jest.fn().mockResolvedValue(booking),
      update: jest.fn().mockResolvedValue({}),
    },
    notification: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
  };
}

const session = {
  status: 'SCHEDULED',
  hostUserId: 'teacher',
  title: 'Physics',
  startsAt: new Date('2026-11-20T10:30:00Z'),
};

describe('confirmLiveBookingPaymentTx', () => {
  it('confirms a held booking and tells both people', async () => {
    const tx = txWith({
      id: 'b1',
      sessionId: 's1',
      studentUserId: 'student',
      status: 'HOLD',
      priceInPaise: 50000,
      session,
    });
    await confirmLiveBookingPaymentTx(tx as never, 'p1');
    expect(tx.liveBooking.update.mock.calls[0][0].data.status).toBe(
      'CONFIRMED',
    );
    expect(tx.notification.createMany.mock.calls[0][0].data).toHaveLength(2);
  });

  it('refunds instead of booking when the hold already lapsed', async () => {
    const tx = txWith({
      id: 'b1',
      sessionId: 's1',
      studentUserId: 'student',
      status: 'EXPIRED',
      priceInPaise: 50000,
      session,
    });
    await confirmLiveBookingPaymentTx(tx as never, 'p1');
    expect(tx.liveBooking.update.mock.calls[0][0].data).toMatchObject({
      status: 'CANCELLED',
      refundInPaise: 50000,
      refundStatus: 'PENDING',
    });
  });

  it('does nothing twice for an already confirmed booking', async () => {
    const tx = txWith({ id: 'b1', status: 'CONFIRMED', session });
    await confirmLiveBookingPaymentTx(tx as never, 'p1');
    expect(tx.liveBooking.update).not.toHaveBeenCalled();
  });
});

describe('live class guards', () => {
  it('recognises the double-booking constraint', () => {
    expect(
      isHostOverlap(
        new Error(
          'violates exclusion constraint "live_sessions_no_host_overlap"',
        ),
      ),
    ).toBe(true);
    expect(isHostOverlap(new Error('something else'))).toBe(false);
  });

  it('protects every admin route with a platform permission', () => {
    const reflector = new Reflector();
    const proto = AdminLiveController.prototype as unknown as Record<
      string,
      () => unknown
    >;
    const handlers = Object.getOwnPropertyNames(proto).filter(
      (n) => n !== 'constructor',
    );
    expect(handlers.length).toBeGreaterThanOrEqual(9);
    for (const name of handlers) {
      const required = reflector.get<string[]>(PERMISSIONS_KEY, proto[name]);
      expect(required?.length).toBeGreaterThan(0);
    }
  });
});
