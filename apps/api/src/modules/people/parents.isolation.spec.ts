import { ForbiddenException } from '@nestjs/common';
import { OrganizationMemberRole } from '@prisma/client';
import type { TenantContext } from '../organizations/tenant.service';

/**
 * Documents parent isolation contract used by StudentsService.
 * Parents may only access linked student profiles.
 */
function assertParentCanAccessStudent(
  tenant: TenantContext,
  linkedParentUserIds: string[],
) {
  if (tenant.role !== OrganizationMemberRole.PARENT) return;
  if (!linkedParentUserIds.includes(tenant.userId)) {
    throw new ForbiddenException('Not linked to this student');
  }
}

describe('parent student isolation', () => {
  const parentTenant: TenantContext = {
    organizationId: 'org-a',
    userId: 'parent-1',
    membershipId: 'm-1',
    role: OrganizationMemberRole.PARENT,
    permissions: ['student.read', 'parent.read'],
    scope: { kind: 'CHILDREN', branchIds: [], batchIds: [] },
  };

  it('allows access to linked student', () => {
    expect(() =>
      assertParentCanAccessStudent(parentTenant, ['parent-1', 'parent-2']),
    ).not.toThrow();
  });

  it('denies access to unlinked student', () => {
    expect(() =>
      assertParentCanAccessStudent(parentTenant, ['parent-2']),
    ).toThrow(ForbiddenException);
  });

  it('does not apply link filter to teachers', () => {
    const teacher: TenantContext = {
      ...parentTenant,
      role: OrganizationMemberRole.TEACHER,
      userId: 'teacher-1',
      scope: { kind: 'BATCH', branchIds: [], batchIds: ['batch-1'] },
    };
    expect(() => assertParentCanAccessStudent(teacher, [])).not.toThrow();
  });
});
