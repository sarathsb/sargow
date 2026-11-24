import { INestApplication, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PrismaService } from '../../prisma/prisma.module';
import { ParentViewController } from './parent-view.controller';
import { TodayService } from './today.service';

function build(
  links: Array<{
    parentUserId?: string;
    studentUserId: string;
    status: string;
  }>,
) {
  const prisma: any = {
    familyLink: {
      findFirst: jest
        .fn()
        .mockImplementation(({ where }: any) =>
          Promise.resolve(
            links.find(
              (l) =>
                (l.parentUserId ?? 'p1') === where.parentUserId &&
                l.studentUserId === where.studentUserId &&
                l.status === where.status,
            )
              ? { id: 'l' }
              : null,
          ),
        ),
    },
  };
  const today: any = {
    forChild: jest.fn().mockResolvedValue({ ok: 'today' }),
    weekFor: jest.fn().mockResolvedValue([{ ok: 'week' }]),
  };
  return {
    prisma,
    today,
    controller: new ParentViewController(prisma, today),
  };
}

describe('ParentViewController :studentUserId validation', () => {
  const CHILD = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  let app: INestApplication;
  let prisma: any;

  beforeEach(async () => {
    const built = build([{ studentUserId: CHILD, status: 'ACTIVE' }]);
    prisma = built.prisma;
    const moduleRef = await Test.createTestingModule({
      controllers: [ParentViewController],
      providers: [
        { provide: PrismaService, useValue: prisma },
        { provide: TodayService, useValue: built.today },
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

  it.each(['today', 'week'])(
    'a non-UUID id on /%s is a 404 and never reaches the database',
    async (path) => {
      await request(app.getHttpServer())
        .get(`/family/children/not-a-uuid/${path}`)
        .expect(404);
      expect(prisma.familyLink.findFirst).not.toHaveBeenCalled();
    },
  );

  it('a UUID of a linked child still works', async () => {
    await request(app.getHttpServer())
      .get(`/family/children/${CHILD}/today`)
      .expect(200);
  });
});

describe('ParentViewController', () => {
  it('parent without active link gets 404', async () => {
    const { today, controller } = build([]);
    await expect(controller.today({ id: 'p1' }, 'c1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(controller.week({ id: 'p1' }, 'c1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(today.forChild).not.toHaveBeenCalled();
    expect(today.weekFor).not.toHaveBeenCalled();
  });

  it('parent with revoked link to child B but active to child A sees A, 404 for B', async () => {
    const { today, controller } = build([
      { studentUserId: 'A', status: 'ACTIVE' },
      { studentUserId: 'B', status: 'REVOKED' },
    ]);
    await expect(controller.today({ id: 'p1' }, 'A')).resolves.toEqual({
      ok: 'today',
    });
    await expect(controller.week({ id: 'p1' }, 'A')).resolves.toEqual([
      { ok: 'week' },
    ]);
    await expect(controller.today({ id: 'p1' }, 'B')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(controller.week({ id: 'p1' }, 'B')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(today.forChild).toHaveBeenCalledTimes(1);
    expect(today.weekFor).toHaveBeenCalledTimes(1);
  });

  it('a different parent hitting an ACTIVE link gets 404', async () => {
    const { today, controller } = build([
      { parentUserId: 'p1', studentUserId: 'A', status: 'ACTIVE' },
    ]);
    await expect(controller.today({ id: 'p2' }, 'A')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(today.forChild).not.toHaveBeenCalled();
  });
});
