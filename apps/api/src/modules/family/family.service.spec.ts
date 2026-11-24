import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { FamilyLinkSource, FamilyLinkStatus } from '@prisma/client';
import { FamilyService } from './family.service';
import { INVITE_CODE_ALPHABET, generateInviteCode } from './invite-code';

const future = () => new Date(Date.now() + 60_000);
const past = () => new Date(Date.now() - 60_000);

const ADULT_YEAR = new Date().getFullYear() - 40;
const MINOR_YEAR = new Date().getFullYear() - 12;
/** 11:30 IST: outside quiet hours. */
const DAYTIME = new Date('2026-11-24T06:00:00Z');
/** 23:00 IST: inside quiet hours. */
const NIGHT = new Date('2026-11-24T17:30:00Z');

function build(parentBirthYear: number | null = ADULT_YEAR) {
  const calls: string[] = [];
  const prisma: any = {
    familyInvite: {
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn(async ({ data }: any) => ({ id: 'inv-1', ...data })),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn().mockResolvedValue({}),
      delete: jest.fn().mockResolvedValue({}),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    familyLink: {
      count: jest.fn().mockResolvedValue(0),
      findUnique: jest.fn().mockResolvedValue(null),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(async ({ data }: any) => ({ id: 'link-1', ...data })),
      update: jest.fn(async ({ data }: any) => ({ id: 'link-1', ...data })),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    user: {
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUnique: jest.fn().mockResolvedValue({ displayName: 'Amma' }),
    },
    userPreference: {
      findUnique: jest.fn(async ({ where }: any) =>
        where.userId === 'child' || parentBirthYear === null
          ? null
          : { birthYear: parentBirthYear },
      ),
    },
    exam: { findUnique: jest.fn() },
    $executeRaw: jest.fn(async (_s: TemplateStringsArray, ...v: unknown[]) => {
      calls.push(`lock:${String(v[0])}`);
      return 1;
    }),
    $queryRaw: jest.fn(async () => {
      calls.push('invite-for-update');
      return [];
    }),
    $transaction: jest.fn((cb: (tx: any) => unknown) => {
      calls.push('tx');
      return cb(prisma);
    }),
  };
  const notifications = {
    notifyUsers: jest.fn().mockResolvedValue({ created: 1 }),
    createNotificationRows: jest
      .fn()
      .mockResolvedValue({ userIds: ['child'], title: 't', body: 'b' }),
    pushForRows: jest.fn().mockResolvedValue({}),
  };
  const service = new FamilyService(prisma, notifications as any);
  service.clock = () => DAYTIME;
  return { prisma, notifications, service, calls };
}

async function forbiddenCode(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(ForbiddenException);
    return ((e as ForbiddenException).getResponse() as { code: string }).code;
  }
  return null;
}

const openInvite = (over: Record<string, unknown> = {}) => ({
  id: 'inv-1',
  code: 'ABCD2345',
  studentUserId: 'child',
  expiresAt: future(),
  usedAt: null,
  ...over,
});

describe('generateInviteCode', () => {
  it('returns 8 chars from the allowed alphabet', () => {
    for (let i = 0; i < 50; i += 1) {
      const code = generateInviteCode();
      expect(code).toHaveLength(8);
      for (const ch of code) expect(INVITE_CODE_ALPHABET).toContain(ch);
    }
  });
});

describe('FamilyService.createInvite', () => {
  it('returns code, url and 7 day expiry', async () => {
    const { service } = build();
    const res = await service.createInvite('child');
    expect(res.code).toHaveLength(8);
    expect(res.url).toBe(`https://sargow.in/join/${res.code}`);
    const days = (res.expiresAt.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.99);
    expect(days).toBeLessThanOrEqual(7);
  });

  it('rejects the 4th open invite', async () => {
    const { service, prisma } = build();
    prisma.familyInvite.count.mockResolvedValue(3);
    await expect(service.createInvite('child')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(prisma.familyInvite.create).not.toHaveBeenCalled();
  });
});

describe('FamilyService.previewInvite', () => {
  it('exposes only child name and class', async () => {
    const { service, prisma } = build();
    prisma.familyInvite.findUnique.mockResolvedValue(openInvite());
    prisma.user.findUnique.mockResolvedValue({ displayName: 'Anu' });
    prisma.userPreference.findUnique.mockResolvedValue({
      preferredExamIds: ['exam-1'],
    });
    prisma.exam.findUnique.mockResolvedValue({ name: { en: 'Class 8' } });
    await expect(service.previewInvite('ABCD2345')).resolves.toEqual({
      childDisplayName: 'Anu',
      className: 'Class 8',
    });
  });

  it('returns null class when none stored, 410 when expired', async () => {
    const { service, prisma } = build();
    prisma.familyInvite.findUnique.mockResolvedValue(openInvite());
    prisma.user.findUnique.mockResolvedValue({ displayName: 'Anu' });
    await expect(service.previewInvite('ABCD2345')).resolves.toEqual({
      childDisplayName: 'Anu',
      className: null,
    });
    prisma.familyInvite.findUnique.mockResolvedValue(
      openInvite({ expiresAt: past() }),
    );
    await expect(service.previewInvite('ABCD2345')).rejects.toBeInstanceOf(
      GoneException,
    );
  });
});

describe('FamilyService.acceptInvite', () => {
  it('creates ACTIVE link with consentAt and sets child parentalConsentAt when empty', async () => {
    const { service, prisma, notifications } = build();
    prisma.familyInvite.findUnique.mockResolvedValue(openInvite());
    const link = await service.acceptInvite(
      'parent',
      'ABCD2345',
      '2026-11-draft',
    );

    expect(link).toMatchObject({
      status: FamilyLinkStatus.ACTIVE,
      source: FamilyLinkSource.INVITE,
      consentVersion: '2026-11-draft',
    });
    expect(link.consentAt).toBeInstanceOf(Date);
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: 'child', parentalConsentAt: null },
      data: expect.objectContaining({ parentalConsentByUserId: 'parent' }),
    });
    expect(prisma.familyInvite.update).toHaveBeenCalledWith({
      where: { id: 'inv-1' },
      data: expect.objectContaining({ usedByUserId: 'parent' }),
    });
    expect(prisma.$queryRaw).toHaveBeenCalled();
    expect(notifications.notifyUsers).toHaveBeenCalledTimes(1);
    expect(notifications.notifyUsers).toHaveBeenCalledWith(
      expect.objectContaining({
        userIds: ['child'],
        title: { en: 'Family', ml: 'കുടുംബം' },
        body: {
          en: 'Amma joined your family on Sargow',
          ml: 'Amma നിങ്ങളുടെ കുടുംബത്തിൽ ചേർന്നു',
        },
      }),
    );
  });

  it('rejects expired code with 410', async () => {
    const { service, prisma } = build();
    prisma.familyInvite.findUnique.mockResolvedValue(
      openInvite({ expiresAt: past() }),
    );
    await expect(
      service.acceptInvite('parent', 'ABCD2345', 'v'),
    ).rejects.toBeInstanceOf(GoneException);
  });

  it('rejects already used code with 410', async () => {
    const { service, prisma } = build();
    prisma.familyInvite.findUnique.mockResolvedValue(
      openInvite({ usedAt: new Date() }),
    );
    await expect(
      service.acceptInvite('parent', 'ABCD2345', 'v'),
    ).rejects.toBeInstanceOf(GoneException);
    expect(prisma.familyLink.create).not.toHaveBeenCalled();
  });

  it('rejects an (adult) student accepting own code with 400', async () => {
    const { service, prisma } = build();
    prisma.familyInvite.findUnique.mockResolvedValue(openInvite());
    prisma.userPreference.findUnique.mockResolvedValue({
      birthYear: ADULT_YEAR,
    });
    await expect(
      service.acceptInvite('child', 'ABCD2345', 'v'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects the 5th active parent with 409', async () => {
    const { service, prisma } = build();
    prisma.familyInvite.findUnique.mockResolvedValue(openInvite());
    prisma.familyLink.count.mockResolvedValue(4);
    await expect(
      service.acceptInvite('parent', 'ABCD2345', 'v'),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.familyLink.create).not.toHaveBeenCalled();
  });

  it('reactivates a REVOKED link with fresh consent', async () => {
    const { service, prisma } = build();
    prisma.familyInvite.findUnique.mockResolvedValue(openInvite());
    prisma.familyLink.findUnique.mockResolvedValue({
      id: 'link-9',
      status: FamilyLinkStatus.REVOKED,
      consentAt: null,
    });
    await service.acceptInvite('parent', 'ABCD2345', 'v2');
    expect(prisma.familyLink.create).not.toHaveBeenCalled();
    expect(prisma.familyLink.update).toHaveBeenCalledWith({
      where: { id: 'link-9' },
      data: expect.objectContaining({
        status: FamilyLinkStatus.ACTIVE,
        revokedAt: null,
        consentVersion: 'v2',
      }),
    });
  });

  it('returns an already consented ACTIVE link without duplicating or notifying, and still burns the invite', async () => {
    const { service, prisma, notifications } = build();
    prisma.familyInvite.findUnique.mockResolvedValue(openInvite());
    const existing = {
      id: 'link-9',
      status: FamilyLinkStatus.ACTIVE,
      consentAt: new Date(),
    };
    prisma.familyLink.findUnique.mockResolvedValue(existing);
    await expect(service.acceptInvite('parent', 'ABCD2345', 'v')).resolves.toBe(
      existing,
    );
    expect(prisma.familyLink.create).not.toHaveBeenCalled();
    expect(prisma.familyLink.update).not.toHaveBeenCalled();
    expect(prisma.familyInvite.update).toHaveBeenCalled();
    expect(notifications.notifyUsers).not.toHaveBeenCalled();
    expect(notifications.createNotificationRows).not.toHaveBeenCalled();
  });

  it('does not fail when the notification fails', async () => {
    const { service, prisma, notifications } = build();
    prisma.familyInvite.findUnique.mockResolvedValue(openInvite());
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    notifications.notifyUsers.mockRejectedValue(new Error('fcm down'));
    await expect(
      service.acceptInvite('parent', 'ABCD2345', 'v'),
    ).resolves.toBeDefined();
  });

  it('takes the per-student family lock first, then the invite row lock', async () => {
    const { service, prisma, calls } = build();
    prisma.familyInvite.findUnique.mockResolvedValue(openInvite());
    await service.acceptInvite('parent', 'ABCD2345', 'v');
    expect(calls.slice(0, 3)).toEqual([
      'tx',
      'lock:family:child',
      'invite-for-update',
    ]);
  });

  it('writes only the in-app row during quiet hours, no push', async () => {
    const { service, prisma, notifications } = build();
    service.clock = () => NIGHT;
    prisma.familyInvite.findUnique.mockResolvedValue(openInvite());
    await service.acceptInvite('parent', 'ABCD2345', 'v');
    expect(notifications.createNotificationRows).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({ userIds: ['child'] }),
    );
    expect(notifications.notifyUsers).not.toHaveBeenCalled();
    expect(notifications.pushForRows).not.toHaveBeenCalled();
  });
});

describe('FamilyService adult-only consent (PARENT_MUST_BE_ADULT)', () => {
  it.each([
    ['a minor', MINOR_YEAR],
    ['an unknown-age', null],
  ])('acceptInvite rejects %s caller and writes nothing', async (_l, year) => {
    const { service, prisma, notifications } = build(year);
    prisma.familyInvite.findUnique.mockResolvedValue(openInvite());
    expect(
      await forbiddenCode(service.acceptInvite('parent', 'ABCD2345', 'v')),
    ).toBe('PARENT_MUST_BE_ADULT');
    expect(prisma.familyLink.create).not.toHaveBeenCalled();
    expect(prisma.familyLink.update).not.toHaveBeenCalled();
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
    // The code is not burnt: the parent can set a birth year and retry.
    expect(prisma.familyInvite.update).not.toHaveBeenCalled();
    expect(notifications.notifyUsers).not.toHaveBeenCalled();
  });

  it.each([
    ['a minor', MINOR_YEAR],
    ['an unknown-age', null],
  ])('confirmLink rejects %s caller and writes nothing', async (_l, year) => {
    const { service, prisma } = build(year);
    prisma.familyLink.findFirst.mockResolvedValue({
      id: 'link-1',
      parentUserId: 'parent',
      studentUserId: 'child',
      status: FamilyLinkStatus.PENDING,
    });
    expect(
      await forbiddenCode(service.confirmLink('parent', 'link-1', 'v')),
    ).toBe('PARENT_MUST_BE_ADULT');
    expect(prisma.familyLink.updateMany).not.toHaveBeenCalled();
    expect(prisma.familyLink.update).not.toHaveBeenCalled();
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
  });

  it('accepts and confirms for an adult caller', async () => {
    const { service, prisma } = build(ADULT_YEAR);
    prisma.familyInvite.findUnique.mockResolvedValue(openInvite());
    await expect(
      service.acceptInvite('parent', 'ABCD2345', 'v'),
    ).resolves.toMatchObject({ status: FamilyLinkStatus.ACTIVE });
    prisma.familyLink.findFirst.mockResolvedValue({
      id: 'link-1',
      parentUserId: 'parent',
      studentUserId: 'child',
      status: FamilyLinkStatus.PENDING,
    });
    prisma.familyLink.findUnique.mockResolvedValue({ id: 'link-1' });
    await expect(
      service.confirmLink('parent', 'link-1', 'v'),
    ).resolves.toBeDefined();
  });

  it('previewInvite stays open to any caller (no consent written)', async () => {
    const { service, prisma } = build(MINOR_YEAR);
    prisma.familyInvite.findUnique.mockResolvedValue(openInvite());
    prisma.user.findUnique.mockResolvedValue({ displayName: 'Anu' });
    await expect(service.previewInvite('ABCD2345')).resolves.toMatchObject({
      childDisplayName: 'Anu',
    });
  });
});

describe('FamilyService.confirmLink', () => {
  const pending = {
    id: 'link-1',
    parentUserId: 'parent',
    studentUserId: 'child',
    status: FamilyLinkStatus.PENDING,
  };

  it('sets consent with a guarded updateMany under the student lock', async () => {
    const { service, prisma, calls } = build();
    prisma.familyLink.findFirst.mockResolvedValue(pending);
    prisma.familyLink.findUnique.mockResolvedValue({ id: 'link-1' });
    await service.confirmLink('parent', 'link-1', 'v');
    expect(prisma.familyLink.findFirst).toHaveBeenCalledWith({
      where: expect.objectContaining({ id: 'link-1', parentUserId: 'parent' }),
    });
    expect(calls.slice(0, 2)).toEqual(['tx', 'lock:family:child']);
    expect(prisma.familyLink.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'link-1',
        parentUserId: 'parent',
        status: { not: FamilyLinkStatus.REVOKED },
      },
      data: expect.objectContaining({
        consentVersion: 'v',
        consentAt: expect.any(Date),
        status: FamilyLinkStatus.ACTIVE,
      }),
    });
    expect(prisma.user.updateMany).toHaveBeenCalled();
  });

  it('404s for another parent', async () => {
    const { service, prisma } = build();
    prisma.familyLink.findFirst.mockResolvedValue(null);
    await expect(
      service.confirmLink('other', 'link-1', 'v'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.familyLink.update).not.toHaveBeenCalled();
    expect(prisma.familyLink.updateMany).not.toHaveBeenCalled();
  });

  it('404s when the link was revoked after the read, and writes no consent', async () => {
    const { service, prisma } = build();
    prisma.familyLink.findFirst.mockResolvedValue(pending);
    prisma.familyLink.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      service.confirmLink('parent', 'link-1', 'v'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.familyLink.update).not.toHaveBeenCalled();
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
  });

  it('409s when the child already has 4 other ACTIVE parents', async () => {
    const { service, prisma } = build();
    prisma.familyLink.findFirst.mockResolvedValue(pending);
    prisma.familyLink.count.mockResolvedValue(4);
    await expect(
      service.confirmLink('parent', 'link-1', 'v'),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.familyLink.count).toHaveBeenCalledWith({
      where: {
        studentUserId: 'child',
        status: FamilyLinkStatus.ACTIVE,
        parentUserId: { not: 'parent' },
      },
    });
    expect(prisma.familyLink.updateMany).not.toHaveBeenCalled();
  });
});

describe('FamilyService.revokeLink restores limited mode', () => {
  const consenting = (over: Record<string, unknown> = {}) => ({
    id: 'link-1',
    parentUserId: 'parent',
    studentUserId: 'child',
    status: FamilyLinkStatus.ACTIVE,
    consentAt: new Date('2026-11-01T00:00:00Z'),
    ...over,
  });

  it.each(['parent', 'child'])(
    'clears the child consent when the last consenter is revoked by the %s',
    async (who) => {
      const { service, prisma, calls } = build();
      prisma.familyLink.findFirst
        .mockResolvedValueOnce(consenting())
        .mockResolvedValueOnce(null);
      await service.revokeLink(who, 'link-1');
      expect(calls.slice(0, 2)).toEqual(['tx', 'lock:family:child']);
      expect(prisma.familyLink.findFirst).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: {
            studentUserId: 'child',
            id: { not: 'link-1' },
            status: FamilyLinkStatus.ACTIVE,
            consentAt: { not: null },
          },
        }),
      );
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'child' },
        data: { parentalConsentAt: null, parentalConsentByUserId: null },
      });
    },
  );

  it('re-points consent to a remaining consenting parent', async () => {
    const { service, prisma } = build();
    const otherAt = new Date('2026-11-05T00:00:00Z');
    prisma.familyLink.findFirst
      .mockResolvedValueOnce(consenting())
      .mockResolvedValueOnce({ parentUserId: 'parent-2', consentAt: otherAt });
    await service.revokeLink('parent', 'link-1');
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'child' },
      data: { parentalConsentAt: otherAt, parentalConsentByUserId: 'parent-2' },
    });
  });

  it('a non-consenting centre link revoke leaves the child consent alone', async () => {
    const { service, prisma } = build();
    prisma.familyLink.findFirst.mockResolvedValueOnce(
      consenting({ consentAt: null }),
    );
    await service.revokeLink('parent', 'link-1');
    expect(prisma.familyLink.update).toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
});

describe('FamilyService.revokeLink', () => {
  it.each(['parent', 'child'])(
    'sets REVOKED, revokedAt and clears consent when %s revokes',
    async (who) => {
      const { service, prisma } = build();
      prisma.familyLink.findFirst.mockResolvedValue({
        id: 'link-1',
        status: FamilyLinkStatus.ACTIVE,
      });
      await service.revokeLink(who, 'link-1');
      expect(prisma.familyLink.findFirst).toHaveBeenCalledWith({
        where: {
          id: 'link-1',
          OR: [{ parentUserId: who }, { studentUserId: who }],
        },
      });
      expect(prisma.familyLink.update).toHaveBeenCalledWith({
        where: { id: 'link-1' },
        data: {
          status: FamilyLinkStatus.REVOKED,
          revokedAt: expect.any(Date),
          consentAt: null,
          consentVersion: null,
        },
      });
    },
  );

  it('404s for a stranger', async () => {
    const { service, prisma } = build();
    prisma.familyLink.findFirst.mockResolvedValue(null);
    await expect(service.revokeLink('x', 'link-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('FamilyService invites', () => {
  it('deleteInvite 404s for another student or a used invite (atomic deleteMany)', async () => {
    const { service, prisma } = build();
    prisma.familyInvite.deleteMany.mockResolvedValue({ count: 0 });
    await expect(service.deleteInvite('x', 'inv-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.familyInvite.deleteMany).toHaveBeenCalledWith({
      where: { id: 'inv-1', studentUserId: 'x', usedAt: null },
    });
    expect(prisma.familyInvite.delete).not.toHaveBeenCalled();
  });

  it('deleteInvite deletes an unused own invite', async () => {
    const { service } = build();
    await expect(service.deleteInvite('child', 'inv-1')).resolves.toEqual({
      deleted: true,
    });
  });

  it('createInvite counts open invites under the per-student lock', async () => {
    const { service, calls, prisma } = build();
    await service.createInvite('child');
    expect(calls.slice(0, 2)).toEqual(['tx', 'lock:family:child']);
    expect(prisma.familyInvite.count).toHaveBeenCalled();
  });
});

/**
 * Stateful fake: transactions run concurrently, except that a
 * pg_advisory_xact_lock on the same key waits until the holder's transaction ends.
 */
function buildConcurrent(existingParents: number) {
  const tick = () => new Promise((r) => setImmediate(r));
  const locks = new Map<string, Promise<void>>();
  const links: any[] = Array.from({ length: existingParents }, (_, i) => ({
    id: `l${i}`,
    parentUserId: `p${i}`,
    studentUserId: 'child',
    status: FamilyLinkStatus.ACTIVE,
    consentAt: new Date(),
  }));
  const invites: any[] = ['AAAA2222', 'BBBB3333'].map((code, i) => ({
    id: `inv-${i}`,
    code,
    studentUserId: 'child',
    expiresAt: future(),
    usedAt: null,
  }));
  const base: any = {
    familyInvite: {
      findUnique: jest.fn(
        async ({ where }: any) =>
          invites.find((i) => i.code === where.code) ?? null,
      ),
      update: jest.fn(async ({ where, data }: any) => {
        Object.assign(
          invites.find((i) => i.id === where.id),
          data,
        );
        return {};
      }),
    },
    familyLink: {
      count: jest.fn(async ({ where }: any) => {
        await tick();
        return links.filter(
          (l) =>
            l.studentUserId === where.studentUserId &&
            l.status === where.status &&
            l.parentUserId !== where.parentUserId.not,
        ).length;
      }),
      findUnique: jest.fn(async () => null),
      create: jest.fn(async ({ data }: any) => {
        await tick();
        const row = { id: `new-${links.length}`, ...data };
        links.push(row);
        return row;
      }),
    },
    user: {
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUnique: jest.fn().mockResolvedValue({ displayName: 'Amma' }),
    },
    userPreference: {
      findUnique: jest.fn().mockResolvedValue({ birthYear: ADULT_YEAR }),
    },
    $queryRaw: jest.fn(async () => []),
  };
  base.$transaction = jest.fn(async (fn: any) => {
    const held: Array<() => void> = [];
    const tx = {
      ...base,
      $executeRaw: jest.fn(async (s: TemplateStringsArray, ...v: unknown[]) => {
        if (s.join('?').includes('pg_advisory_xact_lock')) {
          const key = String(v[0]);
          const prev = locks.get(key) ?? Promise.resolve();
          let release!: () => void;
          const mine = new Promise<void>((r) => (release = r));
          locks.set(
            key,
            prev.then(() => mine),
          );
          await prev;
          held.push(release);
        }
        return 1;
      }),
    };
    try {
      return await fn(tx);
    } finally {
      held.forEach((r) => r());
    }
  });
  const notifications = {
    notifyUsers: jest.fn().mockResolvedValue({}),
    createNotificationRows: jest.fn().mockResolvedValue({ userIds: [] }),
    pushForRows: jest.fn(),
  };
  const service = new FamilyService(base, notifications as any);
  service.clock = () => DAYTIME;
  return { service, links };
}

describe('FamilyService concurrency (per-student lock)', () => {
  it('two different codes for one child with 3 parents: exactly one accept succeeds', async () => {
    const { service, links } = buildConcurrent(3);
    const results = await Promise.allSettled([
      service.acceptInvite('p-new-1', 'AAAA2222', 'v'),
      service.acceptInvite('p-new-2', 'BBBB3333', 'v'),
    ]);
    const ok = results.filter((r) => r.status === 'fulfilled');
    const failed = results.filter(
      (r): r is PromiseRejectedResult => r.status === 'rejected',
    );
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(1);
    expect(failed[0].reason).toBeInstanceOf(ConflictException);
    expect(
      links.filter((l) => l.status === FamilyLinkStatus.ACTIVE),
    ).toHaveLength(4);
  });
});
