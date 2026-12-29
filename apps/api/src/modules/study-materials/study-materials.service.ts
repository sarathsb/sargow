import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ContentStatus, MaterialKind, Prisma } from '@prisma/client';
import {
  pageMeta,
  paginate,
  PaginationQueryDto,
} from '../../common/dto/pagination.dto';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { MediaService } from '../storage/media.service';
import { EntitlementsService } from '../subscriptions/entitlements.service';
import {
  CreateStudyMaterialDto,
  UpdateStudyMaterialDto,
} from './dto/material.dto';
import { kindFromLegacyType } from './material-kind';
import {
  materialPayloadErrors,
  parseAllowedHosts,
  questionPaperErrors,
} from './material-validation';

const CONTENT_FIELDS = [
  'kind',
  'mediaId',
  'body',
  'interactiveUrl',
  'conceptMap',
] as const;

@Injectable()
export class StudyMaterialsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly entitlements: EntitlementsService,
    private readonly media: MediaService,
    private readonly config: ConfigService,
  ) {}

  private allowedHosts() {
    return parseAllowedHosts(
      this.config.get<string>('INTERACTIVE_ALLOWED_HOSTS'),
    );
  }

  private assertValid(
    kind: MaterialKind,
    payload: Parameters<typeof materialPayloadErrors>[1],
  ) {
    const errors = materialPayloadErrors(kind, payload, this.allowedHosts());
    if (errors.length) throw new BadRequestException(errors);
  }

  /**
   * Paper details to save for this kind: checked for a question paper, which
   * never sits in a chapter, and cleared for everything else.
   */
  private paperData(
    kind: MaterialKind,
    p: {
      examId?: string | null;
      paperType?: string | null;
      paperYear?: number | null;
    },
  ) {
    if (kind !== MaterialKind.QUESTION_PAPER) {
      return { paperType: null, paperYear: null };
    }
    const errors = questionPaperErrors(p);
    if (errors.length) throw new BadRequestException(errors);
    return { paperType: p.paperType, paperYear: p.paperYear, topicId: null };
  }

  async list(
    query: PaginationQueryDto & {
      examId?: string;
      examSlug?: string;
      subjectId?: string;
      topicId?: string;
      kind?: MaterialKind;
    },
  ) {
    const { examId, examSlug, subjectId, topicId, kind } = query;
    const { skip, take, page, limit } = paginate(query.page, query.limit);
    const where = {
      deletedAt: null,
      status: ContentStatus.PUBLISHED,
      ...(examId ? { examId } : {}),
      ...(examSlug ? { exam: { slug: examSlug } } : {}),
      ...(subjectId ? { subjectId } : {}),
      ...(topicId ? { topicId } : {}),
      ...(kind ? { kind } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.studyMaterial.findMany({
        where,
        skip,
        take,
        // The id keeps pages stable when many papers share a year.
        orderBy:
          kind === MaterialKind.QUESTION_PAPER
            ? [
                { paperYear: { sort: 'desc', nulls: 'last' } },
                { publishedAt: 'desc' },
                { id: 'asc' },
              ]
            : { publishedAt: 'desc' },
        select: {
          id: true,
          slug: true,
          title: true,
          description: true,
          materialType: true,
          kind: true,
          durationSec: true,
          locale: true,
          isPremium: true,
          difficulty: true,
          currentVersion: true,
          paperType: true,
          paperYear: true,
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

    return {
      ...item,
      access: { premiumRequired: item.isPremium, granted: true },
    };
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
          kind: true,
          durationSec: true,
          currentVersion: true,
          interactiveUrl: true,
          conceptMap: true,
          examId: true,
          subjectId: true,
          topicId: true,
          versions: {
            orderBy: { version: 'desc' },
            take: 1,
            select: { body: true, media: { select: { mimeType: true } } },
          },
          topic: { select: { id: true, slug: true, name: true } },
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
    const kind = dto.kind ?? kindFromLegacyType(dto.materialType);
    const asset = dto.mediaId
      ? await this.media.getPlatformAsset(dto.mediaId)
      : null;
    this.assertValid(kind, {
      mediaMime: asset?.mimeType,
      body: dto.body,
      interactiveUrl: dto.interactiveUrl,
      conceptMap: dto.conceptMap,
    });
    const paper = this.paperData(kind, dto);
    const material = await this.prisma.$transaction(async (tx) => {
      const created = await tx.studyMaterial.create({
        data: {
          slug: dto.slug.trim(),
          title: dto.title,
          description: dto.description ?? undefined,
          materialType: dto.materialType ?? kind,
          kind,
          durationSec: dto.durationSec,
          interactiveUrl: dto.interactiveUrl,
          conceptMap: dto.conceptMap as Prisma.InputJsonValue | undefined,
          examId: dto.examId,
          subjectId: dto.subjectId,
          topicId: dto.topicId,
          ...paper,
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
          body: dto.body ?? undefined,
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

    const latest = await this.prisma.materialVersion.findFirst({
      where: { materialId: id },
      orderBy: { version: 'desc' },
      include: { media: true },
    });
    const asset = dto.mediaId
      ? await this.media.getPlatformAsset(dto.mediaId)
      : null;
    const kind = dto.kind ?? existing.kind;
    // Only re-check content when content changes, so older rows can still be
    // renamed or archived.
    if (CONTENT_FIELDS.some((f) => dto[f] !== undefined)) {
      this.assertValid(kind, {
        mediaMime: asset ? asset.mimeType : latest?.media?.mimeType,
        body: dto.body ?? latest?.body,
        interactiveUrl:
          dto.interactiveUrl !== undefined
            ? dto.interactiveUrl
            : existing.interactiveUrl,
        conceptMap:
          dto.conceptMap !== undefined ? dto.conceptMap : existing.conceptMap,
      });
    }
    const paper = this.paperData(kind, {
      examId: dto.examId === undefined ? existing.examId : dto.examId,
      paperType:
        dto.paperType === undefined ? existing.paperType : dto.paperType,
      paperYear:
        dto.paperYear === undefined ? existing.paperYear : dto.paperYear,
    });
    const newVersion =
      dto.mediaId !== undefined || dto.body !== undefined
        ? existing.currentVersion + 1
        : null;

    const material = await this.prisma.$transaction(async (tx) => {
      if (newVersion !== null) {
        await tx.materialVersion.create({
          data: {
            materialId: id,
            version: newVersion,
            mediaId: dto.mediaId ?? latest?.mediaId ?? undefined,
            body:
              (dto.body as Prisma.InputJsonValue | undefined) ??
              (latest?.body as Prisma.InputJsonValue | undefined) ??
              undefined,
            changeNote: dto.changeNote ?? null,
          },
        });
      }
      return tx.studyMaterial.update({
        where: { id },
        data: {
          kind: dto.kind,
          currentVersion: newVersion ?? undefined,
          durationSec: dto.durationSec,
          interactiveUrl: dto.interactiveUrl,
          conceptMap: dto.conceptMap as Prisma.InputJsonValue | undefined,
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
          materialType: dto.materialType ?? dto.kind,
          examId: dto.examId === undefined ? undefined : dto.examId,
          subjectId: dto.subjectId === undefined ? undefined : dto.subjectId,
          topicId: dto.topicId === undefined ? undefined : dto.topicId,
          ...paper,
          locale: dto.locale,
          difficulty: dto.difficulty === undefined ? undefined : dto.difficulty,
          isPremium: dto.isPremium,
        },
      });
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
