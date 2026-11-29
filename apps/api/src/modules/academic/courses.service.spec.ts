import { BadRequestException } from '@nestjs/common';
import { CoursesService } from './courses.service';

const ORG = '11111111-1111-1111-1111-111111111111';
const EXAM = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';

function build(exam: unknown) {
  const prisma: any = {
    course: {
      findUnique: jest.fn().mockResolvedValue(null),
      findFirst: jest.fn().mockResolvedValue({ id: 'c1', organizationId: ORG }),
      create: jest
        .fn()
        .mockImplementation(({ data }: any) => ({ id: 'c1', ...data })),
      update: jest
        .fn()
        .mockImplementation(({ data }: any) => ({ id: 'c1', ...data })),
    },
    exam: { findFirst: jest.fn().mockResolvedValue(exam) },
  };
  const audit: any = { log: jest.fn() };
  return { service: new CoursesService(prisma, audit), prisma };
}

describe('CoursesService syllabus (examId)', () => {
  it('create rejects unknown or unpublished examId', async () => {
    const { service, prisma } = build(null);
    await expect(
      service.create(ORG, { name: 'Class 10', code: 'c10', examId: EXAM }, 'u'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.exam.findFirst.mock.calls[0][0].where).toMatchObject({
      id: EXAM,
      status: 'PUBLISHED',
      deletedAt: null,
    });
    expect(prisma.course.create).not.toHaveBeenCalled();
  });

  it('create stores a valid examId', async () => {
    const { service, prisma } = build({ id: EXAM });
    await service.create(
      ORG,
      { name: 'Class 10', code: 'c10', examId: EXAM },
      'u',
    );
    expect(prisma.course.create.mock.calls[0][0].data.examId).toBe(EXAM);
  });

  it('update rejects unknown examId and clears with null', async () => {
    const bad = build(null);
    await expect(
      bad.service.update(ORG, 'c1', { examId: EXAM }, 'u'),
    ).rejects.toBeInstanceOf(BadRequestException);

    const ok = build(null);
    await ok.service.update(ORG, 'c1', { examId: null }, 'u');
    expect(ok.prisma.exam.findFirst).not.toHaveBeenCalled();
    expect(ok.prisma.course.update.mock.calls[0][0].data.examId).toBeNull();
  });

  it('update leaves examId untouched when omitted', async () => {
    const { service, prisma } = build(null);
    await service.update(ORG, 'c1', { name: 'New name' }, 'u');
    expect(prisma.course.update.mock.calls[0][0].data.examId).toBeUndefined();
  });
});
