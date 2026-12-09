import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import {
  MAX_MANAGED_CHILDREN,
  assertChildBirthYear,
  assertValidPin,
  cleanProfileName,
  pinLockedFor,
} from './managed-children';
import { ManagedChildrenService } from './managed-children.service';

const YEAR = new Date().getFullYear();

describe('managed child rules', () => {
  it('accepts children aged 2 to 10 only', () => {
    expect(() => assertChildBirthYear(YEAR - 2)).not.toThrow();
    expect(() => assertChildBirthYear(YEAR - 10)).not.toThrow();
    expect(() => assertChildBirthYear(YEAR - 1)).toThrow(BadRequestException);
    expect(() => assertChildBirthYear(YEAR - 11)).toThrow(BadRequestException);
    expect(() => assertChildBirthYear(YEAR - 15)).toThrow(BadRequestException);
  });

  it('keeps names short and plain', () => {
    expect(cleanProfileName('  Ammu   K ')).toBe('Ammu K');
    expect(() => cleanProfileName('   ')).toThrow(BadRequestException);
    expect(() => cleanProfileName('x'.repeat(31))).toThrow(BadRequestException);
  });

  it('wants 4 to 6 digits that are not all the same or a straight run', () => {
    for (const ok of ['4827', '90315', '271828']) {
      expect(() => assertValidPin(ok)).not.toThrow();
    }
    for (const bad of ['123', '1234567', '12a4', '', '0000', '1111', '1234']) {
      expect(() => assertValidPin(bad)).toThrow(BadRequestException);
    }
    expect(() => assertValidPin('4321')).toThrow(BadRequestException);
    expect(() => assertValidPin('345678')).toThrow(BadRequestException);
  });

  it('reports remaining lock minutes', () => {
    expect(pinLockedFor(null)).toBe(0);
    expect(pinLockedFor(new Date(Date.now() - 1000))).toBe(0);
    expect(pinLockedFor(new Date(Date.now() + 90_000))).toBe(2);
  });
});

type U = {
  id: string;
  displayName?: string;
  managedByUserId?: string | null;
  deletionRequestedAt?: Date | null;
  isActive?: boolean;
  profilePinHash?: string | null;
  passwordHash?: string | null;
  profilePinFailed?: number;
  profilePinLockedUntil?: Date | null;
  locale?: string;
};

async function build(
  opts: {
    parentPin?: string;
    parentBirthYear?: number;
    parentPassword?: string;
  } = {},
) {
  const users = new Map<string, U>();
  users.set('parent', {
    id: 'parent',
    locale: 'en',
    isActive: true,
    profilePinHash: opts.parentPin
      ? await bcrypt.hash(opts.parentPin, 4)
      : null,
    passwordHash: opts.parentPassword
      ? await bcrypt.hash(opts.parentPassword, 4)
      : null,
    profilePinFailed: 0,
    profilePinLockedUntil: null,
  });
  users.set('kid', {
    id: 'kid',
    displayName: 'Ammu',
    managedByUserId: 'parent',
    deletionRequestedAt: null,
    isActive: true,
  });
  users.set('other-kid', {
    id: 'other-kid',
    displayName: 'Other',
    managedByUserId: 'someone-else',
    deletionRequestedAt: null,
    isActive: true,
  });
  users.set('plain', { id: 'plain', isActive: true });
  const created: any[] = [];
  const links: any[] = [];
  const sessions: any[] = [];
  const prisma: any = {
    user: {
      findUniqueOrThrow: jest.fn(async ({ where }: any) => users.get(where.id)),
      findFirst: jest.fn(async ({ where }: any) => {
        const u = users.get(where.id);
        if (!u) return null;
        if (where.managedByUserId?.not === null && !u.managedByUserId)
          return null;
        if (
          typeof where.managedByUserId === 'string' &&
          u.managedByUserId !== where.managedByUserId
        )
          return null;
        if (where.deletionRequestedAt === null && u.deletionRequestedAt)
          return null;
        if (where.isActive === true && !u.isActive) return null;
        return u;
      }),
      count: jest.fn(async () => created.length + 1),
      create: jest.fn(async ({ data }: any) => {
        created.push(data);
        return { id: 'new-kid', displayName: data.displayName };
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const u = users.get(where.id)!;
        for (const [k, v] of Object.entries<any>(data)) {
          (u as any)[k] =
            v && typeof v === 'object' && 'increment' in v
              ? ((u as any)[k] ?? 0) + v.increment
              : v;
        }
        return u;
      }),
    },
    userPreference: {
      findUnique: jest.fn(async () => ({
        birthYear: opts.parentBirthYear ?? YEAR - 38,
      })),
    },
    role: { findUnique: jest.fn().mockResolvedValue({ id: 'role-user' }) },
    familyLink: {
      create: jest.fn(async ({ data }: any) => {
        links.push(data);
        return data;
      }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    userSession: {
      deleteMany: jest.fn(async (a: any) => {
        sessions.push(['delete', a.where]);
        return { count: 1 };
      }),
      updateMany: jest.fn(async (a: any) => {
        sessions.push(['revoke', a.where]);
        return { count: 1 };
      }),
    },
    deviceToken: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
    $executeRaw: jest.fn().mockResolvedValue(1),
    $transaction: jest.fn(async (arg: any) =>
      typeof arg === 'function' ? arg(prisma) : Promise.all(arg),
    ),
  };
  const auth: any = {
    issueProfileSession: jest.fn(async (id: string) => ({
      accessToken: `access-${id}`,
      refreshToken: `refresh-${id}`,
    })),
  };
  const audit: any = { log: jest.fn().mockResolvedValue(undefined) };
  const svc = new ManagedChildrenService(prisma, auth, audit);
  return { svc, users, created, links, sessions, auth, audit, prisma };
}

describe('ManagedChildrenService', () => {
  describe('create', () => {
    it('makes a login-less child with consent and an active link', async () => {
      const { svc, created, links } = await build();
      const out = await svc.create('parent', {
        name: ' Ammu ',
        birthYear: YEAR - 6,
        consentVersion: 'v1',
      });
      expect(out).toEqual({
        id: 'new-kid',
        name: 'Ammu',
        birthYear: YEAR - 6,
      });
      const data = created[0];
      expect(data.managedByUserId).toBe('parent');
      expect(data.email).toBeUndefined();
      expect(data.phone).toBeUndefined();
      expect(data.passwordHash).toBeUndefined();
      expect(data.parentalConsentByUserId).toBe('parent');
      expect(data.preference.create.birthYear).toBe(YEAR - 6);
      expect(links[0]).toMatchObject({
        parentUserId: 'parent',
        studentUserId: 'new-kid',
        status: 'ACTIVE',
        source: 'MANAGED',
        consentVersion: 'v1',
      });
    });

    it('refuses a minor parent, an older child and a sixth profile', async () => {
      const young = await build({ parentBirthYear: YEAR - 15 });
      await expect(
        young.svc.create('parent', {
          name: 'A',
          birthYear: YEAR - 5,
          consentVersion: 'v1',
        }),
      ).rejects.toThrow(ForbiddenException);

      const { svc, prisma } = await build();
      await expect(
        svc.create('parent', {
          name: 'A',
          birthYear: YEAR - 14,
          consentVersion: 'v1',
        }),
      ).rejects.toThrow(BadRequestException);

      prisma.user.count.mockResolvedValue(MAX_MANAGED_CHILDREN);
      await expect(
        svc.create('parent', {
          name: 'A',
          birthYear: YEAR - 5,
          consentVersion: 'v1',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('enter', () => {
    it('needs a parent PIN first', async () => {
      const { svc, auth } = await build();
      await expect(svc.enter('parent', 's1', 'kid')).rejects.toMatchObject({
        response: { code: 'PIN_REQUIRED' },
      });
      expect(auth.issueProfileSession).not.toHaveBeenCalled();
    });

    it("gives the child a session and ends the parent's", async () => {
      const { svc, auth, sessions } = await build({ parentPin: '4827' });
      const out = await svc.enter('parent', 'parent-session', 'kid');
      expect(out.accessToken).toBe('access-kid');
      expect(out.profile).toEqual({ id: 'kid', name: 'Ammu' });
      expect(auth.issueProfileSession).toHaveBeenCalledWith('kid', undefined);
      expect(sessions).toContainEqual([
        'revoke',
        { id: 'parent-session', userId: 'parent', revokedAt: null },
      ]);
    });

    it("treats another parent's child, a plain user and a removed child as not found", async () => {
      const { svc, users } = await build({ parentPin: '4827' });
      for (const id of ['other-kid', 'plain', 'missing']) {
        await expect(svc.enter('parent', 's', id)).rejects.toThrow(
          NotFoundException,
        );
      }
      users.get('kid')!.deletionRequestedAt = new Date();
      await expect(svc.enter('parent', 's', 'kid')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('leave', () => {
    it('returns the parent session for the right PIN', async () => {
      const { svc, auth, sessions } = await build({ parentPin: '4827' });
      const out = await svc.leave('kid', '4827');
      expect(out.accessToken).toBe('access-parent');
      expect(auth.issueProfileSession).toHaveBeenCalledWith(
        'parent',
        undefined,
      );
      expect(sessions).toContainEqual(['delete', { userId: 'kid' }]);
    });

    it('refuses a wrong PIN and gives no session', async () => {
      const { svc, auth } = await build({ parentPin: '4827' });
      await expect(svc.leave('kid', '1357')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(auth.issueProfileSession).not.toHaveBeenCalled();
    });

    it('locks after five wrong PINs, even for the right one', async () => {
      const { svc, users, auth } = await build({ parentPin: '4827' });
      for (let i = 0; i < 5; i += 1) {
        await expect(svc.leave('kid', '1357')).rejects.toThrow(
          UnauthorizedException,
        );
      }
      expect(users.get('parent')!.profilePinLockedUntil).toBeInstanceOf(Date);
      await expect(svc.leave('kid', '4827')).rejects.toMatchObject({
        response: { code: 'PIN_LOCKED' },
      });
      expect(auth.issueProfileSession).not.toHaveBeenCalled();
    });

    it('resets the failure count after a right PIN', async () => {
      const { svc, users } = await build({ parentPin: '4827' });
      await expect(svc.leave('kid', '1357')).rejects.toThrow();
      expect(users.get('parent')!.profilePinFailed).toBe(1);
      await svc.leave('kid', '4827');
      expect(users.get('parent')!.profilePinFailed).toBe(0);
    });

    it('only works from a child profile', async () => {
      const { svc } = await build({ parentPin: '4827' });
      await expect(svc.leave('parent', '4827')).rejects.toThrow(
        ForbiddenException,
      );
      await expect(svc.leave('plain', '4827')).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('setPin', () => {
    it('sets a first PIN as a hash, never plain', async () => {
      const { svc, users } = await build();
      await svc.setPin('parent', '4827');
      const hash = users.get('parent')!.profilePinHash!;
      expect(hash).not.toContain('4827');
      expect(await bcrypt.compare('4827', hash)).toBe(true);
    });

    it('needs the current PIN to change it', async () => {
      const { svc, users } = await build({ parentPin: '4827' });
      await expect(svc.setPin('parent', '9051')).rejects.toMatchObject({
        response: { code: 'CURRENT_PIN_REQUIRED' },
      });
      await expect(
        svc.setPin('parent', '9051', { currentPin: '0000' }),
      ).rejects.toThrow(UnauthorizedException);
      await svc.setPin('parent', '9051', { currentPin: '4827' });
      expect(
        await bcrypt.compare('9051', users.get('parent')!.profilePinHash!),
      ).toBe(true);
    });

    it('lets the account password replace a forgotten PIN', async () => {
      const { svc, users } = await build({
        parentPin: '4827',
        parentPassword: 'Right-Pass-1',
      });
      await expect(
        svc.setPin('parent', '9051', { password: 'wrong' }),
      ).rejects.toThrow(UnauthorizedException);
      expect(
        await bcrypt.compare('4827', users.get('parent')!.profilePinHash!),
      ).toBe(true);
      await svc.setPin('parent', '9051', { password: 'Right-Pass-1' });
      expect(
        await bcrypt.compare('9051', users.get('parent')!.profilePinHash!),
      ).toBe(true);
    });

    it('cannot use a password on an account that has none', async () => {
      const { svc } = await build({ parentPin: '4827' });
      await expect(
        svc.setPin('parent', '9051', { password: 'anything' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('refuses easy PINs and minors', async () => {
      const { svc } = await build();
      await expect(svc.setPin('parent', '1234')).rejects.toThrow(
        BadRequestException,
      );
      const minor = await build({ parentBirthYear: YEAR - 12 });
      await expect(minor.svc.setPin('parent', '4827')).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('remove', () => {
    it('locks the profile and queues its erasure', async () => {
      const { svc, users, audit } = await build();
      await svc.remove('parent', 'kid');
      const kid = users.get('kid')!;
      expect(kid.isActive).toBe(false);
      expect(kid.deletionRequestedAt).toEqual(new Date(0));
      expect(audit.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'MANAGED_CHILD_REMOVED' }),
      );
    });

    it("cannot remove somebody else's child", async () => {
      const { svc, users } = await build();
      await expect(svc.remove('parent', 'other-kid')).rejects.toThrow(
        NotFoundException,
      );
      expect(users.get('other-kid')!.isActive).toBe(true);
    });
  });
});
