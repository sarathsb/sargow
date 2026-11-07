import { ForbiddenException } from '@nestjs/common';
import { OrganizationMemberRole } from '@prisma/client';
import type { TenantContext } from './tenant.service';
import {
  assertCanAccessStudentProfile,
  batchScope,
  batchScopeWhere,
  branchScope,
  isOrgWide,
  orgWideScope,
  selfScope,
  studentProfileScopeWhere,
} from './tenant-scope';

function tenant(
  partial: Partial<TenantContext> & Pick<TenantContext, 'role' | 'scope'>,
): TenantContext {
  return {
    organizationId: 'org-a',
    userId: 'user-1',
    membershipId: 'm-1',
    permissions: [],
    ...partial,
  };
}

describe('tenant-scope', () => {
  it('treats OWNER/ADMIN as org-wide', () => {
    expect(
      isOrgWide(
        tenant({
          role: OrganizationMemberRole.OWNER,
          scope: orgWideScope(),
        }),
      ),
    ).toBe(true);
  });

  it('scopes STAFF to branch students', () => {
    const t = tenant({
      role: OrganizationMemberRole.STAFF,
      scope: branchScope('branch-a'),
    });
    expect(studentProfileScopeWhere(t)).toEqual({
      branchId: { in: ['branch-a'] },
    });
  });

  it('scopes TEACHER to assigned batches', () => {
    const t = tenant({
      role: OrganizationMemberRole.TEACHER,
      scope: batchScope({ batchIds: ['batch-1'], branchIds: ['branch-a'] }),
    });
    expect(batchScopeWhere(t)).toEqual({ id: { in: ['batch-1'] } });
    expect(studentProfileScopeWhere(t)).toEqual({
      enrollments: {
        some: { status: 'ACTIVE', batchId: { in: ['batch-1'] } },
      },
    });
  });

  it('denies student IDOR across profiles', () => {
    const t = tenant({
      role: OrganizationMemberRole.STUDENT,
      scope: selfScope(),
      userId: 'student-user',
    });
    expect(() =>
      assertCanAccessStudentProfile(t, {
        userId: 'other-student',
        branchId: 'branch-a',
      }),
    ).toThrow(ForbiddenException);
  });

  it('denies branch staff reading other-branch student', () => {
    const t = tenant({
      role: OrganizationMemberRole.STAFF,
      scope: branchScope('branch-a'),
    });
    expect(() =>
      assertCanAccessStudentProfile(t, {
        userId: 'u2',
        branchId: 'branch-b',
      }),
    ).toThrow(/branch scope/i);
  });

  it('allows teacher for enrolled student in assigned batch', () => {
    const t = tenant({
      role: OrganizationMemberRole.TEACHER,
      scope: batchScope({ batchIds: ['batch-1'] }),
    });
    expect(() =>
      assertCanAccessStudentProfile(t, {
        userId: 'u2',
        branchId: 'branch-a',
        enrollmentBatchIds: ['batch-1', 'batch-9'],
      }),
    ).not.toThrow();
  });
});
