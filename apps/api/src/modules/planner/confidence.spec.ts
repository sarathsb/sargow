import { confidenceFromAccuracy, suggestConfidence } from './confidence';

describe('confidence', () => {
  it('maps accuracy to 1..5', () => {
    expect(confidenceFromAccuracy(0, 20)).toBe(1);
    expect(confidenceFromAccuracy(6, 20)).toBe(2);
    expect(confidenceFromAccuracy(10, 20)).toBe(3);
    expect(confidenceFromAccuracy(14, 20)).toBe(4);
    expect(confidenceFromAccuracy(20, 20)).toBe(5);
    expect(confidenceFromAccuracy(0, 0)).toBe(3);
  });

  it('suggests only with enough attempts and a different rating', () => {
    const subjects = [
      { subjectId: 'a', confidence: 5 },
      { subjectId: 'b', confidence: 4 },
      { subjectId: 'c', confidence: 2 },
      { subjectId: 'd', confidence: 3 },
    ];
    const results = new Map([
      ['a', { attempted: 30, correct: 6 }], // 20% -> 2, learner says 5
      ['b', { attempted: 5, correct: 0 }], // too few attempts
      ['c', { attempted: 20, correct: 20 }], // 100% -> 5, learner says 2
      ['d', { attempted: 20, correct: 10 }], // 50% -> 3, same
    ]);
    expect(suggestConfidence(subjects, results)).toEqual([
      { subjectId: 'a', current: 5, suggested: 2, accuracy: 20, attempted: 30 },
      {
        subjectId: 'c',
        current: 2,
        suggested: 5,
        accuracy: 100,
        attempted: 20,
      },
    ]);
  });
});
