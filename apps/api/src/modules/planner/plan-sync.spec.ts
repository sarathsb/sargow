import { completeFromActivity } from './plan-sync';

const NOW = new Date('2027-01-05T05:00:00.000Z'); // 10:30 IST

function db(
  topicIds: string[] | null,
  pending: { id: string; relatedId: string }[] = [],
) {
  return {
    dailyStudyLog: {
      findUnique: jest.fn().mockResolvedValue(topicIds ? { topicIds } : null),
    },
    attempt: {
      findMany: jest.fn().mockResolvedValue([] as { quizId: string }[]),
    },
    plannerItem: {
      findMany: jest.fn().mockResolvedValue(pending),
      updateMany: jest.fn().mockResolvedValue({ count: pending.length }),
    },
  };
}

describe('completeFromActivity', () => {
  it('does nothing without a log or touched chapters', async () => {
    const none = db(null);
    expect(await completeFromActivity(none as never, 'u', NOW)).toBe(0);
    const empty = db([]);
    expect(await completeFromActivity(empty as never, 'u', NOW)).toBe(0);
    expect(none.plannerItem.findMany).not.toHaveBeenCalled();
    expect(empty.plannerItem.findMany).not.toHaveBeenCalled();
  });

  it('looks only at this learner, unfinished plan study items of touched chapters due by today', async () => {
    const d = db(['t1']);
    await completeFromActivity(d as never, 'u', NOW);
    expect(d.plannerItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId: 'u',
          planId: { not: null },
          plan: { status: 'ACTIVE' },
          status: 'PENDING',
          revision: false,
          relatedType: 'TOPIC',
          relatedId: { in: ['t1'] },
          scheduledAt: { lt: new Date('2027-01-05T18:30:00.000Z') },
        },
      }),
    );
  });

  it('ticks the quiz task of a quiz submitted today, even with no chapter read', async () => {
    const d = db(null, [{ id: 'q', relatedId: 'quiz1' }]);
    d.attempt.findMany.mockResolvedValue([{ quizId: 'quiz1' }]);
    expect(await completeFromActivity(d as never, 'u', NOW)).toBe(1);
    expect(d.plannerItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          relatedType: 'QUIZ',
          relatedId: { in: ['quiz1'] },
        }),
      }),
    );
  });

  it('ticks only the earliest item per chapter', async () => {
    const d = db(
      ['t1', 't2'],
      [
        { id: 'a', relatedId: 't1' },
        { id: 'b', relatedId: 't1' },
        { id: 'c', relatedId: 't2' },
      ],
    );
    d.plannerItem.updateMany.mockResolvedValue({ count: 2 });
    expect(await completeFromActivity(d as never, 'u', NOW)).toBe(2);
    expect(d.plannerItem.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['a', 'c'] }, userId: 'u' },
      data: { status: 'DONE' },
    });
  });
});
