import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ContentStatus, Prisma } from '@prisma/client';
import { pageMeta, paginate, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { EntitlementsService } from '../subscriptions/entitlements.service';
import {
  CreateStudyMaterialDto,
  UpdateStudyMaterialDto,
} from './dto/material.dto';

@Injectable()
export class StudyMaterialsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly entitlements: EntitlementsService,
  ) {}

  async list(query: PaginationQueryDto, examId?: string, topicId?: string) {
    const { skip, take, page, limit } = paginate(query.page, query.limit);
    const where = {
      deletedAt: null,
      status: ContentStatus.PUBLISHED,
      ...(examId ? { examId } : {}),
      ...(topicId ? { topicId } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.studyMaterial.findMany({
        where,
        skip,
        take,
        orderBy: { publishedAt: 'desc' },
        select: {
          id: true,
          slug: true,
          title: true,
          description: true,
          materialType: true,
          locale: true,
          isPremium: true,
          difficulty: true,
          currentVersion: true,
          exam: { select: { id: true, slug: true, name: true } },
          subject: { select: { id: true, slug: true, name: true } },
          topic: { select: { id: true, slug: true, name: true } },
        },
      }),
      this.prisma.studyMaterial.count({ where }),
    ]);
    return { items, meta: pageMeta(total, page, limit) };
  }

  async get(id: string, userId?: string) {
    const item = await this.prisma.studyMaterial.findFirst({
      where: { id, deletedAt: null, status: ContentStatus.PUBLISHED },
      include: {
        versions: {
          orderBy: { version: 'desc' },
          take: 1,
          include: { media: true },
        },
        exam: { select: { id: true, slug: true, name: true } },
        subject: { select: { id: true, slug: true, name: true } },
        topic: { select: { id: true, slug: true, name: true } },
      },
    });
    if (!item) throw new NotFoundException('Study material not found');

    if (item.isPremium) {
      if (!userId) {
        throw new ForbiddenException('Premium subscription required');
      }
      const premium = await this.entitlements.hasPremiumAccess(userId);
      if (!premium) {
        // Metadata-only response — strip media payloads.
        return {
          ...item,
          versions: item.versions.map((v) => ({
            ...v,
            media: null,
            mediaLocked: true,
          })),
          access: { premiumRequired: true, granted: false },
        };
      }
    }

    return { ...item, access: { premiumRequired: item.isPremium, granted: true } };
  }

  async adminList(query: PaginationQueryDto) {
    const { skip, take, page, limit } = paginate(query.page, query.limit);
    const where = {
      deletedAt: null,
      ...(query.search
        ? { slug: { contains: query.search, mode: 'insensitive' as const } }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.studyMaterial.findMany({
        where,
        skip,
        take,
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          slug: true,
          title: true,
          materialType: true,
          locale: true,
          isPremium: true,
          status: true,
          publishedAt: true,
          exam: { select: { id: true, slug: true, name: true } },
          _count: { select: { downloads: true } },
        },
      }),
      this.prisma.studyMaterial.count({ where }),
    ]);
    return { items, meta: pageMeta(total, page, limit) };
  }

  async create(dto: CreateStudyMaterialDto, actorId: string) {
    const material = await this.prisma.$transaction(async (tx) => {
      const created = await tx.studyMaterial.create({
        data: {
          slug: dto.slug.trim(),
          title: dto.title as Prisma.InputJsonValue,
          description: (dto.description ?? undefined) as
            | Prisma.InputJsonValue
            | undefined,
          materialType: dto.materialType ?? 'PDF',
          examId: dto.examId,
          subjectId: dto.subjectId,
          topicId: dto.topicId,
          locale: dto.locale ?? 'en',
          difficulty: dto.difficulty,
          isPremium: dto.isPremium ?? false,
          status: ContentStatus.DRAFT,
          currentVersion: 1,
        },
      });
      await tx.materialVersion.create({
        data: {
          materialId: created.id,
          version: 1,
          mediaId: dto.mediaId,
          body: (dto.body ?? undefined) as Prisma.InputJsonValue | undefined,
          changeNote: 'Initial version',
        },
      });
      return created;
    });

    await this.audit.log({
      actorId,
      action: 'STUDY_MATERIAL_CREATED',
      entityType: 'StudyMaterial',
      entityId: material.id,
      after: material,
    });
    return material;
  }

  async update(id: string, dto: UpdateStudyMaterialDto, actorId: string) {
    const existing = await this.prisma.studyMaterial.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Study material not found');

    const material = await this.prisma.studyMaterial.update({
      where: { id },
      data: {
        title:
          dto.title === undefined
            ? undefined
            : (dto.title as Prisma.InputJsonValue),
        description:
          dto.description === undefined
            ? undefined
            : dto.description === null
              ? Prisma.JsonNull
              : (dto.description as Prisma.InputJsonValue),
        materialType: dto.materialType,
        examId: dto.examId === undefined ? undefined : dto.examId,
        subjectId: dto.subjectId === undefined ? undefined : dto.subjectId,
        topicId: dto.topicId === undefined ? undefined : dto.topicId,
        locale: dto.locale,
        difficulty: dto.difficulty === undefined ? undefined : dto.difficulty,
        isPremium: dto.isPremium,
        status: dto.status,
      },
    });
    await this.audit.log({
      actorId,
      action: 'STUDY_MATERIAL_UPDATED',
      entityType: 'StudyMaterial',
      entityId: material.id,
      before: existing,
      after: material,
    });
    return material;
  }

  async publish(id: string, actorId: string) {
    const existing = await this.prisma.studyMaterial.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Study material not found');

    const material = await this.prisma.studyMaterial.update({
      where: { id },
      data: {
        status: ContentStatus.PUBLISHED,
        publishedAt: existing.publishedAt ?? new Date(),
      },
    });
    await this.audit.log({
      actorId,
      action: 'STUDY_MATERIAL_PUBLISHED',
      entityType: 'StudyMaterial',
      entityId: material.id,
      before: existing,
      after: material,
    });
    return material;
  }
}
