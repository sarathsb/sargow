import { AdminTaxonomyController } from './admin-taxonomy.controller';

describe('admin taxonomy find', () => {
  const make = () => {
    const prisma = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: 't1' }]),
      exam: { findMany: jest.fn().mockResolvedValue([]) },
      subject: { findMany: jest.fn().mockResolvedValue([]) },
      topic: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 't1',
            name: { en: 'Poetry' },
            subject: {
              id: 's1',
              name: { en: 'English' },
              exam: { id: 'e1', name: { en: 'MA' }, level: 'PG' },
            },
          },
        ]),
      },
    };
    return {
      prisma,
      controller: new AdminTaxonomyController(
        prisma as never,
        {} as never,
        {} as never,
      ),
    };
  };

  it('returns a chapter with the path needed to open it', async () => {
    const { controller } = make();
    expect(await controller.find({ q: 'poe' })).toEqual([
      {
        examId: 'e1',
        subjectId: 's1',
        topicId: 't1',
        level: 'PG',
        path: [{ en: 'MA' }, { en: 'English' }, { en: 'Poetry' }],
      },
    ]);
  });

  it('asks for nothing when the text is too short', async () => {
    const { controller, prisma } = make();
    expect(await controller.find({ q: ' a ' })).toEqual([]);
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });
});
