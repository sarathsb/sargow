import {
  GenInput,
  GenResult,
  GenSubject,
  addDays,
  dayCapacityMin,
  generatePlan,
} from './plan-generator';

const topics = (p: string, n: number) =>
  Array.from({ length: n }, (_, i) => `${p}${i + 1}`);

const subject = (
  over: Partial<GenSubject> & { subjectId: string },
): GenSubject => ({
  confidence: 3,
  examDate: null,
  topicIds: topics(over.subjectId, 6),
  ...over,
});

// 2027-01-04 is a Monday.
const base = (over: Partial<GenInput> = {}): GenInput => ({
  today: '2027-01-04',
  startsOn: '2027-01-04',
  endsOn: '2027-02-28',
  weekdayHours: 2,
  holidayHours: 4,
  saturdayHoliday: false,
  breaks: [],
  subjects: [subject({ subjectId: 'A' }), subject({ subjectId: 'B' })],
  ...over,
});

const minutes = (items: { durationMin: number }[]) =>
  items.reduce((n, i) => n + i.durationMin, 0);

describe('dayCapacityMin', () => {
  const cfg = base();
  it('uses weekday hours Monday to Friday and holiday hours on Sunday', () => {
    expect(dayCapacityMin('2027-01-04', cfg)).toBe(120); // Mon
    expect(dayCapacityMin('2027-01-10', cfg)).toBe(240); // Sun
  });
  it('treats Saturday as a holiday only when asked', () => {
    expect(dayCapacityMin('2027-01-09', cfg)).toBe(120);
    expect(
      dayCapacityMin('2027-01-09', { ...cfg, saturdayHoliday: true }),
    ).toBe(240);
  });
  it('gives vacation, practical and model exam days no time, study leave holiday time', () => {
    const day = '2027-01-05';
    for (const kind of ['VACATION', 'PRACTICAL', 'MODEL_EXAM'] as const) {
      expect(
        dayCapacityMin(day, { ...cfg, breaks: [{ kind, from: day, to: day }] }),
      ).toBe(0);
    }
    expect(
      dayCapacityMin(day, {
        ...cfg,
        breaks: [{ kind: 'STUDY_LEAVE', from: day, to: day }],
      }),
    ).toBe(240);
  });
  it('gives the weekly rest day no time', () => {
    expect(dayCapacityMin('2027-01-10', { ...cfg, restDay: 0 })).toBe(0);
    expect(dayCapacityMin('2027-01-04', { ...cfg, restDay: 0 })).toBe(120);
  });
  it('caps hours and rounds down to whole slots', () => {
    expect(dayCapacityMin('2027-01-04', { ...cfg, weekdayHours: 30 })).toBe(
      720,
    );
    expect(dayCapacityMin('2027-01-04', { ...cfg, weekdayHours: 1.4 })).toBe(
      60,
    );
  });
});

describe('generatePlan', () => {
  it('uses exactly the time available, no more', () => {
    const r = generatePlan(base());
    let expected = 0;
    for (let d = '2027-01-04'; d <= '2027-02-28'; d = addDays(d, 1)) {
      expected += dayCapacityMin(d, base());
    }
    expect(minutes(r.items)).toBe(expected);
  });

  it('is deterministic', () => {
    expect(generatePlan(base())).toEqual(generatePlan(base()));
  });

  it('plans nothing before today or on break days', () => {
    const r = generatePlan(
      base({
        today: '2027-01-11',
        breaks: [{ kind: 'VACATION', from: '2027-01-18', to: '2027-01-24' }],
      }),
    );
    expect(r.items.every((i) => i.date >= '2027-01-11')).toBe(true);
    expect(
      r.items.some((i) => i.date >= '2027-01-18' && i.date <= '2027-01-24'),
    ).toBe(false);
  });

  it('never schedules a subject on or after its own exam date', () => {
    const r = generatePlan(
      base({
        subjects: [
          subject({ subjectId: 'A', examDate: '2027-02-10' }),
          subject({ subjectId: 'B', examDate: '2027-02-25' }),
        ],
      }),
    );
    expect(
      r.items
        .filter((i) => i.subjectId === 'A')
        .every((i) => i.date < '2027-02-10'),
    ).toBe(true);
    expect(
      r.items
        .filter((i) => i.subjectId === 'B')
        .every((i) => i.date < '2027-02-25'),
    ).toBe(true);
    // After A's exam, all time goes to B.
    expect(
      r.items.some((i) => i.subjectId === 'B' && i.date >= '2027-02-10'),
    ).toBe(true);
  });

  it('gives a weak subject more time than a strong one of the same size', () => {
    const r = generatePlan(
      base({
        subjects: [
          subject({ subjectId: 'weak', confidence: 1 }),
          subject({ subjectId: 'strong', confidence: 5 }),
        ],
      }),
    );
    const weak = minutes(r.items.filter((i) => i.subjectId === 'weak'));
    const strong = minutes(r.items.filter((i) => i.subjectId === 'strong'));
    expect(weak).toBeGreaterThan(strong * 3);
  });

  it('gives a bigger subject more time at equal confidence', () => {
    const r = generatePlan(
      base({
        subjects: [
          subject({ subjectId: 'big', topicIds: topics('big', 12) }),
          subject({ subjectId: 'small', topicIds: topics('small', 4) }),
        ],
      }),
    );
    expect(
      minutes(r.items.filter((i) => i.subjectId === 'big')),
    ).toBeGreaterThan(minutes(r.items.filter((i) => i.subjectId === 'small')));
  });

  it('studies chapters in order, then revises in the last 10 days before the exam', () => {
    const r = generatePlan(
      base({ subjects: [subject({ subjectId: 'A', examDate: '2027-02-20' })] }),
    );
    const study = r.items.filter((i) => !i.revision).map((i) => i.topicId);
    const firstSeen = [...new Set(study)];
    expect(firstSeen).toEqual(topics('A', 6));
    expect(study).toEqual([...study].sort());
    const rev = r.items.filter((i) => i.revision);
    expect(rev.length).toBeGreaterThan(0);
    expect(
      rev.every((i) => i.date >= '2027-02-10' && i.date < '2027-02-20'),
    ).toBe(true);
    expect(
      r.items.filter((i) => !i.revision).every((i) => i.date < '2027-02-10'),
    ).toBe(true);
  });

  it('reports subjects with no chapters and chapters that do not fit', () => {
    const none = generatePlan(
      base({
        subjects: [
          subject({ subjectId: 'A' }),
          subject({ subjectId: 'E', topicIds: [] }),
        ],
      }),
    );
    expect(none.subjectsWithoutTopics).toEqual(['E']);

    const tight = generatePlan(
      base({
        endsOn: '2027-01-05',
        weekdayHours: 1,
        subjects: [subject({ subjectId: 'A', topicIds: topics('A', 10) })],
      }),
    );
    // 2 days x 1 hour = 4 slots for 10 chapters.
    expect(tight.uncoveredTopicIds.length).toBe(6);
  });

  it('does not study finished chapters again in a re-plan, but still revises them', () => {
    const r = generatePlan(
      base({
        subjects: [
          subject({
            subjectId: 'A',
            examDate: '2027-02-20',
            doneTopicIds: ['A1', 'A2', 'A3'],
          }),
        ],
      }),
    );
    const study = new Set(
      r.items.filter((i) => !i.revision).map((i) => i.topicId),
    );
    expect([...study].sort()).toEqual(['A4', 'A5', 'A6']);
    const revised = new Set(
      r.items.filter((i) => i.revision).map((i) => i.topicId),
    );
    expect(revised.has('A1')).toBe(true);
    expect(r.uncoveredTopicIds).toEqual([]);
  });

  it('is all revision when every chapter is already done', () => {
    const r = generatePlan(
      base({
        subjects: [subject({ subjectId: 'A', doneTopicIds: topics('A', 6) })],
      }),
    );
    expect(r.items.length).toBeGreaterThan(0);
    expect(r.items.every((i) => i.revision)).toBe(true);
  });

  it('returns nothing when the plan window is over', () => {
    const r = generatePlan(base({ today: '2027-03-01' }));
    expect(r.items).toEqual([]);
  });
});

describe('revision quizzes', () => {
  const input = {
    today: '2027-01-04',
    startsOn: '2027-01-04',
    endsOn: '2027-01-31',
    weekdayHours: 2,
    holidayHours: 2,
    saturdayHoliday: false,
    breaks: [],
    subjects: [
      {
        subjectId: 's',
        confidence: 3,
        examDate: '2027-02-01',
        topicIds: ['a', 'b'],
        quizTopicIds: ['a'],
      },
    ],
  };

  it('puts one quiz in revision for a chapter that has one, without adding time', () => {
    const items = generatePlan(input).items;
    const plain = generatePlan({
      ...input,
      subjects: [{ ...input.subjects[0], quizTopicIds: [] }],
    }).items;
    const quizzes = items.filter((i) => i.quiz);
    expect(quizzes).toHaveLength(1);
    expect(quizzes[0]).toMatchObject({
      topicId: 'a',
      revision: true,
      durationMin: 30,
    });
    const total = (list: typeof items) =>
      list.reduce((n, i) => n + i.durationMin, 0);
    expect(total(items)).toBe(total(plain));
  });
});

describe('weak chapters', () => {
  const minutes = (r: GenResult, topicId: string, revision?: boolean) =>
    r.items
      .filter(
        (i) =>
          i.topicId === topicId &&
          (revision === undefined || i.revision === revision),
      )
      .reduce((n, i) => n + i.durationMin, 0);
  const total = (r: GenResult) =>
    r.items.reduce((n, i) => n + i.durationMin, 0);
  const withWeak = (weakTopicIds?: string[], over: Partial<GenInput> = {}) =>
    generatePlan(
      base({
        ...over,
        subjects: [subject({ subjectId: 's1', weakTopicIds })],
      }),
    );
  const ids = subject({ subjectId: 's1' }).topicIds;

  it('gives a weak chapter more study time in the same total', () => {
    const plain = withWeak();
    const weak = withWeak([ids[2]]);
    expect(minutes(weak, ids[2], false)).toBeGreaterThan(
      minutes(plain, ids[2], false),
    );
    expect(total(weak)).toBe(total(plain));
  });

  it('revises weak chapters first', () => {
    const first = withWeak([ids[4]]).items.find((i) => i.revision);
    expect(first?.topicId).toBe(ids[4]);
  });

  it('never drops a chapter from a short plan', () => {
    const short = { endsOn: '2027-01-06', weekdayHours: 1 };
    const covered = (r: GenResult) =>
      new Set(r.items.filter((i) => !i.revision).map((i) => i.topicId)).size;
    expect(covered(withWeak([ids[0]], short))).toBe(
      covered(withWeak(undefined, short)),
    );
  });

  it('changes nothing when no chapter is weak', () => {
    expect(withWeak([])).toEqual(withWeak());
  });
});
