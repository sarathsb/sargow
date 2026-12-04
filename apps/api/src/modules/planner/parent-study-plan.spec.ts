import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PrismaService } from '../../prisma/prisma.module';
import { ParentStudyPlanController } from './parent-study-plan.controller';
import { StudyPlanService } from './study-plan.service';

const CHILD = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

describe('GET /family/children/:id/study-plan', () => {
  let app: INestApplication;
  const findFirst = jest.fn();
  const forParent = jest.fn().mockResolvedValue({ progress: { percent: 40 } });

  beforeEach(async () => {
    findFirst.mockReset();
    forParent.mockClear();
    findFirst.mockImplementation(({ where }: any) =>
      Promise.resolve(
        where.parentUserId === 'p1' &&
          where.studentUserId === CHILD &&
          where.status === 'ACTIVE'
          ? { id: 'l' }
          : null,
      ),
    );
    const moduleRef = await Test.createTestingModule({
      controllers: [ParentStudyPlanController],
      providers: [
        { provide: PrismaService, useValue: { familyLink: { findFirst } } },
        { provide: StudyPlanService, useValue: { forParent } },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.use((req: any, _res: unknown, next: () => void) => {
      req.user = { id: 'p1' };
      next();
    });
    await app.init();
  });

  afterEach(() => app.close());

  it('an active parent sees the child plan', async () => {
    await request(app.getHttpServer())
      .get(`/family/children/${CHILD}/study-plan`)
      .expect(200);
    expect(forParent).toHaveBeenCalledWith(CHILD);
  });

  it('a child that is not linked is a 404 and nothing is read', async () => {
    await request(app.getHttpServer())
      .get(`/family/children/${OTHER}/study-plan`)
      .expect(404);
    expect(forParent).not.toHaveBeenCalled();
  });

  it('a non-UUID id is a 404 and never reaches the database', async () => {
    await request(app.getHttpServer())
      .get('/family/children/not-a-uuid/study-plan')
      .expect(404);
    expect(findFirst).not.toHaveBeenCalled();
  });
});
