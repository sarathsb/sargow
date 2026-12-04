import { finalPlanDays } from './coach';

describe('finalPlanDays', () => {
  const ids = ['a', 'b', 'c'];

  it('puts weak chapters first, then most asked, and a paper every 7th day', () => {
    const days = finalPlanDays(ids, ['c'], ['b', 'c', 'gone']);
    expect(days).toHaveLength(30);
    expect(days.slice(0, 3)).toEqual(
      ['c', 'b', 'a'].map((topicId) => ({ paper: false, topicId })),
    );
    expect(days.filter((d) => d.paper)).toHaveLength(4);
    expect(days[6]).toEqual({ paper: true });
  });

  it('is empty for a track without chapters', () => {
    expect(finalPlanDays([], ['a'], [])).toEqual([]);
  });
});
