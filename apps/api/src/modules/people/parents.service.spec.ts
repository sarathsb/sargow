import { NotFoundException } from '@nestjs/common';
import {
  FamilyLinkSource,
  FamilyLinkStatus,
  ParentLinkStatus,
} from '@prisma/client';
import { assertActiveParentOf } from '../family/family-access';
import { ParentsService } from './parents.service';

jest.mock('./membership.util', () => ({
  ensureUser: jest.fn(async () => ({ id: 'parent-1' })),
  ensureMembership: jest.fn(async () => ({})),
}));

function build(existingFamily: unknown) {
  const tx: any = {
    studentProfile: {
      findFirst: jest.fn().mockResolvedValue({ id: 'sp-1', userId: 'child-1' }),
    },
    familyLink: {
      findUnique: jest.fn().mockResolvedValue(existingFamily),
      create: jest.fn().mockResolvedValue({}),
      update: jest.fn().mockResolvedValue({}),
    },
    parentStudentLink: {
      upsert: jest.fn().mockResolvedValue({ id: 'psl-1' }),
    },
  };
  const prisma: any = { $transaction: jest.fn((cb: any) => cb(tx)) };
  const audit: any = { log: jest.fn() };
  return { tx, service: new ParentsService(prisma, audit) };
}

const dto = { parentUserId: 'parent-1', studentProfileId: 'sp-1' } as any;

describe('ParentsService.link family mirror', () => {
  it('upserts FamilyLink source CENTRE without consent', async () => {
    const { tx, service } = build(null);
    await service.link('org-1', dto, 'actor');
    expect(tx.familyLink.create).toHaveBeenCalledTimes(1);
    const data = tx.familyLink.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      parentUserId: 'parent-1',
      studentUserId: 'child-1',
      status: FamilyLinkStatus.ACTIVE,
      source: FamilyLinkSource.CENTRE,
      sourceOrganizationId: 'org-1',
    });
    expect(data).not.toHaveProperty('consentAt');
    expect(data).not.toHaveProperty('consentVersion');
  });

  it('leaves an existing ACTIVE link untouched', async () => {
    const { tx, service } = build({
      id: 'f-1',
      status: FamilyLinkStatus.ACTIVE,
    });
    await service.link('org-1', dto, 'actor');
    expect(tx.familyLink.create).not.toHaveBeenCalled();
    expect(tx.familyLink.update).not.toHaveBeenCalled();
  });

  it('re-link of a REVOKED link goes to PENDING with consent cleared', async () => {
    const { tx, service } = build({
      id: 'f-1',
      status: FamilyLinkStatus.REVOKED,
    });
    await service.link('org-1', dto, 'actor');
    expect(tx.familyLink.update).toHaveBeenCalledWith({
      where: { id: 'f-1' },
      data: {
        status: FamilyLinkStatus.PENDING,
        revokedAt: null,
        consentAt: null,
        consentVersion: null,
      },
    });
  });
});

/** Tiny in-memory where-matcher: equality, null, { not }, { in } and nested relations. */
function matches(row: any, where: any): boolean {
  return Object.entries(where ?? {}).every(([key, cond]: [string, any]) => {
    const value = row[key];
    if (cond === null) return value == null;
    if (cond instanceof Date) return value?.getTime?.() === cond.getTime();
    if (typeof cond === 'object') {
      if ('not' in cond) {
        return cond.not === null ? value != null : value !== cond.not;
      }
      if ('in' in cond) return cond.in.includes(value);
      return value != null && matches(value, cond);
    }
    return value === cond;
  });
}

type Psl = {
  id: string;
  organizationId: string;
  parentUserId: string;
  studentProfileId: string;
  status: ParentLinkStatus;
  student: { userId: string };
};
type Fam = {
  id: string;
  parentUserId: string;
  studentUserId: string;
  source: FamilyLinkSource;
  status: FamilyLinkStatus;
  consentAt: Date | null;
  revokedAt: Date | null;
};

function buildUnlink(psls: Psl[], families: Fam[]) {
  const db: any = {
    parentStudentLink: {
      findFirst: jest.fn(
        async ({ where }: any) => psls.find((p) => matches(p, where)) ?? null,
      ),
      update: jest.fn(async ({ where, data }: any) => {
        const row = psls.find((p) => p.id === where.id)!;
        Object.assign(row, data);
        return { ...row };
      }),
      count: jest.fn(
        async ({ where }: any) => psls.filter((p) => matches(p, where)).length,
      ),
    },
    familyLink: {
      findFirst: jest.fn(
        async ({ where }: any) =>
          families.find((f) => matches(f, where)) ?? null,
      ),
      updateMany: jest.fn(async ({ where, data }: any) => {
        const hit = families.filter((f) => matches(f, where));
        hit.forEach((f) => Object.assign(f, data));
        return { count: hit.length };
      }),
    },
  };
  db.$transaction = jest.fn((cb: any) => cb(db));
  const audit: any = { log: jest.fn() };
  return { db, service: new ParentsService(db, audit) };
}

const psl = (over: Partial<Psl> = {}): Psl => ({
  id: 'psl-1',
  organizationId: 'org-1',
  parentUserId: 'parent-1',
  studentProfileId: 'sp-1',
  status: ParentLinkStatus.ACTIVE,
  student: { userId: 'child-1' },
  ...over,
});
const centreFamily = (over: Partial<Fam> = {}): Fam => ({
  id: 'f-1',
  parentUserId: 'parent-1',
  studentUserId: 'child-1',
  source: FamilyLinkSource.CENTRE,
  status: FamilyLinkStatus.ACTIVE,
  consentAt: null,
  revokedAt: null,
  ...over,
});

describe('ParentsService.unlink family mirror', () => {
  it('revokes the unconfirmed CENTRE family link, so the parent loses child access (404)', async () => {
    const families = [centreFamily()];
    const { db, service } = buildUnlink([psl()], families);
    await expect(
      assertActiveParentOf(db, 'parent-1', 'child-1'),
    ).resolves.toBeUndefined();

    await service.unlink('org-1', 'psl-1', 'actor');

    expect(families[0].status).toBe(FamilyLinkStatus.REVOKED);
    expect(families[0].revokedAt).toBeInstanceOf(Date);
    expect(db.$transaction).toHaveBeenCalled();
    await expect(
      assertActiveParentOf(db, 'parent-1', 'child-1'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('keeps the family link while another ACTIVE centre link (other org) remains', async () => {
    const families = [centreFamily()];
    const { db, service } = buildUnlink(
      [
        psl(),
        psl({ id: 'psl-2', organizationId: 'org-2', studentProfileId: 'sp-2' }),
      ],
      families,
    );
    await service.unlink('org-1', 'psl-1', 'actor');
    expect(families[0].status).toBe(FamilyLinkStatus.ACTIVE);
    await expect(
      assertActiveParentOf(db, 'parent-1', 'child-1'),
    ).resolves.toBeUndefined();
  });

  it('keeps a link the parent already confirmed (consentAt set)', async () => {
    const families = [centreFamily({ consentAt: new Date() })];
    const { db, service } = buildUnlink([psl()], families);
    await service.unlink('org-1', 'psl-1', 'actor');
    expect(families[0].status).toBe(FamilyLinkStatus.ACTIVE);
    await expect(
      assertActiveParentOf(db, 'parent-1', 'child-1'),
    ).resolves.toBeUndefined();
  });

  it('leaves INVITE links alone', async () => {
    const families = [centreFamily({ source: FamilyLinkSource.INVITE })];
    const { service } = buildUnlink([psl()], families);
    await service.unlink('org-1', 'psl-1', 'actor');
    expect(families[0].status).toBe(FamilyLinkStatus.ACTIVE);
  });

  it('404s for a link of another org and touches nothing', async () => {
    const families = [centreFamily()];
    const { service } = buildUnlink([psl()], families);
    await expect(
      service.unlink('org-2', 'psl-1', 'actor'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(families[0].status).toBe(FamilyLinkStatus.ACTIVE);
  });
});
