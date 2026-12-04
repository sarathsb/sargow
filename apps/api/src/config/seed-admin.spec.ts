import * as bcrypt from 'bcrypt';
import {
  assertSeedAdminFree,
  demoPassword,
  isHostedSeed,
  retirePublishedLogins,
  seedAdminCredentials,
} from '../../prisma/seed-admin';

const LOCAL = { DATABASE_URL: 'postgresql://u:p@localhost:5432/db' };
const REMOTE = { DATABASE_URL: 'postgresql://u:p@db.example.com:25060/db' };

describe('isHostedSeed', () => {
  it('trusts only a non-production run against a local database', () => {
    expect(isHostedSeed(LOCAL)).toBe(false);
    expect(isHostedSeed({ ...LOCAL, NODE_ENV: 'production' })).toBe(true);
    expect(isHostedSeed({ ...LOCAL, RENDER: 'true' })).toBe(true);
    // Forgetting NODE_ENV must not give a hosted database the demo logins.
    expect(isHostedSeed(REMOTE)).toBe(true);
    expect(isHostedSeed({})).toBe(true);
  });
});

describe('seedAdminCredentials', () => {
  const hosted = (extra: Record<string, string>) => () =>
    seedAdminCredentials({
      ...REMOTE,
      SEED_ADMIN_EMAIL: 'owner@sargow.in',
      SEED_ADMIN_PASSWORD: 'a-long-password',
      ...extra,
    });

  it('requires both values on a hosted database', () => {
    expect(hosted({ SEED_ADMIN_EMAIL: '' })).toThrow(/SEED_ADMIN_EMAIL/);
    expect(hosted({ SEED_ADMIN_PASSWORD: '' })).toThrow(/SEED_ADMIN_PASSWORD/);
  });
  it('rejects a short or published password', () => {
    expect(hosted({ SEED_ADMIN_PASSWORD: 'elevenchars' })).toThrow(/12/);
    expect(hosted({ SEED_ADMIN_PASSWORD: 'Admin@12345' })).toThrow();
  });
  it('rejects a .local email', () => {
    expect(hosted({ SEED_ADMIN_EMAIL: 'admin@sargow.local' })).toThrow(/local/);
  });
  it('trims and lower-cases the email, as password reset looks it up', () => {
    expect(hosted({ SEED_ADMIN_EMAIL: ' Owner@Sargow.in ' })()).toEqual({
      email: 'owner@sargow.in',
      password: 'a-long-password',
    });
  });
  it('keeps the demo login on a developer machine', () => {
    expect(seedAdminCredentials(LOCAL)).toEqual({
      email: 'admin@sargow.local',
      password: 'Admin@12345',
    });
  });
});

describe('demoPassword', () => {
  it('is unguessable on a hosted database, known locally', () => {
    const first = demoPassword(REMOTE, 'Teacher@12345');
    expect(first).not.toBe('Teacher@12345');
    expect(first.length).toBeGreaterThanOrEqual(32);
    expect(demoPassword(REMOTE, 'Teacher@12345')).not.toBe(first);
    expect(demoPassword(LOCAL, 'Teacher@12345')).toBe('Teacher@12345');
  });
});

describe('retirePublishedLogins', () => {
  const run = async (env: Record<string, string>, stored: string) => {
    const hash = await bcrypt.hash(stored, 4);
    const update = jest.fn().mockResolvedValue({});
    const findUnique = jest.fn(({ where }: { where: { email: string } }) =>
      Promise.resolve(
        where.email === 'student@sargow.local' ? { passwordHash: hash } : null,
      ),
    );
    const retired = await retirePublishedLogins(
      { user: { findUnique, update } },
      env,
    );
    return { retired, update, hash };
  };

  it('replaces a published password left by an earlier seed', async () => {
    const { retired, update, hash } = await run(REMOTE, 'Student@12345');
    expect(retired).toEqual(['student@sargow.local']);
    const [[args]] = update.mock.calls as [
      [{ data: { passwordHash: string } }],
    ];
    expect(args.data.passwordHash).not.toBe(hash);
  });
  it('leaves a changed password alone', async () => {
    const { retired, update } = await run(REMOTE, 'their-own-password');
    expect(retired).toEqual([]);
    expect(update).not.toHaveBeenCalled();
  });
  it('does nothing on a developer machine', async () => {
    const { retired, update } = await run(LOCAL, 'Student@12345');
    expect(retired).toEqual([]);
    expect(update).not.toHaveBeenCalled();
  });
});

describe('assertSeedAdminFree', () => {
  const db = (user: { roles: { role: { code: string } }[] } | null) => ({
    user: { findUnique: jest.fn().mockResolvedValue(user) },
  });
  const check = (env: Record<string, string>, codes: string[] | null) =>
    assertSeedAdminFree(
      db(codes && { roles: codes.map((code) => ({ role: { code } })) }),
      env,
      'owner@sargow.in',
    );

  it('refuses an address someone already registered', async () => {
    await expect(check(REMOTE, [])).rejects.toThrow(/already/);
  });
  it('allows a new address or the existing super admin', async () => {
    await expect(check(REMOTE, null)).resolves.toBeUndefined();
    await expect(check(REMOTE, ['SUPER_ADMIN'])).resolves.toBeUndefined();
  });
});
