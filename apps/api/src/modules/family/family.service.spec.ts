import {
  BadRequestException,
  ConflictException,
  GoneException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { FamilyLinkSource, FamilyLinkStatus } from '@prisma/client';
import { FamilyService } from './family.service';
import { INVITE_CODE_ALPHABET, generateInviteCode } from './invite-code';

const future = () => new Date(Date.now() + 60_000);
const past = () => new Date(Date.now() - 60_000);

function build() {
  const prisma: any = {
    familyInvite: {
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn(async ({ data }: any) => ({ id: 'inv-1', ...data })),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn().mockResolvedValue({}),
      delete: jest.fn().mockResolvedValue({}),
    },
    familyLink: {
      count: jest.fn().mockResolvedValue(0),
      findUnique: jest.fn().mockResolvedValue(null),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(async ({ data }: any) => ({ id: 'link-1', ...data })),
      update: jest.fn(async ({ data }: any) => ({ id: 'link-1', ...data })),
    },
    user: {
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUnique: jest.fn().mockResolvedValue({ displayName: 'Amma' }),
    },
    userPreference: { findUnique: jest.fn().mockResolvedValue(null) },
    exam: { findUnique: jest.fn() },
    $queryRaw: jest.fn().mockResolvedValue([]),
    $transaction: jest.fn((cb: (tx: any) => unknown) => cb(prisma)),
  };
  const notifications = {
    notifyUsers: jest.fn().mockResolvedValue({ created: 1 }),
  };
  const service = new FamilyService(prisma, notifications as any);
  return { prisma, notifications, service };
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
    expect(notifications.notifyUsers).toHaveBeenCalledWith(
      expect.objectContaining({
        userIds: ['child'],
        title: 'Family',
        body: 'Amma joined your family on Sargow',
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

  it('rejects student accepting own code with 400', async () => {
    const { service, prisma } = build();
    prisma.familyInvite.findUnique.mockResolvedValue(openInvite());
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

  it('returns an already consented ACTIVE link without duplicating, and still burns the invite', async () => {
    const { service, prisma } = build();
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
});

describe('FamilyService.confirmLink', () => {
  it('sets consent on the CENTRE link only for that parent', async () => {
    const { service, prisma } = build();
    prisma.familyLink.findFirst.mockResolvedValue({
      id: 'link-1',
      studentUserId: 'child',
      status: FamilyLinkStatus.ACTIVE,
    });
    await service.confirmLink('parent', 'link-1', 'v');
    expect(prisma.familyLink.findFirst).toHaveBeenCalledWith({
      where: expect.objectContaining({ id: 'link-1', parentUserId: 'parent' }),
    });
    expect(prisma.familyLink.update).toHaveBeenCalledWith({
      where: { id: 'link-1' },
      data: expect.objectContaining({
        consentVersion: 'v',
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
  it('deleteInvite 404s for another student or used invite', async () => {
    const { service, prisma } = build();
    prisma.familyInvite.findFirst.mockResolvedValue(null);
    await expect(service.deleteInvite('x', 'inv-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.familyInvite.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'inv-1', studentUserId: 'x', usedAt: null },
      }),
    );
  });
});
