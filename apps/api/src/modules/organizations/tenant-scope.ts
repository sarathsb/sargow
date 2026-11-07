import { ForbiddenException } from '@nestjs/common';
import { OrganizationMemberRole, Prisma } from '@prisma/client';
import type { TenantContext } from './tenant.service';

/**
 * Resource visibility inside an organization.
 *
 * - ORG: OWNER / ADMIN / platform / unscoped STAFF
 * - BRANCH: STAFF (or TEACHER) pinned to StaffProfile.branchId
 * - BATCH: TEACHER limited to BatchTeacher assignments
 * - SELF / CHILDREN: learner / parent (student ids resolved at query time)
 */
export type TenantScopeKind = 'ORG' | 'BRANCH' | 'BATCH' | 'SELF' | 'CHILDREN';

export type TenantScope = {
  kind: TenantScopeKind;
  /** When kind=BRANCH (and optionally BATCH), allowed branch ids. */
  branchIds: string[];
  /** When kind=BATCH, allowed batch ids. Empty ⇒ no batch access. */
  batchIds: string[];
};

export function orgWideScope(): TenantScope {
  return { kind: 'ORG', branchIds: [], batchIds: [] };
}

export function branchScope(branchId: string): TenantScope {
  return { kind: 'BRANCH', branchIds: [branchId], batchIds: [] };
}

export function batchScope(params: {
  batchIds: string[];
  branchIds?: string[];
}): TenantScope {
  return {
    kind: 'BATCH',
    batchIds: [...new Set(params.batchIds)],
    branchIds: [...new Set(params.branchIds ?? [])],
  };
}

export function selfScope(): TenantScope {
  return { kind: 'SELF', branchIds: [], batchIds: [] };
}

export function childrenScope(): TenantScope {
  return { kind: 'CHILDREN', branchIds: [], batchIds: [] };
}

export function isOrgWide(tenant: Pick<TenantContext, 'scope' | 'role'>) {
  return (
    tenant.scope.kind === 'ORG' ||
    tenant.role === OrganizationMemberRole.OWNER ||
    tenant.role === OrganizationMemberRole.ADMIN
  );
}

/** Prisma filter fragment for StudentProfile queries. */
export function studentProfileScopeWhere(
  tenant: TenantContext,
): Prisma.StudentProfileWhereInput {
  if (isOrgWide(tenant)) return {};

  if (tenant.scope.kind === 'BRANCH') {
    return { branchId: { in: tenant.scope.branchIds } };
  }

  if (tenant.scope.kind === 'BATCH') {
    if (!tenant.scope.batchIds.length) {
      return { id: { in: [] } };
    }
    return {
      enrollments: {
        some: {
          status: 'ACTIVE',
          batchId: { in: tenant.scope.batchIds },
        },
      },
    };
  }

  if (tenant.scope.kind === 'SELF') {
    return { userId: tenant.userId };
  }

  // CHILDREN: caller must AND with linked student ids.
  return {};
}

/** Prisma filter fragment for Batch queries. */
export function batchScopeWhere(tenant: TenantContext): Prisma.BatchWhereInput {
  if (isOrgWide(tenant)) return {};

  if (tenant.scope.kind === 'BRANCH') {
    return { branchId: { in: tenant.scope.branchIds } };
  }

  if (tenant.scope.kind === 'BATCH') {
    if (!tenant.scope.batchIds.length) return { id: { in: [] } };
    return { id: { in: tenant.scope.batchIds } };
  }

  // Students/parents: no staff batch listing by default.
  return { id: { in: [] } };
}

/** Prisma filter for StaffProfile listing/mutation visibility. */
export function staffProfileScopeWhere(
  tenant: TenantContext,
): Prisma.StaffProfileWhereInput {
  if (isOrgWide(tenant)) return {};

  if (tenant.scope.kind === 'BRANCH') {
    return { branchId: { in: tenant.scope.branchIds } };
  }

  if (tenant.scope.kind === 'BATCH') {
    if (!tenant.scope.batchIds.length) return { id: { in: [] } };
    const or: Prisma.StaffProfileWhereInput[] = [
      {
        batchAssignments: {
          some: {
            status: 'ACTIVE',
            batchId: { in: tenant.scope.batchIds },
          },
        },
      },
    ];
    if (tenant.scope.branchIds.length) {
      or.push({ branchId: { in: tenant.scope.branchIds } });
    }
    return { OR: or };
  }

  return { id: { in: [] } };
}

/**
 * Timetable slots visible to tenant. Branch/batch scoped users only see slots
 * attached to batches in scope (unscoped null-batch slots are org-wide only).
 */
export function timetableSlotScopeWhere(
  tenant: TenantContext,
): Prisma.TimetableSlotWhereInput {
  if (isOrgWide(tenant)) return {};

  const batches = batchScopeWhere(tenant);
  if (Object.keys(batches).length === 0) {
    return { id: { in: [] } };
  }
  return { batch: batches };
}

export function assertBranchAccess(
  tenant: TenantContext,
  resourceBranchId: string | null | undefined,
) {
  if (isOrgWide(tenant)) return;
  if (tenant.scope.kind !== 'BRANCH' && tenant.scope.kind !== 'BATCH') {
    // SELF/CHILDREN do not use branch asserts this way.
    return;
  }
  if (!resourceBranchId || !tenant.scope.branchIds.includes(resourceBranchId)) {
    // BATCH teachers may only have batchIds; allow if branch list empty but batch checked elsewhere.
    if (tenant.scope.kind === 'BATCH' && tenant.scope.branchIds.length === 0) {
      return;
    }
    throw new ForbiddenException('Branch access denied');
  }
}

export function assertBatchAccess(
  tenant: TenantContext,
  resourceBatchId: string,
) {
  if (isOrgWide(tenant)) return;
  if (tenant.scope.kind === 'BATCH') {
    if (!tenant.scope.batchIds.includes(resourceBatchId)) {
      throw new ForbiddenException('Batch access denied');
    }
    return;
  }
  if (tenant.scope.kind === 'BRANCH') {
    // Caller must verify batch.branchId separately when only branchIds known.
    return;
  }
  throw new ForbiddenException('Batch access denied');
}

export function assertCanAccessStudentProfile(
  tenant: TenantContext,
  student: {
    userId: string;
    branchId: string | null;
    enrollmentBatchIds?: string[];
    linkedParentUserIds?: string[];
  },
) {
  if (isOrgWide(tenant)) return;

  if (
    tenant.scope.kind === 'SELF' ||
    tenant.role === OrganizationMemberRole.STUDENT
  ) {
    if (student.userId !== tenant.userId) {
      throw new ForbiddenException('Not your student profile');
    }
    return;
  }

  if (
    tenant.scope.kind === 'CHILDREN' ||
    tenant.role === OrganizationMemberRole.PARENT
  ) {
    const linked = student.linkedParentUserIds ?? [];
    if (!linked.includes(tenant.userId)) {
      throw new ForbiddenException('Not linked to this student');
    }
    return;
  }

  if (tenant.scope.kind === 'BRANCH') {
    if (
      !student.branchId ||
      !tenant.scope.branchIds.includes(student.branchId)
    ) {
      throw new ForbiddenException('Student outside branch scope');
    }
    return;
  }

  if (tenant.scope.kind === 'BATCH') {
    const batches = student.enrollmentBatchIds ?? [];
    const overlap = batches.some((id) => tenant.scope.batchIds.includes(id));
    if (!overlap) {
      throw new ForbiddenException('Student outside assigned batches');
    }
    return;
  }

  throw new ForbiddenException('Student access denied');
}
