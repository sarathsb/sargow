import { NotificationKind } from '@prisma/client';
import { NotificationsService } from './notifications.service';

function build() {
  const prisma: any = {
    notification: { createMany: jest.fn().mockResolvedValue({ count: 2 }) },
    deviceToken: {
      findMany: jest.fn().mockResolvedValue([{ token: 't1' }]),
      updateMany: jest.fn(),
    },
  };
  const fcm: any = {
    sendToTokens: jest.fn().mockResolvedValue({
      successCount: 1,
      failureCount: 0,
      invalidTokens: [],
    }),
  };
  const service = new NotificationsService(prisma, fcm, {} as never, {} as never);
  return { service, prisma, fcm };
}

const params = {
  organizationId: 'o1',
  userIds: ['u1', 'u2', 'u1'],
  kind: NotificationKind.GENERAL,
  title: 'T',
  body: 'B',
  data: { k: 'v' },
};

describe('NotificationsService rows / push split', () => {
  it('createNotificationRows writes through the given tx and sends no push', async () => {
    const { service, prisma, fcm } = build();
    const tx: any = { notification: { createMany: jest.fn().mockResolvedValue({}) } };
    const rows = await service.createNotificationRows(tx, params);
    expect(tx.notification.createMany).toHaveBeenCalledTimes(1);
    expect(prisma.notification.createMany).not.toHaveBeenCalled();
    expect(fcm.sendToTokens).not.toHaveBeenCalled();
    expect(rows.userIds).toEqual(['u1', 'u2']);
  });

  it('pushForRows delivers to the rows users', async () => {
    const { service, fcm } = build();
    const tx: any = { notification: { createMany: jest.fn() } };
    const rows = await service.createNotificationRows(tx, params);
    await service.pushForRows(rows);
    expect(fcm.sendToTokens).toHaveBeenCalledWith(
      expect.objectContaining({ tokens: ['t1'], title: 'T', body: 'B' }),
    );
  });

  it('notifyUsers still creates rows then pushes', async () => {
    const { service, prisma, fcm } = build();
    const res = await service.notifyUsers(params);
    expect(prisma.notification.createMany).toHaveBeenCalledTimes(1);
    expect(fcm.sendToTokens).toHaveBeenCalledTimes(1);
    expect(res.created).toBe(2);
  });
});
