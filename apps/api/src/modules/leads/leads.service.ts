import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  LeadActivityType,
  LeadSource,
  LeadStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { isOrgWide } from '../organizations/tenant-scope';
import type { TenantContext } from '../organizations/tenant.service';
import { StudentsService } from '../people/students.service';
import {
  AddLeadActivityDto,
  AdmitLeadDto,
  CreateLeadDto,
  LeadQueryDto,
  UpdateLeadDto,
} from './dto/lead.dto';

/** Org-wide staff see every lead; branch staff see only their branches'. */
export function leadScopeWhere(tenant: TenantContext): Prisma.LeadWhereInput {
  if (isOrgWide(tenant)) return {};
  return { branchId: { in: tenant.scope.branchIds } };
}

@Injectable()
export class LeadsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly students: StudentsService,
  ) {}

  list(organizationId: string, query: LeadQueryDto, tenant: TenantContext) {
    return this.prisma.lead.findMany({
      where: {
        organizationId,
        deletedAt: null,
        ...leadScopeWhere(tenant),
        ...(query.status ? { status: query.status } : {}),
      },
      orderBy: [
        { nextFollowUpAt: { sort: 'asc', nulls: 'last' } },
        { createdAt: 'desc' },
      ],
      take: 500,
    });
  }

  private async requireLead(
    organizationId: string,
    leadId: string,
    tenant: TenantContext,
  ) {
    const lead = await this.prisma.lead.findFirst({
      where: {
        id: leadId,
        organizationId,
        deletedAt: null,
        ...leadScopeWhere(tenant),
      },
    });
    if (!lead) throw new NotFoundException('Enquiry not found');
    return lead;
  }

  async get(organizationId: string, leadId: string, tenant: TenantContext) {
    const lead = await this.requireLead(organizationId, leadId, tenant);
    const activities = await this.prisma.leadActivity.findMany({
      where: { leadId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return { ...lead, activities };
  }

  private async assertBranch(
    organizationId: string,
    branchId: string | undefined,
    tenant: TenantContext,
  ) {
    if (!isOrgWide(tenant)) {
      if (!branchId || !tenant.scope.branchIds.includes(branchId)) {
        throw new ForbiddenException('Branch is outside your access');
      }
    }
    if (!branchId) return;
    const branch = await this.prisma.branch.findFirst({
      where: { id: branchId, organizationId, deletedAt: null },
      select: { id: true },
    });
    if (!branch) throw new BadRequestException('Branch not found');
  }

  async create(
    organizationId: string,
    dto: CreateLeadDto,
    actorId: string,
    tenant: TenantContext,
  ) {
    await this.assertBranch(organizationId, dto.branchId, tenant);
    const lead = await this.prisma.lead.create({
      data: {
        organizationId,
        branchId: dto.branchId,
        studentName: dto.studentName.trim(),
        parentName: dto.parentName?.trim(),
        phone: dto.phone.trim(),
        email: dto.email?.toLowerCase(),
        courseInterest: dto.courseInterest?.trim(),
        source: dto.source ?? LeadSource.OTHER,
        nextFollowUpAt: dto.nextFollowUpAt
          ? new Date(dto.nextFollowUpAt)
          : undefined,
      },
    });
    await this.audit.log({
      actorId,
      organizationId,
      action: 'LEAD_CREATED',
      entityType: 'Lead',
      entityId: lead.id,
    });
    return lead;
  }

  async update(
    organizationId: string,
    leadId: string,
    dto: UpdateLeadDto,
    actorId: string,
    tenant: TenantContext,
  ) {
    const before = await this.requireLead(organizationId, leadId, tenant);
    if (before.status === LeadStatus.ADMITTED) {
      throw new ConflictException('This enquiry is already admitted');
    }
    const statusChanged = dto.status && dto.status !== before.status;
    const [lead] = await this.prisma.$transaction([
      this.prisma.lead.update({
        where: { id: leadId },
        data: {
          status: dto.status,
          lostReason: dto.lostReason,
          email: dto.email?.toLowerCase(),
          nextFollowUpAt: dto.nextFollowUpAt
            ? new Date(dto.nextFollowUpAt)
            : undefined,
        },
      }),
      ...(statusChanged
        ? [
            this.prisma.leadActivity.create({
              data: {
                leadId,
                type: LeadActivityType.STATUS_CHANGE,
                body: `${before.status} → ${dto.status}`,
                byUserId: actorId,
              },
            }),
          ]
        : []),
    ]);
    return lead;
  }

  async addActivity(
    organizationId: string,
    leadId: string,
    dto: AddLeadActivityDto,
    actorId: string,
    tenant: TenantContext,
  ) {
    await this.requireLead(organizationId, leadId, tenant);
    return this.prisma.leadActivity.create({
      data: {
        leadId,
        type: dto.type,
        body: dto.body.trim(),
        byUserId: actorId,
      },
    });
  }

  /** Creates (or links) the student, then marks the enquiry admitted. */
  async admit(
    organizationId: string,
    leadId: string,
    dto: AdmitLeadDto,
    actorId: string,
    tenant: TenantContext,
  ) {
    const lead = await this.requireLead(organizationId, leadId, tenant);
    if (lead.status === LeadStatus.ADMITTED) {
      throw new ConflictException('This enquiry is already admitted');
    }
    const email = dto.email?.toLowerCase() ?? lead.email;
    if (!email) {
      throw new BadRequestException(
        'Add the student email to admit this enquiry',
      );
    }
    const student = await this.students.create(
      organizationId,
      {
        email,
        displayName: lead.studentName,
        phone: lead.phone,
        branchId: dto.branchId ?? lead.branchId ?? undefined,
      },
      actorId,
      tenant,
    );
    const [admitted] = await this.prisma.$transaction([
      this.prisma.lead.update({
        where: { id: leadId },
        data: {
          status: LeadStatus.ADMITTED,
          email,
          convertedStudentId: student.id,
          nextFollowUpAt: null,
        },
      }),
      this.prisma.leadActivity.create({
        data: {
          leadId,
          type: LeadActivityType.STATUS_CHANGE,
          body: `${lead.status} → ${LeadStatus.ADMITTED}`,
          byUserId: actorId,
        },
      }),
    ]);
    return admitted;
  }
}
