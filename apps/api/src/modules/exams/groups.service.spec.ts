import { BadRequestException } from '@nestjs/common';
import { GroupsService } from './groups.service';

const make = (over: Record<string, unknown> = {}) => {
  const prisma = {
    educationGroup: {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn(),
      aggregate: jest.fn().mockResolvedValue({ _max: { sortOrder: 9 } }),
      create: jest.fn(({ data }) => Promise.resolve(data)),
      update: jest.fn(),
      delete: jest.fn(),
    },
    exam: { count: jest.fn().mockResolvedValue(0) },
    teacherProfile: { count: jest.fn().mockResolvedValue(0) },
    ...over,
  };
  return { prisma, service: new GroupsService(prisma as never) };
};

const dto = (en: string) => ({
  name: { en },
  color: 'blue' as const,
  tab: 'CLASSES' as const,
});

describe('GroupsService', () => {
  it('makes HIGH_SCHOOL_2 when HIGH_SCHOOL exists', async () => {
    const { prisma, service } = make();
    prisma.educationGroup.findMany.mockResolvedValue([{ code: 'HIGH_SCHOOL' }]);
    const created = await service.create(dto('High School'));
    expect(created).toMatchObject({ code: 'HIGH_SCHOOL_2', sortOrder: 10 });
  });

  it('prefixes a name that starts with a number', async () => {
    const { service } = make();
    expect(await service.create(dto('10th batch'))).toMatchObject({
      code: 'G_10TH_BATCH',
    });
  });

  it('rejects a name with no latin letters', async () => {
    const { service } = make();
    await expect(service.create(dto('ക്ലബ്'))).rejects.toThrow(
      BadRequestException,
    );
  });

  it('refuses to delete a system group', async () => {
    const { prisma, service } = make();
    prisma.educationGroup.findUnique.mockResolvedValue({
      code: 'HS',
      isSystem: true,
    });
    await expect(service.remove('HS')).rejects.toThrow(BadRequestException);
    expect(prisma.educationGroup.delete).not.toHaveBeenCalled();
  });

  it.each(['exam', 'teacherProfile'] as const)(
    'refuses to delete a group used by a %s',
    async (model) => {
      const { prisma, service } = make();
      prisma.educationGroup.findUnique.mockResolvedValue({
        code: 'CLUBS',
        isSystem: false,
      });
      prisma[model].count.mockResolvedValue(1);
      await expect(service.remove('CLUBS')).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.educationGroup.delete).not.toHaveBeenCalled();
    },
  );

  it('assertCodes rejects NOPE', async () => {
    const { prisma, service } = make();
    prisma.educationGroup.findMany.mockResolvedValue([{ code: 'HS' }]);
    await expect(service.assertCodes(['HS', 'NOPE'])).rejects.toThrow('NOPE');
    await expect(service.assertCodes(['HS'])).resolves.toBeUndefined();
  });
});
