import { ConflictException } from '@nestjs/common';
import { UsersService } from './users.service';

function build(stored: number | null) {
  const prisma: any = {
    userPreference: {
      findUnique: jest
        .fn()
        .mockResolvedValue({ userId: 'u1', birthYear: stored }),
      update: jest.fn().mockResolvedValue({}),
    },
  };
  return { prisma, service: new UsersService(prisma) };
}

describe('UsersService.updatePreferences birth year lock', () => {
  it('allows setting the birth year the first time', async () => {
    const { prisma, service } = build(null);
    await service.updatePreferences('u1', { birthYear: 2012 });
    expect(prisma.userPreference.update).toHaveBeenCalled();
  });

  it('allows re-sending the same value', async () => {
    const { prisma, service } = build(2012);
    await service.updatePreferences('u1', { birthYear: 2012 });
    expect(prisma.userPreference.update).toHaveBeenCalled();
  });

  it('rejects changing a stored birth year with BIRTH_YEAR_LOCKED', async () => {
    const { prisma, service } = build(2012);
    const err = await service
      .updatePreferences('u1', { birthYear: 1990 })
      .catch((e) => e);
    expect(err).toBeInstanceOf(ConflictException);
    expect(err.getResponse()).toMatchObject({ code: 'BIRTH_YEAR_LOCKED' });
    expect(prisma.userPreference.update).not.toHaveBeenCalled();
  });
});
