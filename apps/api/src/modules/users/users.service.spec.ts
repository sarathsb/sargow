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

describe('leaderboard nickname', () => {
  const setup = () => {
    const update = jest.fn().mockResolvedValue({});
    const service = new UsersService({
      userPreference: {
        findUnique: jest.fn().mockResolvedValue({ userId: 'u' }),
        update,
      },
    } as never);
    return { service, update };
  };

  it('saves a tidy nickname', async () => {
    const { service, update } = setup();
    await service.updatePreferences('u', {
      leaderboardNickname: '  Blue   Star ',
    });
    expect(update.mock.calls[0][0].data).toEqual({
      leaderboardNickname: 'Blue Star',
    });
  });

  it('clears it with an empty string', async () => {
    const { service, update } = setup();
    await service.updatePreferences('u', { leaderboardNickname: '' });
    expect(update.mock.calls[0][0].data).toEqual({ leaderboardNickname: null });
  });

  it('refuses digits (so no phone numbers)', async () => {
    const { service, update } = setup();
    await expect(
      service.updatePreferences('u', { leaderboardNickname: 'a98470' }),
    ).rejects.toThrow(/nickname/i);
    expect(update).not.toHaveBeenCalled();
  });
});
