import { ContentStatus } from '@prisma/client';
jest.mock('@nestjs/schedule', () => ({ Cron: () => () => undefined }));
import { ExamNoticesService } from './exam-notices.service';
import { reminderDates, reminderText } from './notice-reminders';

const now = new Date('2026-12-04T06:00:00Z');

function setup(existing: unknown = null) {
  const tx = {
    $executeRaw: jest.fn(),
    notification: { findFirst: jest.fn().mockResolvedValue(existing) },
  };
  const prisma = {
    examNotice: {
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
    },
    examNoticeFollow: { upsert: jest.fn(), deleteMany: jest.fn() },
    $transaction: jest.fn((run: (t: typeof tx) => unknown) => run(tx)),
  };
  const notifications = {
    createNotificationRows: jest.fn().mockResolvedValue({ userIds: ['u1'] }),
    pushForRows: jest.fn(),
  };
  const service = new ExamNoticesService(
    prisma as never,
    notifications as never,
    { log: jest.fn() } as never,
  );
  return { prisma, notifications, service };
}

describe('exam notices', () => {
  it('reminds 3 days and 1 day before', () => {
    expect(
      reminderDates(new Date('2026-12-04T00:00:00Z')).map((d) =>
        d.toISOString().slice(0, 10),
      ),
    ).toEqual(['2026-12-07', '2026-12-05']);
    expect(reminderText('EXAM', { en: 'LDC' }, 1)).toMatchObject({
      title: { en: 'Exam day: tomorrow' },
      body: { en: 'LDC', ml: 'LDC' },
    });
  });

  it('cannot follow a draft notice', async () => {
    const { service, prisma } = setup();
    await expect(service.follow('u1', 'n1')).rejects.toThrow('not found');
    expect(prisma.examNotice.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'n1', status: ContentStatus.PUBLISHED },
      }),
    );
    expect(prisma.examNoticeFollow.upsert).not.toHaveBeenCalled();
  });

  it('removes only the learner own follow', async () => {
    const { service, prisma } = setup();
    await service.unfollow('u1', 'n1');
    expect(prisma.examNoticeFollow.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1', noticeId: 'n1' },
    });
  });

  it.each([
    [null, 1],
    [{ id: 'sent' }, 0],
  ])('sends each reminder once (%p)', async (existing, sent) => {
    const { service, prisma, notifications } = setup(existing);
    prisma.examNotice.findMany.mockResolvedValue([
      {
        id: 'n1',
        kind: 'APPLY_LAST',
        title: { en: 'LDC' },
        date: new Date('2026-12-07T00:00:00Z'),
        follows: [{ userId: 'u1' }],
      },
    ]);
    await expect(service.remind(now)).resolves.toEqual({ sent });
    expect(notifications.pushForRows).toHaveBeenCalledTimes(sent);
  });
});
