import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BatchAssignmentStatus,
  MembershipStatus,
  OrganizationMemberRole,
  OrganizationStatus,
  StaffStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { defaultPermissionsForRole, TenantPermission } from './org-permissions';
import {
  batchScope,
  branchScope,
  childrenScope,
  orgWideScope,
  selfScope,
  type TenantScope,
} from './tenant-scope';

export type TenantContext = {
  organizationId: string;
  userId: string;
  membershipId: string;
  role: OrganizationMemberRole;
  permissions: string[];
  /** Branch / batch / self visibility (never trust client for this). */
  scope: TenantScope;
  staffProfileId?: string | null;
};

/**
 * Enforces X-Organization-Id (tenant context) matches the path :id.
 * Call before any tenant-scoped controller operation; never continue on mismatch.
 */
export function assertPathOrg(
  tenant: Pick<TenantContext, 'organizationId'>,
  pathOrganizationId: string,
): void {
  if (tenant.organizationId !== pathOrganizationId) {
    throw new ForbiddenException('Organization header/path mismatch');
  }
}

@Injectable()
export class TenantService {
  constructor(private readonly prisma: PrismaService) {}

  async resolveTenantContext(params: {
    userId: string;
    organizationId: string;
    platformRoles?: string[];
  }): Promise<TenantContext> {
    const organization = await this.prisma.organization.findFirst({
      where: {
        id: params.organizationId,
        deletedAt: null,
      },
    });
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }
    if (organization.status === OrganizationStatus.ARCHIVED) {
      throw new ForbiddenException('Organization is archived');
    }
    if (organization.status === OrganizationStatus.SUSPENDED) {
      const isPlatformAdmin = params.platformRoles?.some((r) =>
        ['SUPER_ADMIN', 'ADMIN'].includes(r),
      );
      if (!isPlatformAdmin) {
        throw new ForbiddenException('Organization is suspended');
      }
    }

    const isPlatformAdmin = params.platformRoles?.some((r) =>
      ['SUPER_ADMIN', 'ADMIN'].includes(r),
    );

    if (isPlatformAdmin) {
      return {
        organizationId: organization.id,
        userId: params.userId,
        membershipId: 'platform',
        role: OrganizationMemberRole.OWNER,
        permissions: [
          ...defaultPermissionsForRole(OrganizationMemberRole.OWNER),
        ],
        scope: orgWideScope(),
        staffProfileId: null,
      };
    }

    const membership = await this.prisma.organizationMembership.findFirst({
      where: {
        organizationId: organization.id,
        userId: params.userId,
        status: MembershipStatus.ACTIVE,
      },
      include: {
        permissions: { include: { permission: true } },
      },
    });

    if (!membership) {
      throw new ForbiddenException('Not a member of this organization');
    }

    const template = defaultPermissionsForRole(membership.role);
    const explicit = membership.permissions.map((p) => p.permission.code);
    const permissions = [...new Set([...template, ...explicit])];

    const scope = await this.resolveScope({
      organizationId: organization.id,
      userId: params.userId,
      role: membership.role,
    });

    const staff =
      membership.role === OrganizationMemberRole.TEACHER ||
      membership.role === OrganizationMemberRole.STAFF ||
      membership.role === OrganizationMemberRole.ADMIN ||
      membership.role === OrganizationMemberRole.OWNER
        ? await this.prisma.staffProfile.findFirst({
            where: {
              organizationId: organization.id,
              userId: params.userId,
              status: StaffStatus.ACTIVE,
            },
            select: { id: true },
          })
        : null;

    return {
      organizationId: organization.id,
      userId: params.userId,
      membershipId: membership.id,
      role: membership.role,
      permissions,
      scope,
      staffProfileId: staff?.id ?? null,
    };
  }

  /**
   * Derive branch/batch scope from StaffProfile + BatchTeacher.
   * Does not invent a new Branch Admin role — STAFF with branchId is branch-scoped.
   */
  async resolveScope(params: {
    organizationId: string;
    userId: string;
    role: OrganizationMemberRole;
  }): Promise<TenantScope> {
    if (
      params.role === OrganizationMemberRole.OWNER ||
      params.role === OrganizationMemberRole.ADMIN
    ) {
      return orgWideScope();
    }

    if (params.role === OrganizationMemberRole.STUDENT) {
      return selfScope();
    }

    if (params.role === OrganizationMemberRole.PARENT) {
      return childrenScope();
    }

    const staff = await this.prisma.staffProfile.findFirst({
      where: {
        organizationId: params.organizationId,
        userId: params.userId,
        status: StaffStatus.ACTIVE,
      },
      select: { id: true, branchId: true },
    });

    if (params.role === OrganizationMemberRole.TEACHER) {
      if (!staff) {
        return batchScope({ batchIds: [] });
      }
      const assignments = await this.prisma.batchTeacher.findMany({
        where: {
          organizationId: params.organizationId,
          staffProfileId: staff.id,
          status: BatchAssignmentStatus.ACTIVE,
        },
        select: {
          batchId: true,
          batch: { select: { branchId: true } },
        },
      });
      const batchIds = assignments.map((a) => a.batchId);
      const branchIds = [
        ...new Set(
          [staff.branchId, ...assignments.map((a) => a.batch.branchId)].filter(
            Boolean,
          ) as string[],
        ),
      ];
      return batchScope({ batchIds, branchIds });
    }

    // STAFF: branch pin ⇒ branch scope; otherwise org-wide operational staff.
    if (params.role === OrganizationMemberRole.STAFF) {
      if (staff?.branchId) {
        return branchScope(staff.branchId);
      }
      return orgWideScope();
    }

    return orgWideScope();
  }

  assertPermission(ctx: TenantContext, ...required: TenantPermission[]) {
    const ok = required.every((p) => ctx.permissions.includes(p));
    if (!ok) {
      throw new ForbiddenException('Insufficient organization permissions');
    }
  }

  // eslint-disable-next-line @typescript-eslint/require-await -- callers rely on a rejected promise
  async assertResourceOrganization(
    resourceOrganizationId: string | null | undefined,
    expectedOrganizationId: string,
  ) {
    if (
      !resourceOrganizationId ||
      resourceOrganizationId !== expectedOrganizationId
    ) {
      throw new ForbiddenException('Cross-organization access denied');
    }
  }
}
