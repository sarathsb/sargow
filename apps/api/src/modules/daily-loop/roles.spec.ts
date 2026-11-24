import { isStudentRole } from './roles';
import { RolesService } from './roles.service';

describe('isStudentRole', () => {
  it('is false only for an exclusive parent', () => {
    const f = (a: number, s: number, t: number) =>
      isStudentRole({ activeParentLinks: a, studentProfiles: s, attempts: t });
    expect(f(1, 0, 0)).toBe(false);
    expect(f(1, 1, 0)).toBe(true);
    expect(f(1, 0, 3)).toBe(true);
    expect(f(0, 0, 0)).toBe(true);
  });
});

function build(opts: {
  birthYear: number | null;
  links?: any[];
  memberships?: any[];
}) {
  const prisma: any = {
    user: {
      findUniqueOrThrow: jest.fn().mockResolvedValue({
        parentalConsentAt: null,
        preference: { birthYear: opts.birthYear },
      }),
    },
    familyLink: { findMany: jest.fn().mockResolvedValue(opts.links ?? []) },
    studentProfile: { count: jest.fn().mockResolvedValue(0) },
    attempt: { findFirst: jest.fn().mockResolvedValue(null) },
    organizationMembership: {
      findMany: jest.fn().mockResolvedValue(opts.memberships ?? []),
    },
  };
  const family: any = {
    describeStudent: jest
      .fn()
      .mockResolvedValue({ displayName: 'Anu', className: 'Class 8' }),
  };
  return { prisma, service: new RolesService(prisma, family) };
}

describe('RolesService.getRoles', () => {
  it('lists only ACTIVE links, pending separately, and TEACHER memberships with batches', async () => {
    const { prisma, service } = build({
      birthYear: 1985,
      links: [
        { id: 'l1', status: 'ACTIVE', studentUserId: 's1' },
        { id: 'l2', status: 'PENDING', studentUserId: 's2' },
      ],
      memberships: [
        {
          organization: { id: 'o1', name: 'Demo' },
          staffProfile: {
            batchAssignments: [{ batch: { id: 'b1', name: 'Batch A' } }],
          },
        },
        { organization: { id: 'o2', name: 'Other' }, staffProfile: null },
      ],
    });
    const r = await service.getRoles('u1');
    expect(r.parentOf).toEqual([
      { studentUserId: 's1', displayName: 'Anu', className: 'Class 8' },
    ]);
    expect(r.pendingConfirmations).toEqual([
      { linkId: 'l2', studentDisplayName: 'Anu' },
    ]);
    expect(r.teacherIn).toEqual([
      {
        orgId: 'o1',
        orgName: 'Demo',
        batches: [{ id: 'b1', name: 'Batch A' }],
      },
      { orgId: 'o2', orgName: 'Other', batches: [] },
    ]);
    expect(r.student).toBe(false);
    const where = prisma.organizationMembership.findMany.mock.calls[0][0].where;
    expect(where).toMatchObject({ role: 'TEACHER', status: 'ACTIVE' });
  });

  it('flags needsBirthYear and limited when birthYear is null', async () => {
    const { service } = build({ birthYear: null });
    const r = await service.getRoles('u1');
    expect(r.needsBirthYear).toBe(true);
    expect(r.limited).toBe(true);
    expect(r.student).toBe(true);
  });
});

describe('RolesService.getRoles query filters', () => {
  it('queries parent links with ACTIVE and PENDING only', async () => {
    const { prisma, service } = build({ birthYear: 1985 });
    await service.getRoles('u1');
    const where = prisma.familyLink.findMany.mock.calls[0][0].where;
    expect(where.parentUserId).toBe('u1');
    expect(where.status).toEqual({ in: ['ACTIVE', 'PENDING'] });
  });

  it('restricts teacher orgs to ACTIVE organizations and ACTIVE batch assignments', async () => {
    const { prisma, service } = build({ birthYear: 1985 });
    await service.getRoles('u1');
    const q = prisma.organizationMembership.findMany.mock.calls[0][0];
    expect(q.where).toMatchObject({
      userId: 'u1',
      role: 'TEACHER',
      status: 'ACTIVE',
      organization: { status: 'ACTIVE' },
    });
    expect(q.select.staffProfile.select.batchAssignments.where).toEqual({
      status: 'ACTIVE',
      batch: { deletedAt: null, status: { not: 'ARCHIVED' } },
    });
  });
});
