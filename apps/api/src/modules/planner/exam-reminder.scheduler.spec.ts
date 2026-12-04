jest.mock('@nestjs/schedule', () => ({ Cron: () => () => undefined }));

import { ExamReminderScheduler } from './exam-reminder.scheduler';

const NOW = new Date('2027-03-07T02:30:00.000Z'); // 08:00 IST

function setup(existing: unknown = null) {
  const tx = {
    $executeRaw: jest.fn(),
    notification: { findFirst: jest.fn().mockResolvedValue(existing) },
  };
  const findMany = jest
    .fn()
    .mockResolvedValueOnce([
      {
        id: 'p1',
        userId: 'u1',
        subjects: [
          { subject: { name: { en: 'Physics', ml: 'ഭൗതികശാസ്ത്രം' } } },
        ],
      },
    ])
    .mockResolvedValue([]);
  const prisma = {
    studyPlan: { findMany },
    $transaction: jest.fn((run: (t: typeof tx) => unknown) => run(tx)),
  };
  const notifications = {
    createNotificationRows: jest.fn().mockResolvedValue({ userIds: ['u1'] }),
    pushForRows: jest.fn(),
  };
  return {
    findMany,
    notifications,
    scheduler: new ExamReminderScheduler(
      prisma as never,
      notifications as never,
    ),
  };
}

describe('exam reminders', () => {
  it('looks for exams two IST days ahead and sends one reminder', async () => {
    const t = setup();
    await expect(t.scheduler.remind('morning', NOW)).resolves.toEqual({
      sent: 1,
    });
    expect(t.findMany.mock.calls[0][0].where.subjects.some.examDate).toEqual(
      new Date('2027-03-09T00:00:00.000Z'),
    );
    expect(
      t.notifications.createNotificationRows.mock.calls[0][1],
    ).toMatchObject({
      userIds: ['u1'],
      data: { reminderKey: 'exam:u1:2027-03-07:morning' },
    });
    expect(t.notifications.pushForRows).toHaveBeenCalledTimes(1);
  });

  it('does not send the same slot twice', async () => {
    const t = setup({ id: 'n1' });
    await expect(t.scheduler.remind('morning', NOW)).resolves.toEqual({
      sent: 0,
    });
    expect(t.notifications.pushForRows).not.toHaveBeenCalled();
  });
});
