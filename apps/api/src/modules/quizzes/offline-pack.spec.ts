import { QuizzesService } from './quizzes.service';
import {
  MAX_OFFLINE_PACKS,
  offlineRefusal,
  offlineTiming,
} from './offline-pack';

const open = {
  organizationId: null,
  isDaily: false,
  opensAt: null,
  closesAt: null,
};

describe('offline packs: rules', () => {
  it('refuses institute papers, daily quizzes and timed windows', () => {
    expect(offlineRefusal(open)).toBeNull();
    expect(offlineRefusal({ ...open, organizationId: 'o1' })).toMatch(
      'Institute',
    );
    expect(offlineRefusal({ ...open, isDaily: true })).toMatch('daily');
    expect(offlineRefusal({ ...open, closesAt: new Date() })).toMatch(
      'closing time',
    );
    const now = new Date('2026-12-08T10:00:00Z');
    expect(
      offlineRefusal(
        { ...open, opensAt: new Date('2026-12-09T00:00:00Z') },
        now,
      ),
    ).toMatch('not open');
    expect(
      offlineRefusal(
        { ...open, opensAt: new Date('2026-12-01T00:00:00Z') },
        now,
      ),
    ).toBeNull();
  });

  it('keeps the phone times between the download and now', () => {
    const created = new Date('2026-12-01T00:00:00Z');
    const now = new Date('2026-12-08T00:00:00Z');
    const t = offlineTiming(created, now, {
      startedAt: '2026-12-03T10:00:00Z',
      finishedAt: '2026-12-03T10:10:00Z',
      timeTakenSec: 400,
    });
    expect(t.startedAt.toISOString()).toBe('2026-12-03T10:00:00.000Z');
    expect(t.finishedAt.toISOString()).toBe('2026-12-03T10:10:00.000Z');
    expect(t.timeTakenSec).toBe(400);

    // A clock set to the future or the past is pulled back into range.
    const wild = offlineTiming(created, now, {
      startedAt: '2020-01-01T00:00:00Z',
      finishedAt: '2030-01-01T00:00:00Z',
      timeTakenSec: 99_999_999,
    });
    expect(wild.startedAt).toEqual(created);
    expect(wild.finishedAt).toEqual(now);
    expect(wild.timeTakenSec).toBe(7 * 86_400);

    const none = offlineTiming(created, now, { startedAt: 'nonsense' });
    expect(none.finishedAt).toEqual(now);
    expect(none.timeTakenSec).toBe(0);
  });
});

function question(id: string) {
  return {
    questionId: id,
    marks: 1,
    sectionId: null,
    question: {
      id,
      stem: { en: id },
      type: 'MCQ',
      status: 'PUBLISHED',
      deletedAt: null,
      options: [{ id: `${id}a`, key: 'A', text: { en: 'A' }, sortOrder: 1 }],
    },
  };
}

function build(over: Record<string, any> = {}) {
  const tx: any = {
    $executeRaw: jest.fn(),
    offlinePack: {
      deleteMany: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn(({ data }) => ({
        id: 'p1',
        createdAt: new Date(),
        ...data,
      })),
      findUnique: jest.fn().mockResolvedValue({ attemptId: null }),
      update: jest.fn(),
    },
    attempt: { create: jest.fn().mockResolvedValue({ id: 'att1' }) },
  };
  const prisma: any = {
    $transaction: jest.fn((cb) => cb(tx)),
    offlinePack: { findFirst: jest.fn() },
    quiz: { findFirst: jest.fn() },
    attempt: { count: jest.fn().mockResolvedValue(0) },
    ...over,
  };
  const entitlements: any = { hasPremiumAccess: jest.fn() };
  const service = new QuizzesService(prisma, entitlements, {} as never);
  jest
    .spyOn(service as any, 'loadQuestionRows')
    .mockResolvedValue([question('q1'), question('q2')]);
  const submit = jest
    .spyOn(service, 'submitAttempt')
    .mockResolvedValue({ attempt: { id: 'att1' } } as never);
  return { service, prisma, tx, entitlements, submit };
}

const quiz = {
  id: 'quiz1',
  title: { en: 'Rights' },
  description: null,
  durationSec: 600,
  totalMarks: 2,
  negativeMark: null,
  isPremium: false,
  examId: 'e1',
  topicId: 't1',
  maxAttempts: null,
  status: 'PUBLISHED',
  ...open,
};

describe('offline packs: download', () => {
  it('stores the served questions and never sends the key', async () => {
    const { service, tx } = build();
    jest.spyOn(service as any, 'findPublished').mockResolvedValue(quiz);
    const pack: any = await service.offlinePack('u1', 'quiz1');
    expect(tx.offlinePack.create.mock.calls[0][0].data).toMatchObject({
      userId: 'u1',
      quizId: 'quiz1',
      questionIds: ['q1', 'q2'],
    });
    expect(pack.packId).toBe('p1');
    expect(pack.quiz.questionCount).toBe(2);
    expect(JSON.stringify(pack.questions)).not.toContain('isCorrect');
  });

  it('refuses the daily quiz, a full shelf and premium without access', async () => {
    const { service, tx, entitlements } = build();
    const find = jest.spyOn(service as any, 'findPublished');
    find.mockResolvedValueOnce({ ...quiz, isDaily: true });
    await expect(service.offlinePack('u1', 'quiz1')).rejects.toThrow('daily');

    find.mockResolvedValueOnce({ ...quiz, isPremium: true });
    entitlements.hasPremiumAccess.mockResolvedValueOnce(false);
    await expect(service.offlinePack('u1', 'quiz1')).rejects.toThrow('Premium');

    find.mockResolvedValueOnce(quiz);
    tx.offlinePack.count.mockResolvedValueOnce(MAX_OFFLINE_PACKS);
    await expect(service.offlinePack('u1', 'quiz1')).rejects.toThrow('offline');
  });
});

describe('offline packs: sync', () => {
  const pack = {
    id: 'p1',
    userId: 'u1',
    quizId: 'quiz1',
    questionIds: ['q1'],
    createdAt: new Date(Date.now() - 86_400_000),
    expiresAt: new Date(Date.now() + 86_400_000),
    attemptId: null,
  };

  it('makes one attempt from the pack and scores it on the server', async () => {
    const { service, prisma, tx, submit } = build();
    prisma.offlinePack.findFirst.mockResolvedValue(pack);
    prisma.quiz.findFirst.mockResolvedValue(quiz);
    const answers = [{ questionId: 'q1', selectedKeys: ['A'] }];
    await service.submitOffline('u1', 'p1', { answers, timeTakenSec: 30 });
    const created = tx.attempt.create.mock.calls[0][0].data;
    expect(created).toMatchObject({
      userId: 'u1',
      quizId: 'quiz1',
      maxScore: 1,
      metadata: { questionIds: ['q1'], offline: true, offlinePackId: 'p1' },
    });
    expect(created.durationSec).toBeUndefined();
    expect(tx.offlinePack.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { attemptId: 'att1' },
    });
    expect(submit).toHaveBeenCalledWith(
      'u1',
      'att1',
      answers,
      expect.objectContaining({ expectedQuizId: 'quiz1' }),
    );
  });

  it('a retry returns the same attempt without making another', async () => {
    const { service, prisma, tx, submit } = build();
    prisma.offlinePack.findFirst.mockResolvedValue({
      ...pack,
      attemptId: 'att1',
      expiresAt: new Date(Date.now() - 1000),
    });
    await service.submitOffline('u1', 'p1', { answers: [] });
    expect(tx.attempt.create).not.toHaveBeenCalled();
    expect(submit.mock.calls[0][1]).toBe('att1');
  });

  it("refuses an expired pack, someone else's pack and a full attempt limit", async () => {
    const { service, prisma } = build();
    prisma.offlinePack.findFirst.mockResolvedValueOnce({
      ...pack,
      expiresAt: new Date(Date.now() - 1000),
    });
    await expect(
      service.submitOffline('u1', 'p1', { answers: [] }),
    ).rejects.toThrow('expired');

    prisma.offlinePack.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.submitOffline('u2', 'p1', { answers: [] }),
    ).rejects.toThrow('not found');
    expect(prisma.offlinePack.findFirst.mock.calls[1][0].where).toEqual({
      id: 'p1',
      userId: 'u2',
    });

    prisma.offlinePack.findFirst.mockResolvedValueOnce(pack);
    prisma.quiz.findFirst.mockResolvedValueOnce({ ...quiz, maxAttempts: 1 });
    prisma.attempt.count.mockResolvedValueOnce(1);
    await expect(
      service.submitOffline('u1', 'p1', { answers: [] }),
    ).rejects.toThrow('Attempt limit');
  });
});
