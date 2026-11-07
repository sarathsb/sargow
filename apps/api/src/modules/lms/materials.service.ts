import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BatchAssignmentStatus,
  ContentStatus,
  LearningContentType,
  LearningTargetScope,
  OrganizationMemberRole,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import type { TenantContext } from '../organizations/tenant.service';
import {
  CreateLearningMaterialDto,
  LearningTargetDto,
  LmsQueryDto,
  UpdateLearningMaterialDto,
} from './dto/lms.dto';

@Injectable()
export class MaterialsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(
    organizationId: string,
    tenant: TenantContext,
    query: LmsQueryDto = {},
  ) {
    const staffRoles: OrganizationMemberRole[] = [
      OrganizationMemberRole.OWNER,
      OrganizationMemberRole.ADMIN,
      OrganizationMemberRole.TEACHER,
      OrganizationMemberRole.STAFF,
    ];
    const isStaffLike = staffRoles.includes(tenant.role);

    const where: Prisma.LearningMaterialWhereInput = {
      organizationId,
      deletedAt: null,
      ...(query.status ? { status: query.status as ContentStatus } : {}),
    };

    if (!isStaffLike) {
      where.status = ContentStatus.PUBLISHED;
      const audience = await this.resolveStudentAudience(
        organizationId,
        tenant.userId,
      );
      where.OR = this.audienceFilter(organizationId, audience);
    }

    return this.prisma.learningMaterial.findMany({
      where,
      include: {
        targets: true,
        mediaAsset: {
          select: {
            id: true,
            url: true,
            mimeType: true,
            originalName: true,
            type: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async get(organizationId: string, materialId: string, tenant: TenantContext) {
    const items = await this.list(organizationId, tenant);
    const found = items.find((m) => m.id === materialId);
    if (!found) throw new NotFoundException('Learning material not found');
    return found;
  }

  async create(
    organizationId: string,
    dto: CreateLearningMaterialDto,
    actorId: string,
  ) {
    this.validateContent(dto.contentType, dto);
    await this.validateTargets(organizationId, dto.targets);

    if (dto.mediaAssetId) {
      const media = await this.prisma.mediaAsset.findFirst({
        where: { id: dto.mediaAssetId, organizationId },
      });
      if (!media) throw new BadRequestException('Media asset not in organization');
    }

    const staff = await this.prisma.staffProfile.findFirst({
      where: { organizationId, userId: actorId },
    });

    const material = await this.prisma.learningMaterial.create({
      data: {
        organizationId,
        title: dto.title.trim(),
        description: dto.description,
        subject: dto.subject,
        topic: dto.topic,
        contentType: dto.contentType as LearningContentType,
        bodyText: dto.bodyText,
        externalUrl: dto.externalUrl,
        thumbnailUrl: dto.thumbnailUrl,
        mediaAssetId: dto.mediaAssetId,
        staffProfileId: staff?.id,
        createdByUserId: actorId,
        status: ContentStatus.DRAFT,
        targets: {
          create: dto.targets.map((t) => ({
            organizationId,
            scope: t.scope as LearningTargetScope,
            branchId: t.branchId,
            courseId: t.courseId,
            batchId: t.batchId,
            studentProfileId: t.studentProfileId,
          })),
        },
      },
      include: { targets: true, mediaAsset: true },
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'LEARNING_MATERIAL_CREATED',
      entityType: 'LearningMaterial',
      entityId: material.id,
      after: material,
    });
    return material;
  }

  async update(
    organizationId: string,
    materialId: string,
    dto: UpdateLearningMaterialDto,
    actorId: string,
  ) {
    const existing = await this.prisma.learningMaterial.findFirst({
      where: { id: materialId, organizationId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Learning material not found');

    if (dto.targets) await this.validateTargets(organizationId, dto.targets);

    const nextStatus = dto.status as ContentStatus | undefined;
    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.targets) {
        await tx.learningMaterialTarget.deleteMany({
          where: { materialId, organizationId },
        });
        await tx.learningMaterialTarget.createMany({
          data: dto.targets.map((t) => ({
            organizationId,
            materialId,
            scope: t.scope as LearningTargetScope,
            branchId: t.branchId,
            courseId: t.courseId,
            batchId: t.batchId,
            studentProfileId: t.studentProfileId,
          })),
        });
      }

      return tx.learningMaterial.update({
        where: { id: materialId },
        data: {
          title: dto.title?.trim(),
          description: dto.description,
          subject: dto.subject,
          topic: dto.topic,
          bodyText: dto.bodyText,
          externalUrl: dto.externalUrl,
          mediaAssetId:
            dto.mediaAssetId === undefined ? undefined : dto.mediaAssetId,
          status: nextStatus,
          publishedAt:
            nextStatus === ContentStatus.PUBLISHED
              ? existing.publishedAt ?? new Date()
              : undefined,
        },
        include: { targets: true, mediaAsset: true },
      });
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'LEARNING_MATERIAL_UPDATED',
      entityType: 'LearningMaterial',
      entityId: materialId,
      before: existing,
      after: updated,
    });
    return updated;
  }

  private validateContent(
    contentType: string,
    dto: { bodyText?: string; externalUrl?: string; mediaAssetId?: string },
  ) {
    if (contentType === 'TEXT' && !dto.bodyText) {
      throw new BadRequestException('bodyText is required for TEXT content');
    }
    if (
      (contentType === 'VIDEO_URL' || contentType === 'EXTERNAL_LINK') &&
      !dto.externalUrl
    ) {
      throw new BadRequestException('externalUrl is required for link content');
    }
    if (
      ['PDF', 'DOCUMENT', 'IMAGE'].includes(contentType) &&
      !dto.mediaAssetId
    ) {
      throw new BadRequestException('mediaAssetId is required for file content');
    }
  }

  private async validateTargets(
    organizationId: string,
    targets: LearningTargetDto[],
  ) {
    for (const t of targets) {
      if (t.scope === 'ORGANIZATION') continue;
      if (t.scope === 'BRANCH') {
        if (!t.branchId) throw new BadRequestException('branchId required');
        const ok = await this.prisma.branch.findFirst({
          where: { id: t.branchId, organizationId, deletedAt: null },
        });
        if (!ok) throw new BadRequestException('Branch not in organization');
      }
      if (t.scope === 'COURSE') {
        if (!t.courseId) throw new BadRequestException('courseId required');
        const ok = await this.prisma.course.findFirst({
          where: { id: t.courseId, organizationId, deletedAt: null },
        });
        if (!ok) throw new BadRequestException('Course not in organization');
      }
      if (t.scope === 'BATCH') {
        if (!t.batchId) throw new BadRequestException('batchId required');
        const ok = await this.prisma.batch.findFirst({
          where: { id: t.batchId, organizationId, deletedAt: null },
        });
        if (!ok) throw new BadRequestException('Batch not in organization');
      }
      if (t.scope === 'STUDENT') {
        if (!t.studentProfileId) {
          throw new BadRequestException('studentProfileId required');
        }
        const ok = await this.prisma.studentProfile.findFirst({
          where: { id: t.studentProfileId, organizationId },
        });
        if (!ok) throw new BadRequestException('Student not in organization');
      }
    }
  }

  private async resolveStudentAudience(organizationId: string, userId: string) {
    const student = await this.prisma.studentProfile.findFirst({
      where: { organizationId, userId },
      include: {
        enrollments: {
          where: { status: BatchAssignmentStatus.ACTIVE },
          select: { batchId: true },
        },
      },
    });
    return {
      studentProfileId: student?.id,
      branchId: student?.branchId ?? undefined,
      courseId: student?.courseId ?? undefined,
      batchIds: student?.enrollments.map((e) => e.batchId) ?? [],
    };
  }

  private audienceFilter(
    organizationId: string,
    audience: {
      studentProfileId?: string;
      branchId?: string;
      courseId?: string;
      batchIds: string[];
    },
  ): Prisma.LearningMaterialWhereInput[] {
    const clauses: Prisma.LearningMaterialWhereInput[] = [
      {
        targets: {
          some: {
            organizationId,
            scope: LearningTargetScope.ORGANIZATION,
          },
        },
      },
    ];
    if (audience.branchId) {
      clauses.push({
        targets: {
          some: {
            organizationId,
            scope: LearningTargetScope.BRANCH,
            branchId: audience.branchId,
          },
        },
      });
    }
    if (audience.courseId) {
      clauses.push({
        targets: {
          some: {
            organizationId,
            scope: LearningTargetScope.COURSE,
            courseId: audience.courseId,
          },
        },
      });
    }
    if (audience.batchIds.length) {
      clauses.push({
        targets: {
          some: {
            organizationId,
            scope: LearningTargetScope.BATCH,
            batchId: { in: audience.batchIds },
          },
        },
      });
    }
    if (audience.studentProfileId) {
      clauses.push({
        targets: {
          some: {
            organizationId,
            scope: LearningTargetScope.STUDENT,
            studentProfileId: audience.studentProfileId,
          },
        },
      });
    }
    return clauses;
  }
}
