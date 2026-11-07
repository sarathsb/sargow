import { NotificationKind } from '@prisma/client';
import { QUEUE_NAMES } from '../queue/queue.constants';
import { NotificationsService } from './notifications.service';

describe('NotificationsService queue routing', () => {
  it('enqueues small audiences on notifications queue when Redis enabled', async () => {
    const enqueue = jest.fn().mockResolvedValue({
      queued: true,
      jobId: 'announce-a1',
    });
    const service = new NotificationsService(
      {
        announcement: {
          findUniqueOrThrow: jest.fn().mockResolvedValue({
            id: 'a1',
            organizationId: 'org-1',
            title: 'T',
            body: 'B',
            audience: 'ALL_MEMBERS',
          }),
        },
        organizationMembership: {
          findMany: jest
            .fn()
            .mockResolvedValue([{ userId: 'u1' }, { userId: 'u2' }]),
        },
      } as never,
      { sendToTokens: jest.fn() } as never,
      { log: jest.fn() } as never,
      { isEnabled: () => true, enqueue } as never,
    );

    const result = await service.deliverAnnouncement('a1');
    expect(result).toMatchObject({
      queued: true,
      queue: QUEUE_NAMES.NOTIFICATIONS,
      audience: 2,
    });
    expect(enqueue).toHaveBeenCalledWith(
      QUEUE_NAMES.NOTIFICATIONS,
      'announce',
      expect.objectContaining({
        kind: NotificationKind.ANNOUNCEMENT,
        userIds: ['u1', 'u2'],
      }),
      expect.objectContaining({ jobId: 'announce-a1' }),
    );
  });

  it('enqueues large audiences on campaigns queue in chunks', async () => {
    const enqueue = jest.fn().mockResolvedValue({ queued: true });
    const userIds = Array.from({ length: 30 }, (_, i) => `u${i}`);
    const service = new NotificationsService(
      {
        announcement: {
          findUniqueOrThrow: jest.fn().mockResolvedValue({
            id: 'a2',
            organizationId: 'org-1',
            title: 'T',
            body: 'B',
            audience: 'ALL_MEMBERS',
          }),
        },
        organizationMembership: {
          findMany: jest
            .fn()
            .mockResolvedValue(userIds.map((userId) => ({ userId }))),
        },
      } as never,
      { sendToTokens: jest.fn() } as never,
      { log: jest.fn() } as never,
      { isEnabled: () => true, enqueue } as never,
    );

    const result = await service.deliverAnnouncement('a2');
    expect(result).toMatchObject({
      queued: true,
      queue: QUEUE_NAMES.CAMPAIGNS,
      audience: 30,
    });
    expect(enqueue).toHaveBeenCalledWith(
      QUEUE_NAMES.CAMPAIGNS,
      'announce-chunk',
      expect.objectContaining({ userIds: expect.any(Array) }),
    );
  });
});
