import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { questionStats } from './assessment-results.service';
import { AssessmentsService } from './assessments.service';
import { CoursesService } from './courses.service';
import { assertAttemptWindow } from './window';

const editor = {
  id: 'u1',
  roles: ['CONTENT_MANAGER'],
  permissions: [
    'question.read',
    'quiz.create',
    'quiz.publish',
    'catalogCourse.manage',
    'content.read',
  ],
};
const viewer = {
  id: 'u2',
  roles: ['QUESTION_EDITOR'],
  permissions: ['question.read'],
};

function builder(
  over: { quiz?: unknown; attempts?: number; questions?: unknown[] } = {},
) {
  const tx = {
    quizQuestion: { deleteMany: jest.fn(), createMany: jest.fn() },
    mockTestQuestion: { deleteMany: jest.fn(), createMany: jest.fn() },
    assessmentSection: {
      deleteMany: jest.fn(),
      create: jest
        .fn()
        .mockImplementation(({ data }) => ({ id: `s${data.sortOrder}` })),
    },
    quiz: { update: jest.fn() },
    mockTest: { update: jest.fn() },
  };
  const prisma = {
    quiz: {
      findFirst: jest
        .fn()
        .mockResolvedValue(
          over.quiz ?? { id: 'q1', status: 'DRAFT', examId: 'e1' },
        ),
    },
    mockTest: { findFirst: jest.fn() },
    attempt: { count: jest.fn().mockResolvedValue(over.attempts ?? 0) },
    question: { findMany: jest.fn().mockResolvedValue(over.questions ?? []) },
    assessmentSection: { findMany: jest.fn().mockResolvedValue([]) },
    quizQuestion: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const audit = { log: jest.fn() };
  return {
    svc: new AssessmentsService(prisma as never, audit as never),
    prisma,
    tx,
    audit,
  };
}

const items = (ids: string[]) => ({
  sections: [
    {
      title: { en: 'Part A' },
      questions: ids.map((q) => ({ questionId: q, marks: 2 })),
    },
  ],
});

describe('assessment builder', () => {
  it('needs quiz.create', async () => {
    const { svc } = builder();
    await expect(
      svc.saveItems('quizzes', 'q1', items(['a']), viewer),
    ).rejects.toThrow(ForbiddenException);
  });

  it('locks questions once published or attempted', async () => {
    await expect(
      builder({
        quiz: { id: 'q1', status: 'PUBLISHED', examId: 'e1' },
      }).svc.saveItems('quizzes', 'q1', items(['a']), editor),
    ).rejects.toThrow(ConflictException);
    await expect(
      builder({ attempts: 3 }).svc.saveItems(
        'quizzes',
        'q1',
        items(['a']),
        editor,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('only takes published questions from the same exam', async () => {
    const { svc } = builder({
      questions: [
        { id: 'a', status: 'DRAFT', examId: 'e1' },
        { id: 'b', status: 'PUBLISHED', examId: 'e2' },
      ],
    });
    await expect(
      svc.saveItems('quizzes', 'q1', items(['a', 'b']), editor),
    ).rejects.toThrow(/not published.*another exam/);
  });

  it('saves sections in order and totals the marks', async () => {
    const { svc, tx } = builder({
      questions: [
        { id: 'a', status: 'PUBLISHED', examId: 'e1' },
        { id: 'b', status: 'PUBLISHED', examId: 'e1' },
      ],
    });
    await svc.saveItems('quizzes', 'q1', items(['a', 'b']), editor);
    expect(tx.quizQuestion.createMany).toHaveBeenCalledWith({
      data: [
        {
          questionId: 'a',
          marks: 2,
          sortOrder: 0,
          sectionId: 's0',
          quizId: 'q1',
        },
        {
          questionId: 'b',
          marks: 2,
          sortOrder: 1,
          sectionId: 's0',
          quizId: 'q1',
        },
      ],
    });
    expect(tx.quiz.update).toHaveBeenCalledWith({
      where: { id: 'q1' },
      data: { totalMarks: 4 },
    });
  });

  it('rejects a question added twice', async () => {
    const { svc } = builder();
    await expect(
      svc.saveItems('quizzes', 'q1', items(['a', 'a']), editor),
    ).rejects.toThrow(BadRequestException);
  });

  it('picks by rules without repeats and reports the shortfall', async () => {
    const { svc, prisma } = builder();
    prisma.question.findMany
      .mockResolvedValueOnce([{ id: 'a' }, { id: 'b' }, { id: 'c' }]) // rule 1 pool
      .mockResolvedValueOnce([{ id: 'a' }, { id: 'b' }]) // rule 1 details
      .mockResolvedValueOnce([{ id: 'c' }]) // rule 2 pool (a, b excluded)
      .mockResolvedValueOnce([{ id: 'c' }]);
    const res = await svc.generate(
      'quizzes',
      'q1',
      { rules: [{ count: 2, difficulty: 'EASY' }, { count: 3 }] },
      editor,
      () => 0.99,
    );
    expect(
      prisma.question.findMany.mock.calls[2][0].where.id.notIn.sort(),
    ).toEqual(['a', 'b'].sort());
    expect(res.shortfall).toBe(2);
  });

  it('mock tests need an exam and a timer', async () => {
    const { svc } = builder();
    await expect(
      svc.create('mocks', { title: { en: 'Mock 1' }, slug: 'mock-1' }, editor),
    ).rejects.toThrow(BadRequestException);
  });

  it('daily quizzes need their date', async () => {
    const { svc } = builder();
    await expect(
      svc.create(
        'quizzes',
        { title: { en: 'Daily' }, slug: 'daily-1', isDaily: true },
        editor,
      ),
    ).rejects.toThrow(/needs its date/);
  });
});

describe('attempt window', () => {
  const now = new Date('2026-11-20T10:00:00Z');
  it('blocks before it opens and after it closes', () => {
    expect(() =>
      assertAttemptWindow(
        { opensAt: new Date('2026-11-21'), closesAt: null },
        now,
      ),
    ).toThrow(ForbiddenException);
    expect(() =>
      assertAttemptWindow(
        { opensAt: null, closesAt: new Date('2026-11-20T09:00:00Z') },
        now,
      ),
    ).toThrow(ForbiddenException);
    expect(() =>
      assertAttemptWindow({ opensAt: null, closesAt: null }, now),
    ).not.toThrow();
  });
});

describe('questionStats', () => {
  it('computes correct rate, option spread, skips and discrimination', () => {
    const attempts = Array.from({ length: 20 }, (_, i) => ({
      id: `t${i}`,
      score: 20 - i,
    }));
    // Strong learners (high score) answer B (correct); weak ones answer A.
    const answers = attempts.map((a, i) => ({
      attemptId: a.id,
      questionId: 'q',
      selectedKeys: i < 10 ? ['B'] : i < 18 ? ['A'] : [],
      isCorrect: i < 10,
      timeSpentSec: 30,
    }));
    const [s] = questionStats(attempts, answers, ['q']);
    expect(s.answered).toBe(18);
    expect(s.skipped).toBe(2);
    expect(s.correctRate).toBe(55.6);
    expect(s.options).toEqual({ B: 10, A: 8 });
    expect(s.discrimination).toBe(1);
  });

  it('leaves discrimination empty with too few attempts', () => {
    const [s] = questionStats([{ id: 'a', score: 1 }], [], ['q']);
    expect(s.discrimination).toBeNull();
    expect(s.correctRate).toBeNull();
  });
});

describe('courses', () => {
  function courses() {
    const prisma = {
      catalogCourse: { findFirst: jest.fn().mockResolvedValue({ id: 'c1' }) },
      courseCohort: { findFirst: jest.fn() },
      user: { findFirst: jest.fn().mockResolvedValue({ id: 'learner' }) },
      courseEnrollment: { upsert: jest.fn() },
      studyMaterial: { count: jest.fn().mockResolvedValue(0) },
    };
    return {
      svc: new CoursesService(prisma as never, { log: jest.fn() } as never),
      prisma,
    };
  }

  it('lessons must point at content that exists', async () => {
    const { svc } = courses();
    await expect(
      svc.saveOutline(
        'c1',
        {
          modules: [
            {
              title: { en: 'M1' },
              lessons: [
                {
                  title: { en: 'L1' },
                  kind: 'MATERIAL',
                  refId: '00000000-0000-0000-0000-000000000000',
                },
              ],
            },
          ],
        },
        editor,
      ),
    ).rejects.toThrow(/doesn't exist/);
    await expect(
      svc.saveOutline(
        'c1',
        {
          modules: [
            {
              title: { en: 'M1' },
              lessons: [
                {
                  title: { en: 'Intro' },
                  kind: 'VIDEO',
                  videoUrl: 'http://x.test',
                },
              ],
            },
          ],
        },
        editor,
      ),
    ).rejects.toThrow(/https video link/);
  });

  it('will not enrol into a full cohort', async () => {
    const { svc, prisma } = courses();
    prisma.courseCohort.findFirst.mockResolvedValue({
      id: 'k',
      capacity: 1,
      _count: { enrollments: 1 },
    });
    await expect(
      svc.enroll('c1', { email: 'a@b.c', cohortId: 'k' }, editor),
    ).rejects.toThrow(ConflictException);
    expect(prisma.courseEnrollment.upsert).not.toHaveBeenCalled();
  });
});
