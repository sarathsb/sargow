import { FamilyLinkSource, FamilyLinkStatus } from '@prisma/client';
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
