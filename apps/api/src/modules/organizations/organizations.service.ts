import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AcademicYearStatus,
  BranchStatus,
  MembershipStatus,
  OrganizationMemberRole,
  OrganizationStatus,
  Prisma,
} from '@prisma/client';
import { pageMeta, paginate } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import {
  CreateAcademicYearDto,
  CreateBranchDto,
  CreateOrganizationDto,
  InviteMemberDto,
  OrganizationQueryDto,
  UpdateAcademicYearDto,
  UpdateBranchDto,
  UpdateOrganizationDto,
} from './dto/organization.dto';
import { defaultPermissionsForRole } from './org-permissions';
import { TenantContext } from './tenant.service';

@Injectable()
export class OrganizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listMine(userId: string, platformRoles: string[] = []) {
    if (platformRoles.some((r) => ['SUPER_ADMIN', 'ADMIN'].includes(r))) {
      return this.prisma.organization.findMany({
        where: { deletedAt: null },
        orderBy: { name: 'asc' },
      });
    }

    const memberships = await this.prisma.organizationMembership.findMany({
      where: { userId, status: MembershipStatus.ACTIVE },
      include: { organization: true },
      orderBy: { createdAt: 'desc' },
    });
    return memberships
      .filter((m) => !m.organization.deletedAt)
      .map((m) => ({
        ...m.organization,
        membershipRole: m.role,
        membershipId: m.id,
      }));
  }

  async listAll(query: OrganizationQueryDto) {
    const { skip, take, page, limit } = paginate(query.page, query.limit);
    const where: Prisma.OrganizationWhereInput = {
      deletedAt: null,
      ...(query.status ? { status: query.status as OrganizationStatus } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { code: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.organization.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.organization.count({ where }),
    ]);
    return { items, meta: pageMeta(total, page, limit) };
  }

  async create(dto: CreateOrganizationDto, actorId: string) {
    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.organization.findUnique({
      where: { code },
    });
    if (existing)
      throw new BadRequestException('Organization code already exists');

    const org = await this.prisma.$transaction(async (tx) => {
      const created = await tx.organization.create({
        data: {
          name: dto.name.trim(),
          code,
          description: dto.description,
          contactEmail: dto.contactEmail,
          phone: dto.phone,
          address: dto.address,
          website: dto.website,
          timezone: dto.timezone ?? 'Asia/Kolkata',
          defaultLanguage: dto.defaultLanguage ?? 'en',
        },
      });

      const membership = await tx.organizationMembership.create({
        data: {
          organizationId: created.id,
          userId: actorId,
          role: OrganizationMemberRole.OWNER,
          status: MembershipStatus.ACTIVE,
        },
      });

      await this.attachRolePermissions(
        tx,
        membership.id,
        OrganizationMemberRole.OWNER,
      );
      return created;
    });

    await this.audit.log({
      actorId,
      organizationId: org.id,
      action: 'ORGANIZATION_CREATED',
      entityType: 'Organization',
      entityId: org.id,
      after: org,
    });

    return org;
  }

  async getById(id: string) {
    const org = await this.prisma.organization.findFirst({
      where: { id, deletedAt: null },
      include: {
        _count: {
          select: { memberships: true, branches: true, academicYears: true },
        },
      },
    });
    if (!org) throw new NotFoundException('Organization not found');
    return org;
  }

  async update(
    id: string,
    dto: UpdateOrganizationDto,
    actorId: string,
    tenant?: TenantContext,
  ) {
    const existing = await this.getById(id);
    const updated = await this.prisma.organization.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        description:
          dto.description === undefined ? undefined : dto.description,
        contactEmail:
          dto.contactEmail === undefined ? undefined : dto.contactEmail,
        phone: dto.phone === undefined ? undefined : dto.phone,
        address: dto.address === undefined ? undefined : dto.address,
        website: dto.website === undefined ? undefined : dto.website,
        timezone: dto.timezone,
        defaultLanguage: dto.defaultLanguage,
        status: dto.status as OrganizationStatus | undefined,
      },
    });

    await this.audit.log({
      actorId,
      organizationId: tenant?.organizationId ?? id,
      action: 'ORGANIZATION_UPDATED',
      entityType: 'Organization',
      entityId: id,
      before: existing,
      after: updated,
    });

    return updated;
  }

  async listBranches(organizationId: string) {
    return this.prisma.branch.findMany({
      where: { organizationId, deletedAt: null },
      orderBy: { name: 'asc' },
    });
  }

  async createBranch(
    organizationId: string,
    dto: CreateBranchDto,
    actorId: string,
  ) {
    const code = dto.code.trim().toUpperCase();
    try {
      const branch = await this.prisma.branch.create({
        data: {
          organizationId,
          name: dto.name.trim(),
          code,
          address: dto.address,
          contactEmail: dto.contactEmail,
          phone: dto.phone,
        },
      });
      await this.audit.log({
        actorId,
        organizationId,
        action: 'BRANCH_CREATED',
        entityType: 'Branch',
        entityId: branch.id,
        after: branch,
      });
      return branch;
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new BadRequestException(
          'Branch code already exists in organization',
        );
      }
      throw err;
    }
  }

  async archiveBranch(
    organizationId: string,
    branchId: string,
    actorId: string,
  ) {
    const existing = await this.prisma.branch.findFirst({
      where: { id: branchId, organizationId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Branch not found');

    const updated = await this.prisma.branch.update({
      where: { id: branchId },
      data: {
        status: BranchStatus.ARCHIVED,
        deletedAt: new Date(),
      },
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'BRANCH_ARCHIVED',
      entityType: 'Branch',
      entityId: branchId,
      before: existing,
      after: updated,
    });
    return updated;
  }

  async updateBranch(
    organizationId: string,
    branchId: string,
    dto: UpdateBranchDto,
    actorId: string,
  ) {
    const existing = await this.prisma.branch.findFirst({
      where: { id: branchId, organizationId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Branch not found');

    const updated = await this.prisma.branch.update({
      where: { id: branchId },
      data: {
        name: dto.name?.trim(),
        address: dto.address === undefined ? undefined : dto.address,
        contactEmail:
          dto.contactEmail === undefined ? undefined : dto.contactEmail,
        phone: dto.phone === undefined ? undefined : dto.phone,
        status: dto.status as BranchStatus | undefined,
        deletedAt: dto.status === 'ARCHIVED' ? new Date() : existing.deletedAt,
      },
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'BRANCH_UPDATED',
      entityType: 'Branch',
      entityId: branchId,
      before: existing,
      after: updated,
    });
    return updated;
  }

  async listAcademicYears(organizationId: string) {
    return this.prisma.academicYear.findMany({
      where: { organizationId },
      orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
    });
  }

  async createAcademicYear(
    organizationId: string,
    dto: CreateAcademicYearDto,
    actorId: string,
  ) {
    if (new Date(dto.endDate) < new Date(dto.startDate)) {
      throw new BadRequestException('endDate must be on/after startDate');
    }

    const year = await this.prisma.$transaction(async (tx) => {
      if (dto.isCurrent) {
        await tx.academicYear.updateMany({
          where: { organizationId, isCurrent: true },
          data: { isCurrent: false },
        });
      }
      return tx.academicYear.create({
        data: {
          organizationId,
          name: dto.name.trim(),
          startDate: new Date(dto.startDate),
          endDate: new Date(dto.endDate),
          isCurrent: dto.isCurrent ?? false,
          status:
            (dto.status as AcademicYearStatus) ?? AcademicYearStatus.PLANNED,
        },
      });
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'ACADEMIC_YEAR_CREATED',
      entityType: 'AcademicYear',
      entityId: year.id,
      after: year,
    });
    return year;
  }

  async updateAcademicYear(
    organizationId: string,
    yearId: string,
    dto: UpdateAcademicYearDto,
    actorId: string,
  ) {
    const existing = await this.prisma.academicYear.findFirst({
      where: { id: yearId, organizationId },
    });
    if (!existing) throw new NotFoundException('Academic year not found');

    const startDate = dto.startDate
      ? new Date(dto.startDate)
      : existing.startDate;
    const endDate = dto.endDate ? new Date(dto.endDate) : existing.endDate;
    if (endDate < startDate) {
      throw new BadRequestException('endDate must be on/after startDate');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.isCurrent === true) {
        await tx.academicYear.updateMany({
          where: { organizationId, isCurrent: true, NOT: { id: yearId } },
          data: { isCurrent: false },
        });
      }
      return tx.academicYear.update({
        where: { id: yearId },
        data: {
          name: dto.name?.trim(),
          startDate: dto.startDate ? startDate : undefined,
          endDate: dto.endDate ? endDate : undefined,
          isCurrent: dto.isCurrent,
          status: dto.status as AcademicYearStatus | undefined,
        },
      });
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'ACADEMIC_YEAR_UPDATED',
      entityType: 'AcademicYear',
      entityId: yearId,
      before: existing,
      after: updated,
    });
    return updated;
  }

  async listMembers(organizationId: string) {
    return this.prisma.organizationMembership.findMany({
      where: { organizationId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            phone: true,
            displayName: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async inviteMember(
    organizationId: string,
    dto: InviteMemberDto,
    actorId: string,
  ) {
    const user = await this.prisma.user.findFirst({
      where: { id: dto.userId, deletedAt: null },
    });
    if (!user) throw new NotFoundException('User not found');

    const role = dto.role as OrganizationMemberRole;
    const membership = await this.prisma.$transaction(async (tx) => {
      const created = await tx.organizationMembership.upsert({
        where: {
          organizationId_userId: {
            organizationId,
            userId: dto.userId,
          },
        },
        update: {
          role,
          status: MembershipStatus.ACTIVE,
        },
        create: {
          organizationId,
          userId: dto.userId,
          role,
          status: MembershipStatus.ACTIVE,
        },
      });
      await tx.organizationMembershipPermission.deleteMany({
        where: { membershipId: created.id },
      });
      await this.attachRolePermissions(tx, created.id, role);
      return created;
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'MEMBERSHIP_INVITED',
      entityType: 'OrganizationMembership',
      entityId: membership.id,
      after: membership,
    });
    return membership;
  }

  private async attachRolePermissions(
    tx: Prisma.TransactionClient,
    membershipId: string,
    role: OrganizationMemberRole,
  ) {
    const codes = defaultPermissionsForRole(role);
    for (const code of codes) {
      const permission = await tx.permission.findUnique({ where: { code } });
      if (!permission) continue;
      await tx.organizationMembershipPermission.upsert({
        where: {
          membershipId_permissionId: {
            membershipId,
            permissionId: permission.id,
          },
        },
        update: {},
        create: { membershipId, permissionId: permission.id },
      });
    }
  }
}
