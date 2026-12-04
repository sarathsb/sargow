import { JwtService } from '@nestjs/jwt';
import { RealtimeService } from './realtime.service';

const secret = 'test-secret-test-secret-test-secret';

function make(session: { id: string } | null) {
  const findFirst = jest.fn().mockResolvedValue(session);
  const service = new RealtimeService(
    {} as never,
    { getOrThrow: () => secret, get: () => 'api/v1' } as never,
    { userSession: { findFirst } } as never,
  );
  return { service, findFirst };
}

const hello = (key = secret) =>
  JSON.stringify({
    token: new JwtService().sign({ sub: 'u1', sid: 's1' }, { secret: key }),
  });

describe('RealtimeService.authenticate', () => {
  it('accepts a good token with a live session', async () => {
    await expect(
      make({ id: 's1' }).service.authenticate(hello()),
    ).resolves.toBe('u1');
  });

  it('refuses a revoked session', async () => {
    await expect(make(null).service.authenticate(hello())).resolves.toBeNull();
  });

  it('refuses a forged token or junk without touching the database', async () => {
    const { service, findFirst } = make({ id: 's1' });
    await expect(
      service.authenticate(hello('x'.repeat(40))),
    ).resolves.toBeNull();
    await expect(service.authenticate('not json')).resolves.toBeNull();
    expect(findFirst).not.toHaveBeenCalled();
  });
});
