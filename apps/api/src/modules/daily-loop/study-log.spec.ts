import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AttemptStatus, SubmissionStatus } from '@prisma/client';
import request from 'supertest';
import { recordAttemptTracking } from '../progress/learner-tracking';
import { AssignmentsService } from '../lms/assignments.service';
import { QuizzesService } from '../quizzes/quizzes.service';
import { StudyTimeController } from './study-time.controller';
import { StudyTimeService } from './study-time.service';
import { DAILY_ACTIVE_SECONDS_CAP, upsertDailyLog } from './study-log';

/** Values bound to the single daily-log upsert, in SQL order. */
type LogValues = {
  userId: unknown;
  day: unknown;
  activeSeconds: unknown;
  quizzesDone: unknown;
  questionsAnswered: unknown;
  correctCount: unknown;
  tasksDone: unknown;
  topicIds: unknown;
  weakTopicIds: unknown;
};

function logCalls(tx: { $executeRaw: jest.Mock }): LogValues[] {
  return tx.$executeRaw.mock.calls
    .filter((call) => !(call[0] as string[]).join('?').includes('pg_advisory'))
    .map((call) => {
      const [
        userId,
        day,
        activeSeconds,
        quizzesDone,
        questionsAnswered,
        correctCount,
        tasksDone,
        topicIds,
        weakTopicIds,
      ] = call.slice(1);
      return {
        userId,
        day,
        activeSeconds,
        quizzesDone,
        questionsAnswered,
        correctCount,
        tasksDone,
        topicIds,
        weakTopicIds,
      };
    });
}

function logSql(tx: { $executeRaw: jest.Mock }): string {
  return (tx.$executeRaw.mock.calls[0][0] as string[]).join('?');
}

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

describe('upsertDailyLog', () => {
  it('is one atomic upsert that coalesces nullable arrays and caps seconds in SQL', async () => {
    const tx = fakeTx();
    await upsertDailyLog(tx as never, {
      userId: 'u1',
      at: new Date('2026-12-01T10:00:00.000Z'),
      activeSeconds: 30,
      topicIds: ['t1'],
    });
    const sql = logSql(tx);
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(sql).toContain('ON CONFLICT (user_id, date) DO UPDATE');
    expect(sql).toContain('COALESCE(daily_study_logs.topic_ids');
    expect(sql).toContain('COALESCE(daily_study_logs.weak_topic_ids');
    expect(sql).toContain('LEAST(');
    expect(sql).toContain(String(DAILY_ACTIVE_SECONDS_CAP));
    expect(DAILY_ACTIVE_SECONDS_CAP).toBe(21600);
  });

  it('submit at 2026-12-01T18:29:00Z and 18:31:00Z land on IST days 12-01 and 12-02', async () => {
    const tx = fakeTx();
    await upsertDailyLog(tx as never, {
      userId: 'u1',
      at: new Date('2026-12-01T18:29:00.000Z'),
      quizzesDone: 1,
    });
    await upsertDailyLog(tx as never, {
      userId: 'u1',
      at: new Date('2026-12-01T18:31:00.000Z'),
      quizzesDone: 1,
    });
    expect(logCalls(tx).map((c) => c.day)).toEqual([
      '2026-12-01',
      '2026-12-02',
    ]);
  });
});

describe('study-time heartbeat', () => {
  let app: INestApplication;
  const service = {
    addSeconds: jest.fn().mockResolvedValue({ activeSecondsToday: 45 }),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [StudyTimeController],
      providers: [{ provide: StudyTimeService, useValue: service }],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    app.use((req: { user?: unknown }, _res: unknown, next: () => void) => {
      req.user = { id: 'u1' };
      next();
    });
    await app.init();
  });
  afterAll(() => app.close());
  beforeEach(() => service.addSeconds.mockClear());

  it('heartbeat rejects seconds 61 (400)', async () => {
    await request(app.getHttpServer())
      .post('/me/study-time')
      .send({ seconds: 61 })
      .expect(400);
    await request(app.getHttpServer())
      .post('/me/study-time')
      .send({ seconds: 0 })
      .expect(400);
    await request(app.getHttpServer())
      .post('/me/study-time')
      .send({ seconds: 1.5 })
      .expect(400);
    expect(service.addSeconds).not.toHaveBeenCalled();
  });

  it('accepts 1..60 seconds with an optional topic uuid', async () => {
    const topicId = '11111111-1111-4111-8111-111111111111';
    const res = await request(app.getHttpServer())
      .post('/me/study-time')
      .send({ seconds: 60, topicId })
      .expect(201);
    expect(res.body).toEqual({ activeSecondsToday: 45 });
    expect(service.addSeconds).toHaveBeenCalledWith('u1', {
      seconds: 60,
      topicId,
    });
    await request(app.getHttpServer())
      .post('/me/study-time')
      .send({ seconds: 5, topicId: 'nope' })
      .expect(400);
  });
});

describe('StudyTimeService', () => {
  it('heartbeat caps at 21600 and leaves streak unchanged', async () => {
    const tx = fakeTx();
    const prisma: any = {
      ...tx,
      topic: { findUnique: jest.fn().mockResolvedValue({ id: 't1' }) },
      dailyStudyLog: {
        findUnique: jest.fn().mockResolvedValue({ activeSeconds: 21600 }),
      },
    };
    const service = new StudyTimeService(prisma);
    const out = await service.addSeconds('u1', { seconds: 60, topicId: 't1' });
    expect(out).toEqual({ activeSecondsToday: 21600 });
    // The cap is enforced inside the one SQL statement, not by a read first.
    expect(logSql(prisma)).toContain('LEAST(');
    expect(logCalls(prisma)[0]).toMatchObject({
      activeSeconds: 60,
      quizzesDone: 0,
      tasksDone: 0,
      topicIds: ['t1'],
    });
    expect(prisma.userStreak.upsert).not.toHaveBeenCalled();
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it('ignores a topic id that does not exist', async () => {
    const prisma: any = {
      ...fakeTx(),
      topic: { findUnique: jest.fn().mockResolvedValue(null) },
      dailyStudyLog: {
        findUnique: jest.fn().mockResolvedValue({ activeSeconds: 10 }),
      },
    };
    await new StudyTimeService(prisma).addSeconds('u1', {
      seconds: 10,
      topicId: 'missing',
    });
    expect(logCalls(prisma)[0].topicIds).toEqual([]);
  });
});

describe('recordAttemptTracking writes the daily log', () => {
  const base = {
    userId: 'u1',
    submittedAt: new Date('2026-12-01T10:00:00.000Z'),
    timeTakenSec: 120,
  };

  it('weakTopicIds includes topic with 1/3 correct', async () => {
    const tx = fakeTx();
    await recordAttemptTracking(tx as never, {
      ...base,
      answers: [
        { topicId: 'weak', isCorrect: true },
        { topicId: 'weak', isCorrect: false },
        { topicId: 'weak', isCorrect: false },
        { topicId: 'strong', isCorrect: true },
        { topicId: 'strong', isCorrect: true },
        { topicId: 'half', isCorrect: true },
        { topicId: 'half', isCorrect: false },
      ],
    });
    expect(logCalls(tx)).toEqual([
      {
        userId: 'u1',
        day: '2026-12-01',
        activeSeconds: 120,
        quizzesDone: 1,
        questionsAnswered: 7,
        correctCount: 4,
        tasksDone: 0,
        topicIds: ['half', 'strong', 'weak'],
        // exactly 50% is not weak
        weakTopicIds: ['weak'],
      },
    ]);
  });

  it('counts a centre test (scheduledAssessmentId) as a done task', async () => {
    const tx = fakeTx();
    await recordAttemptTracking(tx as never, {
      ...base,
      scheduledAssessmentId: 'sa1',
      answers: [{ topicId: 't1', isCorrect: true }],
    });
    expect(logCalls(tx)[0]).toMatchObject({ quizzesDone: 1, tasksDone: 1 });
  });

  it('writes nothing when every question was skipped', async () => {
    const tx = fakeTx();
    await recordAttemptTracking(tx as never, {
      ...base,
      answers: [{ topicId: 't1', isCorrect: null }],
    });
    expect(logCalls(tx)).toHaveLength(0);
  });
});

describe('QuizzesService.submitAttempt', () => {
  const attempt = {
    id: 'a1',
    userId: 'u1',
    quizId: 'q1',
    status: AttemptStatus.IN_PROGRESS,
    startedAt: new Date(Date.now() - 60_000),
    durationSec: 3600,
    scheduledAssessmentId: 'sa1',
  };

  function build(claims: number[]) {
    const tx = {
      ...fakeTx(),
      attempt: {
        updateMany: jest
          .fn()
          .mockImplementation(() =>
            Promise.resolve({ count: claims.shift() ?? 0 }),
          ),
      },
      attemptAnswer: {
        deleteMany: jest.fn().mockResolvedValue({}),
        createMany: jest.fn().mockResolvedValue({}),
      },
      userXp: { upsert: jest.fn().mockResolvedValue({}), update: jest.fn().mockResolvedValue({}) },
    };
    const prisma: any = {
      // A retry that races the first submit still reads IN_PROGRESS; only the
      // claim inside the transaction tells them apart.
      attempt: { findFirst: jest.fn().mockResolvedValue(attempt) },
      attemptAnswer: { findMany: jest.fn().mockResolvedValue([]) },
      quiz: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ negativeMark: 0, examId: null }),
      },
      quizQuestion: {
        findMany: jest.fn().mockResolvedValue([
          {
            questionId: 'qq1',
            marks: 1,
            question: {
              topicId: 't1',
              options: [
                { key: 'A', isCorrect: true },
                { key: 'B', isCorrect: false },
              ],
            },
          },
        ]),
      },
      $transaction: jest.fn().mockImplementation((cb) => cb(tx)),
    };
    const leaderboards: any = {
      recomputeForUser: jest.fn().mockResolvedValue(undefined),
    };
    const service = new QuizzesService(prisma, {} as never, leaderboards);
    jest
      .spyOn(service as any, 'buildResultPayload')
      .mockResolvedValue({ ok: true });
    return { service, tx };
  }

  it('quiz submit increments quizzesDone and counts once on retried submit', async () => {
    const { service, tx } = build([1, 0]);
    const answers = [{ questionId: 'qq1', selectedKeys: ['A'] }];
    await service.submitAttempt('u1', 'a1', answers);
    await service.submitAttempt('u1', 'a1', answers);
    const logs = logCalls(tx);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      quizzesDone: 1,
      questionsAnswered: 1,
      correctCount: 1,
      tasksDone: 1, // centre test: passes scheduledAssessmentId through
      topicIds: ['t1'],
    });
    expect(tx.userStreak.upsert).toHaveBeenCalledTimes(1);
  });
});

describe('AssignmentsService.submit', () => {
  const tenant: any = { userId: 'u1' };
  const assignment = {
    id: 'as1',
    status: 'PUBLISHED',
    batchId: 'b1',
    dueAt: new Date(Date.now() + 86_400_000),
    allowLateSubmissions: true,
  };

  function build(existing: { status: SubmissionStatus } | null) {
    const tx = {
      ...fakeTx(),
      assignmentSubmission: {
        findUnique: jest.fn().mockResolvedValue(existing),
        upsert: jest.fn().mockResolvedValue({ id: 'sub1' }),
      },
    };
    const prisma: any = {
      assignment: { findFirst: jest.fn().mockResolvedValue(assignment) },
      studentProfile: { findFirst: jest.fn().mockResolvedValue({ id: 'sp1' }) },
      assignmentSubmission: {
        findUnique: jest.fn().mockResolvedValue(existing),
      },
      $transaction: jest.fn().mockImplementation((cb) => cb(tx)),
    };
    const audit: any = { log: jest.fn().mockResolvedValue(undefined) };
    const service = new AssignmentsService(prisma, audit);
    jest.spyOn(service as any, 'studentInBatch').mockResolvedValue(true);
    return { service, tx };
  }

  it('homework submit advances streak and tasksDone', async () => {
    const { service, tx } = build(null);
    await service.submit(
      'org1',
      'as1',
      { textAnswer: 'done' } as never,
      tenant,
    );
    expect(tx.userStreak.upsert).toHaveBeenCalledTimes(1);
    expect(logCalls(tx)).toHaveLength(1);
    expect(logCalls(tx)[0]).toMatchObject({
      userId: 'u1',
      tasksDone: 1,
      quizzesDone: 0,
      activeSeconds: 0,
    });
  });

  it('a resubmission of an already submitted homework adds nothing', async () => {
    const { service, tx } = build({ status: SubmissionStatus.SUBMITTED });
    await service.submit('org1', 'as1', { textAnswer: 'v2' } as never, tenant);
    expect(tx.assignmentSubmission.upsert).toHaveBeenCalledTimes(1);
    expect(tx.userStreak.upsert).not.toHaveBeenCalled();
    expect(logCalls(tx)).toHaveLength(0);
  });
});
