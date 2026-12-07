import { NotificationKind } from '@prisma/client';
import { NotificationsService } from './notifications.service';

function build() {
  const prisma: any = {
    notification: { createMany: jest.fn().mockResolvedValue({ count: 2 }) },
    deviceToken: {
      findMany: jest.fn().mockResolvedValue([{ token: 't1' }]),
      updateMany: jest.fn(),
    },
    userPreference: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const fcm: any = {
    sendToTokens: jest.fn().mockResolvedValue({
      successCount: 1,
      failureCount: 0,
      invalidTokens: [],
    }),
  };
  const service = new NotificationsService(
    prisma,
    fcm,
    {} as never,
    {} as never,
  );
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
    const tx: any = {
      notification: { createMany: jest.fn().mockResolvedValue({}) },
    };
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

describe('NotificationsService bilingual rows (recipient language)', () => {
  const bilingual = {
    userIds: ['u-en', 'u-ml'],
    kind: NotificationKind.GENERAL,
    title: { en: 'Family', ml: 'കുടുംബം' },
    body: { en: 'Amma joined', ml: 'Amma ചേർന്നു' },
    data: { route: '/home' },
  };

  function buildLang() {
    const { service, prisma, fcm } = build();
    prisma.deviceToken.findMany.mockResolvedValue([
      { token: 'tok-en', userId: 'u-en' },
      { token: 'tok-ml', userId: 'u-ml' },
    ]);
    prisma.userPreference = {
      // First call: push preferences (none); second: Malayalam readers.
      findMany: jest
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ userId: 'u-ml', preferMalayalam: true }]),
    };
    return { service, prisma, fcm };
  }

  it('stores both languages in the row', async () => {
    const { service } = buildLang();
    const tx: any = { notification: { createMany: jest.fn() } };
    await service.createNotificationRows(tx, bilingual);
    const data = tx.notification.createMany.mock.calls[0][0].data;
    expect(data[0].title).toEqual({ en: 'Family', ml: 'കുടുംബം' });
    expect(data[0].body).toEqual({ en: 'Amma joined', ml: 'Amma ചേർന്നു' });
  });

  it('a plain string is still stored under en', async () => {
    const { service } = build();
    const tx: any = { notification: { createMany: jest.fn() } };
    await service.createNotificationRows(tx, params);
    const data = tx.notification.createMany.mock.calls[0][0].data;
    expect(data[0].title).toEqual({ en: 'T' });
  });

  it('pushes Malayalam to an ml recipient and English otherwise', async () => {
    const { service, fcm } = buildLang();
    const tx: any = { notification: { createMany: jest.fn() } };
    const rows = await service.createNotificationRows(tx, bilingual);
    const push = await service.pushForRows(rows);
    expect(fcm.sendToTokens).toHaveBeenCalledTimes(2);
    expect(fcm.sendToTokens).toHaveBeenCalledWith(
      expect.objectContaining({
        tokens: ['tok-en'],
        title: 'Family',
        body: 'Amma joined',
      }),
    );
    expect(fcm.sendToTokens).toHaveBeenCalledWith(
      expect.objectContaining({
        tokens: ['tok-ml'],
        title: 'കുടുംബം',
        body: 'Amma ചേർന്നു',
      }),
    );
    expect(push.successCount).toBe(2);
  });
});

describe('NotificationsService learner push preferences (FR-NTF-01)', () => {
  const pref = (userId: string, extra: object) => ({
    userId,
    mutedPushKinds: [],
    quietFromHour: null,
    quietUntilHour: null,
    ...extra,
  });

  it('skips the push for a learner who muted the kind, inbox untouched', async () => {
    const { service, prisma } = build();
    prisma.userPreference.findMany.mockResolvedValue([
      pref('u1', { mutedPushKinds: [NotificationKind.EXAM_REMINDER] }),
    ]);
    await service.pushForRows({
      userIds: ['u1', 'u2'],
      kind: NotificationKind.EXAM_REMINDER,
      title: { en: 'T' },
      body: { en: 'B' },
    });
    expect(prisma.deviceToken.findMany.mock.calls[0][0].where.userId).toEqual({
      in: ['u2'],
    });
  });

  it('never mutes SYSTEM pushes', async () => {
    const { service, prisma } = build();
    prisma.userPreference.findMany.mockResolvedValue([
      pref('u1', { mutedPushKinds: [NotificationKind.SYSTEM] }),
    ]);
    await service.pushForRows({
      userIds: ['u1'],
      kind: NotificationKind.SYSTEM,
      title: { en: 'T' },
      body: { en: 'B' },
    });
    expect(prisma.deviceToken.findMany).toHaveBeenCalled();
  });

  it('sends nothing when every recipient is muted', async () => {
    const { service, prisma, fcm } = build();
    prisma.userPreference.findMany.mockResolvedValue([
      pref('u1', { mutedPushKinds: [NotificationKind.RESULT] }),
    ]);
    const push = await service.pushForRows({
      userIds: ['u1'],
      kind: NotificationKind.RESULT,
      title: { en: 'T' },
      body: { en: 'B' },
    });
    expect(fcm.sendToTokens).not.toHaveBeenCalled();
    expect(push.successCount).toBe(0);
  });
});
