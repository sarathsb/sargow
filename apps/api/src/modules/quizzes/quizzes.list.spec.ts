import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { ContentStatus } from '@prisma/client';
import { StudyMaterialListQueryDto } from '../study-materials/study-materials.controller';
import { QuizListQueryDto } from './quizzes.controller';
import { LeaderboardsService } from '../leaderboards/leaderboards.service';
import { QuizzesService, indiaToday } from './quizzes.service';

describe('QuizzesService.listPublished', () => {
  const findMany = jest.fn().mockResolvedValue([]);
  const service = new QuizzesService(
    { quiz: { findMany } } as never,
    {} as never,
    {} as never,
  );

  beforeEach(() => findMany.mockClear());

  it('returns published platform quizzes, with past daily quizzes but not today', async () => {
    await service.listPublished({ topicId: 'topic-1' });
    expect(findMany.mock.calls[0][0].where).toEqual({
      organizationId: null,
      questions: {
        some: {
          question: { status: ContentStatus.PUBLISHED, deletedAt: null },
        },
      },
      OR: [
        { isDaily: false },
        { isDaily: true, dailyDate: { lt: indiaToday() } },
      ],
      NOT: [
        { quizType: 'CURRENT_AFFAIRS', dailyDate: { gt: indiaToday() } },
        { quizType: 'BATTLE' },
      ],
      status: ContentStatus.PUBLISHED,
      deletedAt: null,
      topicId: 'topic-1',
    });
  });

  it('never selects question content or answers', async () => {
    await service.listPublished({});
    const select = findMany.mock.calls[0][0].select;
    expect(select.questions.select).toEqual({ marks: true });
    expect(select._count).toEqual({ select: { questions: true } });
  });
});

describe('indiaToday', () => {
  it('uses the India date, which is ahead of UTC after 18:30 UTC', () => {
    expect(indiaToday(new Date('2026-11-20T19:00:00Z')).toISOString()).toBe(
      '2026-11-21T00:00:00.000Z',
    );
    expect(indiaToday(new Date('2026-11-20T10:00:00Z')).toISOString()).toBe(
      '2026-11-20T00:00:00.000Z',
    );
  });
});

describe('chapter list query validation', () => {
  // Same options as main.ts: unknown query params are rejected.
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });
  const topicId = '0bf9c5eb-f8b2-4980-891c-6e2a736589da';
  const run = (metatype: new () => object, value: object) =>
    pipe.transform(value, { type: 'query', metatype });

  it('accepts topicId and examId on study materials', async () => {
    await expect(
      run(StudyMaterialListQueryDto, { topicId, examId: topicId, page: '2' }),
    ).resolves.toMatchObject({ topicId, examId: topicId, page: 2 });
  });

  it('accepts topicId on quizzes', async () => {
    await expect(run(QuizListQueryDto, { topicId })).resolves.toMatchObject({
      topicId,
    });
  });

  it('rejects a malformed id with 400 instead of a database error', async () => {
    await expect(
      run(StudyMaterialListQueryDto, { topicId: 'nope' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      run(QuizListQueryDto, { topicId: 'nope' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('LeaderboardsService.listWithUsers', () => {
  it('does not expose user emails on the public endpoint', async () => {
    const userFindMany = jest
      .fn()
      .mockResolvedValue([{ id: 'u1', displayName: 'Asha' }]);
    const service = new LeaderboardsService({
      user: { findMany: userFindMany },
    } as never);
    jest
      .spyOn(service, 'list')
      .mockResolvedValue([{ userId: 'u1', rank: 1 }] as never);

    await service.listWithUsers({ period: 'weekly' });

    // Age and nickname are read to pick the public name; contact details never are.
    expect(userFindMany.mock.calls[0][0].select).toEqual({
      id: true,
      displayName: true,
      preference: {
        select: { birthYear: true, leaderboardNickname: true, avatar: true },
      },
    });
  });
});
