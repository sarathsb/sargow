import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { OrganizationMemberRole } from '@prisma/client';
import { branchScope, orgWideScope } from '../organizations/tenant-scope';
import type { TenantContext } from '../organizations/tenant.service';
import { StaffService } from './staff.service';

const ORG = '11111111-1111-1111-1111-111111111111';
const BRANCH_A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const BRANCH_B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const STAFF_B = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';

function tenant(
  scope: TenantContext['scope'],
  role: OrganizationMemberRole = OrganizationMemberRole.STAFF,
): TenantContext {
  return {
    organizationId: ORG,
    userId: 'user-1',
    membershipId: 'm-1',
    role,
    permissions: ['staff.read', 'staff.create', 'staff.update'],
    scope,
  };
}

describe('StaffService branch isolation', () => {
  it('list applies staffProfileScopeWhere for BRANCH_A', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new StaffService(
      { staffProfile: { findMany } } as never,
      { log: jest.fn() } as never,
    );
    await service.list(ORG, {}, tenant(branchScope(BRANCH_A)));
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: ORG,
          branchId: { in: [BRANCH_A] },
        }),
      }),
    );
  });

  it('update rejects staff outside BRANCH_A (NotFound)', async () => {
    const service = new StaffService(
      {
        staffProfile: { findFirst: jest.fn().mockResolvedValue(null) },
      } as never,
      { log: jest.fn() } as never,
    );
    await expect(
      service.update(
        ORG,
        STAFF_B,
        { designation: 'HOD' },
        'actor',
        tenant(branchScope(BRANCH_A)),
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('update rejects moving staff to BRANCH_B', async () => {
    const service = new StaffService(
      {
        staffProfile: {
          findFirst: jest.fn().mockResolvedValue({
            id: STAFF_B,
            branchId: BRANCH_A,
            organizationId: ORG,
          }),
        },
        branch: {
          findFirst: jest.fn().mockResolvedValue({
            id: BRANCH_B,
            organizationId: ORG,
          }),
        },
      } as never,
      { log: jest.fn() } as never,
    );
    await expect(
      service.update(
        ORG,
        STAFF_B,
        { branchId: BRANCH_B },
        'actor',
        tenant(branchScope(BRANCH_A)),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('create rejects branch-scoped create without branchId', async () => {
    const service = new StaffService({} as never, { log: jest.fn() } as never);
    await expect(
      service.create(
        ORG,
        { email: 't@x.com', designation: 'Teacher' },
        'actor',
        tenant(branchScope(BRANCH_A)),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('org-wide owner list has no branch filter', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new StaffService(
      { staffProfile: { findMany } } as never,
      { log: jest.fn() } as never,
    );
    await service.list(
      ORG,
      {},
      tenant(orgWideScope(), OrganizationMemberRole.OWNER),
    );
    const where = findMany.mock.calls[0][0].where;
    expect(where.branchId).toBeUndefined();
    expect(where.OR).toBeUndefined();
  });
});
