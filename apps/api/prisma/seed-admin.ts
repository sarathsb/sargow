import { randomBytes } from 'node:crypto';
import * as bcrypt from 'bcrypt';

const DEMO = { email: 'admin@sargow.local', password: 'Admin@12345' };

/** Sample logins whose passwords are written in this repository. */
const PUBLISHED_LOGINS: [string, string][] = [
  [DEMO.email, DEMO.password],
  ['teacher@sargow.local', 'Teacher@12345'],
  ['student@sargow.local', 'Student@12345'],
  ['parent@sargow.local', 'Parent@12345'],
];

const LOCAL_DB_HOSTS = ['localhost', '127.0.0.1', '[::1]', 'postgres'];

/**
 * Anything but a non-production run against a local database counts as hosted,
 * so a forgotten NODE_ENV cannot publish the demo logins.
 */
export function isHostedSeed(env: NodeJS.ProcessEnv) {
  if (env.NODE_ENV === 'production' || env.RENDER) return true;
  try {
    return !LOCAL_DB_HOSTS.includes(new URL(env.DATABASE_URL ?? '').hostname);
  } catch {
    return true;
  }
}

/** Password for a sample account: unguessable when hosted, known locally. */
export function demoPassword(env: NodeJS.ProcessEnv, local: string) {
  return isHostedSeed(env) ? randomBytes(32).toString('hex') : local;
}

/** The first admin login. A hosted database never gets the demo account. */
export function seedAdminCredentials(env: NodeJS.ProcessEnv): {
  email: string;
  password: string;
} {
  const email = env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = env.SEED_ADMIN_PASSWORD;
  if (!isHostedSeed(env)) {
    return {
      email: email || DEMO.email,
      password: password || DEMO.password,
    };
  }
  if (!email) throw new Error('A hosted seed requires SEED_ADMIN_EMAIL');
  if (!password) throw new Error('A hosted seed requires SEED_ADMIN_PASSWORD');
  if (email.endsWith('.local')) {
    throw new Error('SEED_ADMIN_EMAIL must be a real mailbox, not .local');
  }
  if (password.length < 12 || password === DEMO.password) {
    throw new Error(
      'SEED_ADMIN_PASSWORD needs 12 or more characters and must not be the demo password',
    );
  }
  return { email, password };
}

type PasswordDb = {
  user: {
    findUnique(args: {
      where: { email: string };
    }): PromiseLike<{ passwordHash: string | null } | null>;
    update(args: {
      where: { email: string };
      data: { passwordHash: string };
    }): PromiseLike<unknown>;
  };
};

/** Gives a random password to demo accounts an earlier seed left open. */
export async function retirePublishedLogins(
  db: PasswordDb,
  env: NodeJS.ProcessEnv,
) {
  const retired: string[] = [];
  if (!isHostedSeed(env)) return retired;
  for (const [email, published] of PUBLISHED_LOGINS) {
    const user = await db.user.findUnique({ where: { email } });
    if (!user?.passwordHash) continue;
    if (!(await bcrypt.compare(published, user.passwordHash))) continue;
    const passwordHash = await bcrypt.hash(demoPassword(env, published), 12);
    await db.user.update({ where: { email }, data: { passwordHash } });
    retired.push(email);
  }
  return retired;
}

type RoleDb = {
  user: {
    findUnique(args: {
      where: { email: string };
      include: { roles: { include: { role: true } } };
    }): PromiseLike<{ roles: { role: { code: string } }[] } | null>;
  };
};

/** Stops the seed from promoting an account somebody else registered. */
export async function assertSeedAdminFree(
  db: RoleDb,
  env: NodeJS.ProcessEnv,
  email: string,
) {
  if (!isHostedSeed(env)) return;
  const user = await db.user.findUnique({
    where: { email },
    include: { roles: { include: { role: true } } },
  });
  if (user && !user.roles.some((r) => r.role.code === 'SUPER_ADMIN')) {
    throw new Error(
      'SEED_ADMIN_EMAIL already belongs to an account that is not a super admin. Check who registered it, or use another address.',
    );
  }
}
