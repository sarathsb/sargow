import {
  focusTopics,
  forgottenTopics,
  subjectStrength,
  TopicStat,
  weekCompare,
  weekPlanDays,
} from './coach';

const NOW = new Date('2026-12-20T10:00:00.000Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);

const stat = (over: Partial<TopicStat>): TopicStat => ({
  topicId: 't1',
  subjectId: 's1',
  name: { en: 'Alpha' },
  subjectName: { en: 'Physics' },
  trackSlug: 'class-10',
  attempted: 10,
  correct: 9,
  mistakesDue: 0,
  lastPractisedAt: NOW,
  ...over,
});

describe('focusTopics', () => {
  it('is empty for a new learner', () => {
    expect(focusTopics([], NOW)).toEqual([]);
  });

  it('takes weak chapters and those with mistakes due, worst first', () => {
    const result = focusTopics(
      [
        stat({ topicId: 'strong' }),
        stat({ topicId: 'weak', correct: 4, lastPractisedAt: daysAgo(12) }),
        stat({ topicId: 'due', mistakesDue: 2 }),
        stat({ topicId: 'few', attempted: 4, correct: 0 }),
      ],
      NOW,
    );
    expect(result.map((t) => t.topicId)).toEqual(['weak', 'due']);
    expect(result[0]).toMatchObject({
      accuracy: 40,
      mistakesDue: 0,
      idleDays: 12,
    });
  });

  it('gives no accuracy for mistakes without practice, and caps at three', () => {
    const only = stat({
      attempted: 0,
      correct: 0,
      mistakesDue: 1,
      lastPractisedAt: null,
    });
    expect(focusTopics([only], NOW)[0]).toMatchObject({
      accuracy: null,
      idleDays: 0,
    });
    const many = ['a', 'b', 'c', 'd'].map((topicId) =>
      stat({ topicId, mistakesDue: 1 }),
    );
    expect(focusTopics(many, NOW)).toHaveLength(3);
    expect(focusTopics(many, NOW, 7)).toHaveLength(4);
  });
});

describe('forgottenTopics', () => {
  it('lists strong chapters untouched for 14 days, oldest first', () => {
    const result = forgottenTopics(
      [
        stat({ topicId: 'recent', lastPractisedAt: daysAgo(13) }),
        stat({ topicId: 'old', lastPractisedAt: daysAgo(14) }),
        stat({ topicId: 'older', lastPractisedAt: daysAgo(30) }),
        stat({ topicId: 'weak', correct: 2, lastPractisedAt: daysAgo(30) }),
      ],
      NOW,
    );
    expect(result.map((t) => t.topicId)).toEqual(['older', 'old']);
  });
});

describe('subjectStrength', () => {
  it('levels each subject and counts coverage', () => {
    const result = subjectStrength(
      [
        stat({ topicId: 'a', attempted: 10, correct: 5 }),
        stat({ topicId: 'b', attempted: 10, correct: 8 }),
        stat({ topicId: 'c', subjectId: 's2', attempted: 9, correct: 9 }),
      ],
      new Map([
        ['s1', 8],
        ['s2', 3],
      ]),
    );
    expect(result).toEqual([
      expect.objectContaining({
        subjectId: 's1',
        accuracy: 65,
        level: 'AVERAGE',
        practised: 2,
        total: 8,
      }),
      expect.objectContaining({ subjectId: 's2', level: 'UNKNOWN' }),
    ]);
  });
});

describe('weekCompare', () => {
  it('splits the last 14 IST days, counting late night on the IST day', () => {
    // 19:00 UTC on the 20th is already the 21st in India.
    const late = new Date('2026-12-20T19:00:00.000Z');
    const log = (day: string, activeSeconds: number) => ({
      date: new Date(`${day}T00:00:00.000Z`),
      activeSeconds,
      questionsAnswered: 4,
      correctCount: 3,
    });
    const week = weekCompare(
      [log('2026-12-21', 600), log('2026-12-15', 60), log('2026-12-14', 120)],
      late,
    );
    expect(week.current).toEqual({ minutes: 11, questions: 8, accuracy: 75 });
    expect(week.previous).toEqual({ minutes: 2, questions: 4, accuracy: 75 });
    expect(weekCompare([], late).current.accuracy).toBeNull();
  });
});

describe('weekPlanDays', () => {
  it('cycles the chapters over seven days', () => {
    expect(weekPlanDays(['a', 'b'])).toEqual([
      'a',
      'b',
      'a',
      'b',
      'a',
      'b',
      'a',
    ]);
    expect(weekPlanDays([])).toEqual([]);
  });
});
