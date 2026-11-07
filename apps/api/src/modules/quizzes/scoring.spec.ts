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
