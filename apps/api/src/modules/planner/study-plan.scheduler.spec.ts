jest.mock('@nestjs/schedule', () => ({ Cron: () => () => undefined }));
import { StudyPlanScheduler } from './study-plan.scheduler';

describe('StudyPlanScheduler', () => {
  it('re-plans each learner with missed work, once, and keeps going after a failure', async () => {
    const findMany = jest
      .fn()
      .mockResolvedValueOnce([{ userId: 'u1' }, { userId: 'u2' }])
      .mockResolvedValueOnce([]);
    const replan = jest
      .fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({});
    const s = new StudyPlanScheduler(
      { plannerItem: { findMany } } as never,
      { replan } as never,
    );
    const now = new Date('2027-01-05T22:00:00.000Z');
    expect(await s.replanMissed(now)).toEqual({ replanned: 1, failed: 1 });
    expect(replan).toHaveBeenCalledTimes(2);
    expect(findMany.mock.calls[0][0].where).toMatchObject({
      status: 'PENDING',
      planId: { not: null },
      plan: { status: 'ACTIVE' },
    });
    expect(findMany.mock.calls[1][0].where.userId).toEqual({ gt: 'u2' });
  });
});
