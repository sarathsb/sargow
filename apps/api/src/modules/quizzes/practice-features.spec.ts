import { generateKeyPairSync } from 'node:crypto';
import { sign } from 'jsonwebtoken';
import { verifyGoogleIdToken } from '../auth/google-id-token';
import { DailyQuizService } from './daily-quiz.service';
import { GuestQuizService } from './guest-quiz.service';
import { standingOf } from '../mock-tests/standing';

jest.mock('@nestjs/schedule', () => ({ Cron: () => () => undefined }));

describe('automatic Daily 10', () => {
  const ids = (n: number, from = 0) =>
    Array.from({ length: n }, (_, i) => ({ id: `q${i + from}` }));
  function setup(
    pool = ids(30),
    existing: object | null = null,
    recent = ids(5),
  ) {
    const prisma = {
      exam: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ id: 'exam-1111', name: { en: 'LDC' } }]),
      },
      quiz: {
        findFirst: jest.fn().mockResolvedValue(existing),
        create: jest.fn(),
      },
      quizQuestion: {
        findMany: jest
          .fn()
          .mockResolvedValue(recent.map((q) => ({ questionId: q.id }))),
      },
      question: { findMany: jest.fn().mockResolvedValue(pool) },
    };
    return { prisma, service: new DailyQuizService(prisma as never) };
  }
  const now = new Date('2026-12-04T20:00:00Z'); // 5 Dec in India

  it('creates a 10 question quiz for the India date, avoiding recent ones', async () => {
    const { prisma, service } = setup();
    await expect(service.createFor(now)).resolves.toEqual({ created: 1 });
    const data = prisma.quiz.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      examId: 'exam-1111',
      isDaily: true,
      status: 'PUBLISHED',
      totalMarks: 10,
      slug: 'daily-exam-1111-2026-12-05',
    });
    expect(data.dailyDate.toISOString()).toBe('2026-12-05T00:00:00.000Z');
    const picked = data.questions.create.map(
      (q: { questionId: string }) => q.questionId,
    );
    expect(new Set(picked).size).toBe(10);
    expect(
      picked.filter((id: string) =>
        ['q0', 'q1', 'q2', 'q3', 'q4'].includes(id),
      ),
    ).toEqual([]);
  });

  it('only draws published free questions', async () => {
    const { prisma, service } = setup();
    await service.createFor(now);
    expect(prisma.question.findMany.mock.calls[0][0].where).toEqual({
      examId: 'exam-1111',
      status: 'PUBLISHED',
      deletedAt: null,
      isPremium: false,
      type: { notIn: ['SHORT_ANSWER', 'LONG_ANSWER'] },
    });
  });

  it('leaves an editor’s quiz alone', async () => {
    const { prisma, service } = setup(ids(30), { id: 'editor' });
    await expect(service.createFor(now)).resolves.toEqual({ created: 0 });
    expect(prisma.quiz.create).not.toHaveBeenCalled();
  });

  it('skips an exam with fewer than 10 questions, and refills from recent ones when needed', async () => {
    const few = setup(ids(9));
    await expect(few.service.createFor(now)).resolves.toEqual({ created: 0 });
    const tight = setup(ids(12), null, ids(5));
    await expect(tight.service.createFor(now)).resolves.toEqual({ created: 1 });
    expect(
      tight.prisma.quiz.create.mock.calls[0][0].data.questions.create,
    ).toHaveLength(10);
  });
});

describe('guest Daily 10', () => {
  const quiz = {
    id: 'past',
    title: { en: 'Daily' },
    questions: [
      {
        questionId: 'a',
        question: {
          id: 'a',
          stem: { en: 'A?' },
          explanation: { en: 'x' },
          options: [
            { key: 'A', text: {}, isCorrect: true },
            { key: 'B', text: {}, isCorrect: false },
          ],
        },
      },
      {
        questionId: 'b',
        question: {
          id: 'b',
          stem: { en: 'B?' },
          explanation: null,
          options: [
            { key: 'A', text: {}, isCorrect: false },
            { key: 'B', text: {}, isCorrect: true },
          ],
        },
      },
    ],
  };
  const setup = () => {
    const prisma = { quiz: { findFirst: jest.fn().mockResolvedValue(quiz) } };
    return { prisma, service: new GuestQuizService(prisma as never) };
  };

  it('serves a past daily quiz, never today’s, and no answers', async () => {
    const { prisma, service } = setup();
    const out = await service.get();
    expect(prisma.quiz.findFirst.mock.calls[0][0].where).toMatchObject({
      isDaily: true,
      organizationId: null,
      isPremium: false,
      status: 'PUBLISHED',
      dailyDate: { lt: expect.any(Date) },
    });
    expect(JSON.stringify(out)).not.toMatch(/isCorrect|explanation/);
    expect(out.questions).toHaveLength(2);
  });

  it('scores on the server and writes nothing', async () => {
    const { service } = setup();
    const out = await service.check('past', [
      { questionId: 'a', selectedKeys: ['A'] },
      { questionId: 'b', selectedKeys: ['A'] },
    ]);
    expect(out).toMatchObject({ correct: 1, total: 2 });
    expect(out.results[1]).toMatchObject({
      questionId: 'b',
      isCorrect: false,
      correctKeys: ['B'],
    });
  });

  it('refuses any other quiz', async () => {
    const { service } = setup();
    await expect(service.check('today', [])).rejects.toThrow('Quiz not found');
  });
});

describe('mock test standing', () => {
  it('ranks by each learner’s best score', () => {
    expect(standingOf(8, [10, 8, 5, 5])).toEqual({
      rank: 2,
      total: 4,
      percentile: 66.7,
    });
    expect(standingOf(10, [10, 10])).toEqual({
      rank: 1,
      total: 2,
      percentile: 0,
    });
  });
  it('says nothing with fewer than two learners', () => {
    expect(standingOf(5, [5])).toBeNull();
  });
});

describe('Google ID tokens', () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
  });
  const keys = [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1' }];
  const token = (claims: object = {}, opts: object = {}) =>
    sign(
      {
        email: 'a@b.test',
        email_verified: true,
        name: 'Anu',
        sub: '1',
        ...claims,
      },
      privateKey,
      {
        algorithm: 'RS256',
        keyid: 'k1',
        audience: 'client-1',
        issuer: 'https://accounts.google.com',
        expiresIn: 60,
        ...opts,
      },
    );

  it('accepts a good token', () => {
    expect(verifyGoogleIdToken(token(), keys, ['client-1'])).toEqual({
      email: 'a@b.test',
      name: 'Anu',
    });
  });

  it.each([
    ['another app', token({}, { audience: 'other' })],
    ['another issuer', token({}, { issuer: 'https://evil.test' })],
    ['an expired token', token({}, { expiresIn: -60 })],
    ['an unverified email', token({ email_verified: false })],
    ['an unknown key', token({}, { keyid: 'k2' })],
    ['junk', 'nope'],
  ])('rejects %s', (_name, value) => {
    expect(() => verifyGoogleIdToken(value, keys, ['client-1'])).toThrow(
      'Google sign-in failed',
    );
  });
});
