import {
  attemptSeconds,
  displayStreak,
  lastStudyDays,
  nextStreak,
  nextStreakWithShields,
  MAX_STREAK_SHIELDS,
  recordAttemptTracking,
  studyDay,
  studyDayBounds,
  topicScores,
} from './learner-tracking';

const day = (s: string) => new Date(`${s}T00:00:00.000Z`);

describe('studyDay', () => {
  it('rolls over at midnight IST, not UTC', () => {
    expect(studyDay(new Date('2026-11-07T18:29:00.000Z'))).toEqual(
      day('2026-11-07'),
    );
    expect(studyDay(new Date('2026-11-07T18:30:00.000Z'))).toEqual(
      day('2026-11-08'),
    );
  });
});

describe('nextStreak', () => {
  const state = (
    currentStreak: number,
    longestStreak: number,
    last: string,
  ) => ({
    currentStreak,
    longestStreak,
    lastActivityDate: day(last),
  });

  it('starts at 1 for a first activity', () => {
    expect(nextStreak(null, day('2026-11-07'))).toMatchObject({
      currentStreak: 1,
      longestStreak: 1,
    });
  });

  it('does not change on a second activity the same day', () => {
    expect(
      nextStreak(state(4, 9, '2026-11-07'), day('2026-11-07')),
    ).toMatchObject({
      currentStreak: 4,
      longestStreak: 9,
    });
  });

  it('grows on the next day and raises the longest streak', () => {
    expect(nextStreak(state(4, 4, '2026-11-06'), day('2026-11-07'))).toEqual({
      currentStreak: 5,
      longestStreak: 5,
      lastActivityDate: day('2026-11-07'),
    });
  });

  it('continues across a month end', () => {
    expect(
      nextStreak(state(2, 2, '2026-10-31'), day('2026-11-01')).currentStreak,
    ).toBe(3);
  });

  it('resets after a missed day but keeps the longest streak', () => {
    expect(
      nextStreak(state(4, 9, '2026-11-05'), day('2026-11-07')),
    ).toMatchObject({
      currentStreak: 1,
      longestStreak: 9,
    });
  });

  it('ignores an activity older than the last one', () => {
    expect(
      nextStreak(state(4, 9, '2026-11-07'), day('2026-11-06')),
    ).toMatchObject({
      currentStreak: 4,
      lastActivityDate: day('2026-11-07'),
    });
  });
});

describe('displayStreak', () => {
  const streak = (last: string) => ({
    currentStreak: 5,
    lastActivityDate: day(last),
  });
  const now = new Date('2026-11-07T06:00:00.000Z');

  it('shows the streak when active today or yesterday', () => {
    expect(displayStreak(streak('2026-11-07'), now)).toBe(5);
    expect(displayStreak(streak('2026-11-06'), now)).toBe(5);
  });

  it('shows 0 after a missed day, or with no activity', () => {
    expect(displayStreak(streak('2026-11-05'), now)).toBe(0);
    expect(displayStreak(null, now)).toBe(0);
    expect(
      displayStreak({ currentStreak: 0, lastActivityDate: null }, now),
    ).toBe(0);
  });
});

describe('topicScores', () => {
  it('scales mastery by how many questions were answered', () => {
    expect(topicScores(1, 1)).toEqual({ accuracy: 100, masteryScore: 5 });
    expect(topicScores(15, 20)).toEqual({ accuracy: 75, masteryScore: 75 });
    expect(topicScores(30, 40)).toEqual({ accuracy: 75, masteryScore: 75 });
    expect(topicScores(0, 0)).toEqual({ accuracy: 0, masteryScore: 0 });
  });
});

describe('attemptSeconds', () => {
  const startedAt = new Date('2026-11-07T10:00:00.000Z');
  const submittedAt = new Date('2026-11-07T10:05:00.000Z');

  it('measures elapsed time and caps it at the time limit', () => {
    expect(attemptSeconds({ startedAt, submittedAt, durationSec: null })).toBe(
      300,
    );
    expect(attemptSeconds({ startedAt, submittedAt, durationSec: 120 })).toBe(
      120,
    );
    expect(
      attemptSeconds({ startedAt, submittedAt: null, durationSec: 120 }),
    ).toBe(0);
  });
});

describe('recordAttemptTracking', () => {
  function fakeTx() {
    return {
      $queryRaw: jest.fn().mockResolvedValue([]),
      $executeRaw: jest.fn().mockResolvedValue(1),
      userStreak: {
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: jest.fn().mockResolvedValue({}),
      },
      userTopicProgress: {
        upsert: jest.fn().mockImplementation(({ create }) =>
          Promise.resolve({
            id: `row-${create.topicId}`,
            correctCount: create.correctCount,
            questionsAttempted: create.questionsAttempted,
          }),
        ),
        update: jest.fn().mockResolvedValue({}),
      },
    };
  }
  const base = {
    userId: 'u1',
    submittedAt: new Date('2026-11-07T10:00:00.000Z'),
    timeTakenSec: 100,
  };

  it('does nothing when every question was skipped', async () => {
    const tx = fakeTx();
    await recordAttemptTracking(tx as never, {
      ...base,
      answers: [{ topicId: 't1', isCorrect: null }],
    });
    expect(tx.userStreak.upsert).not.toHaveBeenCalled();
    expect(tx.userTopicProgress.upsert).not.toHaveBeenCalled();
    expect(tx.$executeRaw).not.toHaveBeenCalled();
  });

  it('counts answered questions per topic and ignores skipped ones', async () => {
    const tx = fakeTx();
    await recordAttemptTracking(tx as never, {
      ...base,
      answers: [
        { topicId: 't2', isCorrect: true },
        { topicId: 't1', isCorrect: true },
        { topicId: 't1', isCorrect: false },
        { topicId: 't1', isCorrect: null },
        { topicId: null, isCorrect: true },
      ],
    });

    expect(tx.userStreak.upsert.mock.calls[0][0].update.currentStreak).toBe(1);
    const upserts = tx.userTopicProgress.upsert.mock.calls.map((c) => c[0]);
    expect(upserts.map((u) => u.create.topicId)).toEqual(['t1', 't2']);
    expect(upserts[0].create).toMatchObject({
      questionsAttempted: 2,
      correctCount: 1,
      wrongCount: 1,
      timeSpentSec: 50,
    });
    expect(upserts[0].update.correctCount).toEqual({ increment: 1 });
    expect(tx.userTopicProgress.update.mock.calls[0][0]).toEqual({
      where: { id: 'row-t1' },
      data: { accuracy: 50, masteryScore: 5 },
    });
  });

  it('updates the streak even when questions have no topic', async () => {
    const tx = fakeTx();
    await recordAttemptTracking(tx as never, {
      ...base,
      answers: [{ topicId: null, isCorrect: false }],
    });
    expect(tx.userStreak.upsert).toHaveBeenCalledTimes(1);
    expect(tx.userTopicProgress.upsert).not.toHaveBeenCalled();
  });
});

describe('studyDayBounds', () => {
  it('spans IST midnight to next IST midnight as UTC instants', () => {
    const before = studyDayBounds(new Date('2026-11-07T18:29:00.000Z'));
    expect(before.start.toISOString()).toBe('2026-11-06T18:30:00.000Z');
    expect(before.end.toISOString()).toBe('2026-11-07T18:30:00.000Z');
    const after = studyDayBounds(new Date('2026-11-07T18:31:00.000Z'));
    expect(after.start.toISOString()).toBe('2026-11-07T18:30:00.000Z');
    expect(after.end.toISOString()).toBe('2026-11-08T18:30:00.000Z');
  });
});

describe('lastStudyDays', () => {
  it('returns n study days oldest to newest ending today', () => {
    const days = lastStudyDays(7, new Date('2026-11-22T04:30:00.000Z'));
    expect(days).toHaveLength(7);
    expect(days[0]).toEqual(day('2026-11-16'));
    expect(days[6]).toEqual(day('2026-11-22'));
  });
  it('rolls at the IST boundary', () => {
    const days = lastStudyDays(2, new Date('2026-11-07T18:31:00.000Z'));
    expect(days).toEqual([day('2026-11-07'), day('2026-11-08')]);
  });
});

describe('streak shields', () => {
  const st = (currentStreak: number, shields: number, last: string) => ({
    currentStreak,
    longestStreak: currentStreak,
    lastActivityDate: day(last),
    shields,
  });

  it('earns a shield every 7th day of a streak', () => {
    const next = nextStreakWithShields(
      st(6, 0, '2026-11-06'),
      day('2026-11-07'),
    );
    expect(next.currentStreak).toBe(7);
    expect(next.shields).toBe(1);
    const mid = nextStreakWithShields(
      st(7, 1, '2026-11-07'),
      day('2026-11-08'),
    );
    expect(mid.shields).toBe(1);
  });

  it('never holds more than the maximum', () => {
    const next = nextStreakWithShields(
      st(13, MAX_STREAK_SHIELDS, '2026-11-13'),
      day('2026-11-14'),
    );
    expect(next.shields).toBe(MAX_STREAK_SHIELDS);
  });

  it('a shield covers one missed day and keeps the streak going', () => {
    const next = nextStreakWithShields(
      st(9, 1, '2026-11-09'),
      day('2026-11-11'),
    );
    expect(next.currentStreak).toBe(10);
    expect(next.shields).toBe(0);
  });

  it('without a shield a missed day resets the streak and keeps the longest', () => {
    const next = nextStreakWithShields(
      st(9, 0, '2026-11-09'),
      day('2026-11-11'),
    );
    expect(next.currentStreak).toBe(1);
    expect(next.longestStreak).toBe(9);
  });

  it('too few shields for the missed days: reset, shields untouched', () => {
    const next = nextStreakWithShields(
      st(9, 1, '2026-11-09'),
      day('2026-11-12'),
    );
    expect(next.currentStreak).toBe(1);
    expect(next.shields).toBe(1);
  });

  it('two shields cover two missed days', () => {
    const next = nextStreakWithShields(
      st(9, 2, '2026-11-09'),
      day('2026-11-12'),
    );
    expect(next.currentStreak).toBe(10);
    expect(next.shields).toBe(0);
  });

  it('a second activity the same day changes nothing', () => {
    const prev = st(9, 1, '2026-11-09');
    expect(nextStreakWithShields(prev, day('2026-11-09'))).toEqual(prev);
  });

  it('a first activity starts at 1 with no shields', () => {
    const next = nextStreakWithShields(null, day('2026-11-09'));
    expect(next.currentStreak).toBe(1);
    expect(next.shields).toBe(0);
  });

  it('the shown streak survives a gap the shields can cover', () => {
    const now = new Date('2026-11-11T05:00:00.000Z');
    const base = { currentStreak: 9, lastActivityDate: day('2026-11-09') };
    expect(displayStreak({ ...base, shields: 1 }, now)).toBe(9);
    expect(displayStreak({ ...base, shields: 0 }, now)).toBe(0);
    const later = new Date('2026-11-12T05:00:00.000Z');
    expect(displayStreak({ ...base, shields: 1 }, later)).toBe(0);
  });
});
