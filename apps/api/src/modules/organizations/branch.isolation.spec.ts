import { ForbiddenException } from '@nestjs/common';
import { OrganizationMemberRole } from '@prisma/client';
import {
  assertBranchAccess,
  assertCanAccessStudentProfile,
  branchScope,
  orgWideScope,
} from './tenant-scope';
import type { TenantContext } from './tenant.service';

const BRANCH_A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const BRANCH_B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

function staffBranchA(): TenantContext {
  return {
    organizationId: 'org-a',
    userId: 'staff-1',
    membershipId: 'm-1',
    role: OrganizationMemberRole.STAFF,
    permissions: ['student.read', 'fee.read'],
    scope: branchScope(BRANCH_A),
  };
}

describe('branch isolation (service-level)', () => {
  it('allows BRANCH_A staff to access BRANCH_A resources', () => {
    expect(() => assertBranchAccess(staffBranchA(), BRANCH_A)).not.toThrow();
  });

  it('denies BRANCH_A staff access to BRANCH_B resources', () => {
    expect(() => assertBranchAccess(staffBranchA(), BRANCH_B)).toThrow(
      ForbiddenException,
    );
  });

  it('denies BRANCH_A staff a BRANCH_B student profile', () => {
    expect(() =>
      assertCanAccessStudentProfile(staffBranchA(), {
        userId: 'student-b',
        branchId: BRANCH_B,
        enrollmentBatchIds: [],
        linkedParentUserIds: [],
      }),
    ).toThrow(ForbiddenException);
  });

  it('ORG-wide owner is not branch-restricted', () => {
    const owner: TenantContext = {
      ...staffBranchA(),
      role: OrganizationMemberRole.OWNER,
      scope: orgWideScope(),
    };
    expect(() => assertBranchAccess(owner, BRANCH_B)).not.toThrow();
  });
});
