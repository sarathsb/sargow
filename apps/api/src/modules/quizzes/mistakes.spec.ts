import { NotFoundException } from '@nestjs/common';
import { nextCardState, recordMistakes, sameKeys } from './mistakes';
import { MistakesService } from './mistakes.service';

const day = (s: string) => new Date(`${s}T00:00:00.000Z`);
const today = day('2026-11-29');

describe('mistake card rules', () => {
  it('moves a due card 1, 7, 30 days, then clears it', () => {
    const seen: string[] = [];
    let card = { stage: 0, dueOn: today };
    let now = today;
    for (let i = 0; i < 3; i++) {
      const next = nextCardState(card, true, now);
      expect(next.resolved).toBe(false);
      seen.push(next.dueOn.toISOString().slice(0, 10));
      card = next;
      now = next.dueOn;
    }
    expect(seen).toEqual(['2026-11-30', '2026-12-07', '2027-01-06']);
    expect(nextCardState(card, true, now).resolved).toBe(true);
  });

  it('does not advance on early practice, and restarts on a wrong answer', () => {
    const later = { stage: 2, dueOn: day('2026-12-05') };
    expect(nextCardState(later, true, today)).toMatchObject({ stage: 2 });
    expect(nextCardState(later, false, today)).toEqual({
      stage: 0,
      dueOn: day('2026-11-30'),
      resolved: false,
    });
  });

  it('needs exactly the right keys', () => {
    expect(sameKeys(['B', 'A'], ['A', 'B'])).toBe(true);
    expect(sameKeys(['A'], ['A', 'B'])).toBe(false);
    expect(sameKeys(['A', 'A'], ['A', 'B'])).toBe(false);
  });

  it('reopens a cleared card when it is missed again', async () => {
    const updateMany = jest.fn();
    const createMany = jest.fn();
    const tx = { mistakeCard: { updateMany, createMany } } as never;
    await recordMistakes(tx, 'u', ['q1', 'q2'], today);

    expect(updateMany).toHaveBeenCalledWith({
      where: { userId: 'u', questionId: { in: ['q1', 'q2'] } },
      data: { stage: 0, dueOn: today, resolvedAt: null },
    });
    expect(createMany.mock.calls[0][0]).toMatchObject({ skipDuplicates: true });
    expect(createMany.mock.calls[0][0].data).toHaveLength(2);

    await recordMistakes(tx, 'u', [], today);
    expect(updateMany).toHaveBeenCalledTimes(1);
  });
});

describe('MistakesService', () => {
  it('only ever looks at the caller’s own open card', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const service = new MistakesService({
      mistakeCard: { findFirst },
    } as never);

    await expect(service.answer('me', 'q1', ['A'])).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(findFirst.mock.calls[0][0].where).toMatchObject({
      userId: 'me',
      questionId: 'q1',
      resolvedAt: null,
    });
  });
});
