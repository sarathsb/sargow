import { subjectBreakdown } from './breakdown';

const row = (
  subjectId: string,
  selected: number,
  isCorrect: boolean | null,
  marksAwarded: number,
) => ({
  subjectId,
  subjectName: { en: subjectId },
  selected,
  isCorrect,
  marksAwarded,
  marks: 1,
});

describe('subjectBreakdown', () => {
  it('counts each subject apart, with negative marks', () => {
    const out = subjectBreakdown([
      row('gk', 1, true, 1),
      row('gk', 1, false, -0.33),
      row('gk', 1, false, -0.33),
      row('maths', 0, null, 0),
    ]);
    expect(out).toEqual([
      expect.objectContaining({
        subjectId: 'gk',
        correct: 1,
        wrong: 2,
        skipped: 0,
        score: 0.34,
        maxScore: 3,
      }),
      expect.objectContaining({ subjectId: 'maths', skipped: 1, score: 0 }),
    ]);
  });
});
