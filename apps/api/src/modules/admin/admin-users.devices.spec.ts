import { AdminUsersService } from './admin-users.service';

const session = (id: string, deviceInfo: unknown) => ({
  id,
  deviceInfo,
  ipAddress: null,
  createdAt: new Date(),
  lastUsedAt: null,
  expiresAt: new Date(Date.now() + 60_000),
  revokedAt: null,
});

describe('AdminUsersService.devices', () => {
  it('reports each session device as the browser name only', async () => {
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({ id: 'u1' }),
        findFirst: jest.fn().mockResolvedValue({ id: 'u1' }),
      },
      deviceToken: { findMany: jest.fn().mockResolvedValue([]) },
      userSession: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            session('s1', { userAgent: 'Chrome', fingerprint: 'abc' }),
            session('s2', null),
          ]),
      },
    };
    const service = new (
      AdminUsersService as unknown as new (p: unknown) => AdminUsersService
    )(prisma);

    const { sessions } = await service.devices('u1');

    expect(sessions.map((s) => s.deviceInfo)).toEqual(['Chrome', null]);
  });
});
