import { isWithinSubmitGrace } from './scoring';
import { scoreAttemptAnswers } from './scoring';

describe('scoreAttemptAnswers', () => {
  it('subtracts negative marks for wrong answers and floors at zero', () => {
    const result = scoreAttemptAnswers({
      negativeMark: 0.25,
      answers: [
        {
          questionId: '1',
          selectedKeys: ['A'],
          marks: 1,
          correctKeys: ['A'],
          validOptionKeys: ['A', 'B'],
        },
        {
          questionId: '2',
          selectedKeys: ['B'],
          marks: 1,
          correctKeys: ['A'],
          validOptionKeys: ['A', 'B'],
        },
        {
          questionId: '3',
          selectedKeys: ['B'],
          marks: 1,
          correctKeys: ['A'],
          validOptionKeys: ['A', 'B'],
        },
        {
          questionId: '4',
          selectedKeys: [],
          marks: 1,
          correctKeys: ['A'],
          validOptionKeys: ['A', 'B'],
        },
      ],
    });
    expect(Number(result.score)).toBe(0.5);
    expect(result.correctCount).toBe(1);
    expect(result.wrongCount).toBe(2);
    expect(result.skippedCount).toBe(1);
  });

  it('ignores invalid option keys', () => {
    const result = scoreAttemptAnswers({
      negativeMark: 1,
      answers: [
        {
          questionId: '1',
          selectedKeys: ['Z'],
          marks: 2,
          correctKeys: ['A'],
          validOptionKeys: ['A', 'B'],
        },
      ],
    });
    expect(result.skippedCount).toBe(1);
    expect(Number(result.score)).toBe(0);
  });

  it('does not apply penalty when negativeMark is 0', () => {
    const result = scoreAttemptAnswers({
      negativeMark: 0,
      answers: [
        {
          questionId: '1',
          selectedKeys: ['A'],
          marks: 2,
          correctKeys: ['A'],
          validOptionKeys: ['A', 'B'],
        },
        {
          questionId: '2',
          selectedKeys: ['B'],
          marks: 2,
          correctKeys: ['A'],
          validOptionKeys: ['A', 'B'],
        },
      ],
    });
    expect(Number(result.score)).toBe(2);
  });
});

describe('submit grace', () => {
  const started = new Date('2026-11-30T10:00:00.000Z');
  const at = (seconds: number) => started.getTime() + seconds * 1000;

  it('accepts the auto-submit that lands just after the deadline', () => {
    expect(isWithinSubmitGrace(started, 60, at(61))).toBe(true);
    expect(isWithinSubmitGrace(started, 60, at(75))).toBe(true);
    expect(isWithinSubmitGrace(started, 60, at(76))).toBe(false);
  });

  it('has no deadline for untimed quizzes', () => {
    expect(isWithinSubmitGrace(started, null, at(10_000))).toBe(true);
  });
});
