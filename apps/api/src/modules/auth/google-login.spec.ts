import { ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { AuthService } from './auth.service';

jest.mock('./google-id-token', () => ({
  verifyGoogleIdToken: () => ({ email: 'a@b.test', name: 'Anu' }),
}));

function setup(user: object | null, clientIds = 'client-1') {
  const prisma = {
    user: {
      findUnique: jest.fn().mockResolvedValue(user),
      create: jest.fn(),
      update: jest.fn(),
    },
  };
  const config = { get: jest.fn().mockReturnValue(clientIds) };
  const service = new AuthService(
    prisma as never,
    {} as never,
    config as never,
    {} as never,
    {} as never,
  );
  jest
    .spyOn(service as never, 'googleKeys' as never)
    .mockResolvedValue([] as never);
  return { prisma, service };
}

describe('Google sign-in', () => {
  it('is off without a client id', async () => {
    await expect(setup(null, '').service.google('t')).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it('never takes over an account whose email was not verified', async () => {
    const { service, prisma } = setup({
      id: 'u',
      emailVerified: false,
      isActive: true,
    });
    await expect(service.google('t')).rejects.toThrow(ConflictException);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
});
