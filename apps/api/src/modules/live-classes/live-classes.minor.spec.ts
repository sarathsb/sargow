jest.mock('@nestjs/schedule', () => ({
  Cron: () => () => undefined,
  CronExpression: new Proxy({}, { get: () => '* * * * *' }),
}));

import { ForbiddenException } from '@nestjs/common';
import { LiveClassesService } from './live-classes.service';

const year = new Date().getFullYear();
const SENTINEL = new Error('past-purchase-check');

function build(birthYear: number | null) {
  const prisma: any = {
    user: { findUnique: jest.fn() },
    userPreference: {
      findUnique: jest.fn().mockResolvedValue({ birthYear }),
    },
    teacherOffering: { findFirst: jest.fn() },
    liveBooking: {
      findFirst: jest.fn(),
      count: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
    },
    liveSession: { findFirst: jest.fn() },
    $queryRaw: jest.fn().mockResolvedValue([]),
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation((cb: any) => cb(prisma));
  const teachers: any = { slots: jest.fn().mockRejectedValue(SENTINEL) };
  const service = new LiveClassesService(
    prisma,
    teachers,
    { createOrder: jest.fn().mockRejectedValue(SENTINEL) } as any,
    {} as any,
  );
  return { prisma, service };
}

const offering = (priceInPaise: number) => ({
  id: 'o1',
  priceInPaise,
  isTrial: false,
  durationMinutes: 30,
  teacher: { id: 't1', userId: 'teacher' },
});
const session = (priceInPaise: number) => ({
  id: 's1',
  priceInPaise,
  hostUserId: 'host',
  endsAt: new Date(Date.now() + 3_600_000),
});

async function rejection(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    return e;
  }
  return null;
}

function blocked(e: unknown) {
  expect(e).toBeInstanceOf(ForbiddenException);
  expect((e as ForbiddenException).getResponse()).toMatchObject({
    code: 'MINOR_PURCHASE_BLOCKED',
  });
}

describe('live classes: minors and paid purchases', () => {
  const dto = { offeringId: 'o1', startsAt: new Date().toISOString() } as any;

  it('blocks a minor from booking a paid slot', async () => {
    const { prisma, service } = build(year - 12);
    prisma.teacherOffering.findFirst.mockResolvedValue(offering(50000));
    blocked(await rejection(service.bookSlot('u1', dto)));
  });

  it('lets a minor book a free slot', async () => {
    const { prisma, service } = build(year - 12);
    prisma.teacherOffering.findFirst.mockResolvedValue(offering(0));
    expect(await rejection(service.bookSlot('u1', dto))).toBe(SENTINEL);
  });

  it('lets an adult book a paid slot', async () => {
    const { prisma, service } = build(year - 30);
    prisma.teacherOffering.findFirst.mockResolvedValue(offering(50000));
    expect(await rejection(service.bookSlot('u1', dto))).toBe(SENTINEL);
  });

  it('blocks a minor from enrolling in a paid class', async () => {
    const { prisma, service } = build(year - 12);
    prisma.liveSession.findFirst.mockResolvedValue(session(50000));
    blocked(await rejection(service.enroll('u1', 's1')));
  });

  it('lets a minor enrol in a free class', async () => {
    const { prisma, service } = build(year - 12);
    prisma.liveSession.findFirst.mockResolvedValue(session(0));
    const e = await rejection(service.enroll('u1', 's1'));
    expect(e).not.toBeInstanceOf(ForbiddenException);
  });

  it('blocks a minor from starting checkout on a held booking', async () => {
    const { prisma, service } = build(year - 12);
    prisma.liveBooking.findFirst.mockResolvedValue({
      id: 'b1',
      status: 'HOLD',
      holdExpiresAt: new Date(Date.now() + 60_000),
      paymentId: null,
      priceInPaise: 50000,
    });
    blocked(await rejection(service.withCheckout('b1', 'u1')));
  });

  it('lets an adult start checkout', async () => {
    const { prisma, service } = build(year - 30);
    prisma.liveBooking.findFirst.mockResolvedValue({
      id: 'b1',
      status: 'HOLD',
      holdExpiresAt: new Date(Date.now() + 60_000),
      paymentId: null,
      priceInPaise: 50000,
    });
    expect(await rejection(service.withCheckout('b1', 'u1'))).toBe(SENTINEL);
  });
});
