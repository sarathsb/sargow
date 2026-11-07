import { OrganizationMemberRole } from '@prisma/client';
import { TenantService } from './tenant.service';

describe('TenantService.resolveScope', () => {
  it('OWNER is org-wide', async () => {
    const service = new TenantService({} as never);
    await expect(
      service.resolveScope({
        organizationId: 'org',
        userId: 'u',
        role: OrganizationMemberRole.OWNER,
      }),
    ).resolves.toMatchObject({ kind: 'ORG' });
  });

  it('STAFF with branchId is branch-scoped', async () => {
    const prisma = {
      staffProfile: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'staff-1',
          branchId: 'branch-a',
        }),
      },
    };
    const service = new TenantService(prisma as never);
    await expect(
      service.resolveScope({
        organizationId: 'org',
        userId: 'u',
        role: OrganizationMemberRole.STAFF,
      }),
    ).resolves.toEqual({
      kind: 'BRANCH',
      branchIds: ['branch-a'],
      batchIds: [],
    });
  });

  it('STAFF without branchId is org-wide', async () => {
    const prisma = {
      staffProfile: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'staff-1',
          branchId: null,
        }),
      },
    };
    const service = new TenantService(prisma as never);
    await expect(
      service.resolveScope({
        organizationId: 'org',
        userId: 'u',
        role: OrganizationMemberRole.STAFF,
      }),
    ).resolves.toMatchObject({ kind: 'ORG' });
  });

  it('TEACHER uses BatchTeacher assignments', async () => {
    const prisma = {
      staffProfile: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'staff-t',
          branchId: 'branch-a',
        }),
      },
      batchTeacher: {
        findMany: jest.fn().mockResolvedValue([
          { batchId: 'batch-1', batch: { branchId: 'branch-a' } },
          { batchId: 'batch-2', batch: { branchId: 'branch-a' } },
        ]),
      },
    };
    const service = new TenantService(prisma as never);
    await expect(
      service.resolveScope({
        organizationId: 'org',
        userId: 'u',
        role: OrganizationMemberRole.TEACHER,
      }),
    ).resolves.toEqual({
      kind: 'BATCH',
      batchIds: ['batch-1', 'batch-2'],
      branchIds: ['branch-a'],
    });
  });

  it('STUDENT is SELF and PARENT is CHILDREN', async () => {
    const service = new TenantService({} as never);
    await expect(
      service.resolveScope({
        organizationId: 'org',
        userId: 'u',
        role: OrganizationMemberRole.STUDENT,
      }),
    ).resolves.toMatchObject({ kind: 'SELF' });
    await expect(
      service.resolveScope({
        organizationId: 'org',
        userId: 'u',
        role: OrganizationMemberRole.PARENT,
      }),
    ).resolves.toMatchObject({ kind: 'CHILDREN' });
  });
});
