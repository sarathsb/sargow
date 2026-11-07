import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrganizationMemberRole, Prisma, StaffStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import type { TenantContext } from '../organizations/tenant.service';
import {
  assertBranchAccess,
  isOrgWide,
  staffProfileScopeWhere,
} from '../organizations/tenant-scope';
import {
  CreateStaffDto,
  PeopleQueryDto,
  UpdateStaffDto,
} from './dto/people.dto';
import { ensureMembership, ensureUser } from './membership.util';

const userSelect = {
  id: true,
  email: true,
  phone: true,
  displayName: true,
} as const;

@Injectable()
export class StaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list(
    organizationId: string,
    query: PeopleQueryDto = {},
    tenant?: TenantContext,
  ) {
    const where: Prisma.StaffProfileWhereInput = {
      organizationId,
      ...(tenant ? staffProfileScopeWhere(tenant) : {}),
      ...(query.status ? { status: query.status as StaffStatus } : {}),
      ...(query.search
        ? {
            OR: [
              { employeeId: { contains: query.search, mode: 'insensitive' } },
              { designation: { contains: query.search, mode: 'insensitive' } },
              {
                user: {
                  OR: [
                    {
                      email: { contains: query.search, mode: 'insensitive' },
                    },
                    {
                      displayName: {
                        contains: query.search,
                        mode: 'insensitive',
                      },
                    },
                  ],
                },
              },
            ],
          }
        : {}),
    };

    return this.prisma.staffProfile.findMany({
      where,
      include: {
        user: { select: userSelect },
        branch: { select: { id: true, name: true, code: true } },
        batchAssignments: {
          where: { status: 'ACTIVE' },
          include: {
            batch: { select: { id: true, name: true, code: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(
    organizationId: string,
    dto: CreateStaffDto,
    actorId: string,
    tenant: TenantContext,
  ) {
    if (!dto.userId && !dto.email) {
      throw new BadRequestException('userId or email is required');
    }

    if (!isOrgWide(tenant)) {
      if (!dto.branchId) {
        throw new ForbiddenException(
          'Branch-scoped users must assign staff to a visible branch',
        );
      }
      await this.assertStaffBranchWritable(
        organizationId,
        dto.branchId,
        tenant,
      );
    }

    const role =
      dto.membershipRole === 'STAFF'
        ? OrganizationMemberRole.STAFF
        : OrganizationMemberRole.TEACHER;

    const staff = await this.prisma.$transaction(async (tx) => {
      const user = await ensureUser(tx, {
        userId: dto.userId,
        email: dto.email,
        displayName: dto.displayName,
        phone: dto.phone,
      });
      if (!user) throw new NotFoundException('User not found');

      if (dto.branchId) {
        const branch = await tx.branch.findFirst({
          where: { id: dto.branchId, organizationId, deletedAt: null },
        });
        if (!branch)
          throw new BadRequestException('Branch not in organization');
      }

      const membership = await ensureMembership(tx, {
        organizationId,
        userId: user.id,
        role,
      });

      return tx.staffProfile.upsert({
        where: {
          organizationId_userId: { organizationId, userId: user.id },
        },
        update: {
          membershipId: membership.id,
          employeeId: dto.employeeId?.trim(),
          designation: dto.designation?.trim() ?? 'Teacher',
          branchId: dto.branchId,
          joiningDate: dto.joiningDate ? new Date(dto.joiningDate) : undefined,
          phone: dto.phone,
          status: (dto.status as StaffStatus) ?? StaffStatus.ACTIVE,
        },
        create: {
          organizationId,
          userId: user.id,
          membershipId: membership.id,
          employeeId: dto.employeeId?.trim(),
          designation: dto.designation?.trim() ?? 'Teacher',
          branchId: dto.branchId,
          joiningDate: dto.joiningDate ? new Date(dto.joiningDate) : undefined,
          phone: dto.phone,
          status: (dto.status as StaffStatus) ?? StaffStatus.ACTIVE,
        },
        include: { user: { select: userSelect } },
      });
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'STAFF_CREATED',
      entityType: 'StaffProfile',
      entityId: staff.id,
      after: staff,
    });
    return staff;
  }

  async update(
    organizationId: string,
    staffId: string,
    dto: UpdateStaffDto,
    actorId: string,
    tenant: TenantContext,
  ) {
    const existing = await this.prisma.staffProfile.findFirst({
      where: {
        id: staffId,
        organizationId,
        ...staffProfileScopeWhere(tenant),
      },
    });
    if (!existing) throw new NotFoundException('Staff profile not found');

    if (dto.branchId !== undefined && dto.branchId !== null) {
      const branch = await this.prisma.branch.findFirst({
        where: { id: dto.branchId, organizationId, deletedAt: null },
      });
      if (!branch) throw new BadRequestException('Branch not in organization');
      await this.assertStaffBranchWritable(
        organizationId,
        dto.branchId,
        tenant,
      );
    } else if (dto.branchId === null && !isOrgWide(tenant)) {
      throw new ForbiddenException(
        'Cannot clear staff branch outside org-wide scope',
      );
    }

    const updated = await this.prisma.staffProfile.update({
      where: { id: staffId },
      data: {
        employeeId: dto.employeeId?.trim(),
        designation: dto.designation?.trim(),
        branchId: dto.branchId === undefined ? undefined : dto.branchId,
        joiningDate: dto.joiningDate ? new Date(dto.joiningDate) : undefined,
        phone: dto.phone,
        status: dto.status as StaffStatus | undefined,
      },
      include: { user: { select: userSelect } },
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'STAFF_UPDATED',
      entityType: 'StaffProfile',
      entityId: staffId,
      before: existing,
      after: updated,
    });
    return updated;
  }

  private async assertStaffBranchWritable(
    organizationId: string,
    branchId: string,
    tenant: TenantContext,
  ) {
    if (isOrgWide(tenant)) return;
    if (tenant.scope.kind === 'BRANCH') {
      assertBranchAccess(tenant, branchId);
      return;
    }
    if (tenant.scope.kind === 'BATCH') {
      if (tenant.scope.branchIds.includes(branchId)) return;
      const inAssignedBatches = await this.prisma.batch.findFirst({
        where: {
          organizationId,
          branchId,
          id: { in: tenant.scope.batchIds },
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!inAssignedBatches) {
        throw new ForbiddenException('Branch access denied');
      }
      return;
    }
    throw new ForbiddenException('Branch access denied');
  }
}
