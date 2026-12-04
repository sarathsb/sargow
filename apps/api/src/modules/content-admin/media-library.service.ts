import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { parseSort } from '../../common/dto/list-query';
import { pageMeta, paginate } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { viewUrl } from '../storage/media-urls';
import { OBJECT_STORAGE, type ObjectStorage } from '../storage/storage.types';
import type { Caller } from './content-admin.service';
import type { MediaListQueryDto, TaxonomyOrderDto } from './dto';

/** Platform media library (files with no institute) and taxonomy ordering. */
@Injectable()
export class MediaLibraryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
  ) {}

  async list(q: MediaListQueryDto) {
    const { skip, take, page, limit } = paginate(q.page, q.limit);
    const sort = parseSort(
      q.sort,
      ['createdAt', 'sizeBytes', 'originalName'] as const,
      {
        field: 'createdAt',
        dir: 'desc',
      },
    );
    const search = q.search?.trim();
    const where: Prisma.MediaAssetWhereInput = {
      organizationId: null,
      ...(q.type ? { type: q.type } : {}),
      ...(search
        ? { originalName: { contains: search, mode: 'insensitive' } }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.mediaAsset.findMany({
        where,
        skip,
        take,
        orderBy: [{ [sort.field]: sort.dir }, { id: 'asc' }],
        select: {
          id: true,
          originalName: true,
          mimeType: true,
          sizeBytes: true,
          type: true,
          url: true,
          key: true,
          createdAt: true,
          createdBy: { select: { id: true, displayName: true, email: true } },
          _count: { select: { materialVersions: true } },
        },
      }),
      this.prisma.mediaAsset.count({ where }),
    ]);
    return {
      items: await Promise.all(
        rows.map(async ({ _count, sizeBytes, key, ...r }) => ({
          ...r,
          url: await viewUrl(
            this.storage,
            { key, url: r.url },
            _count.materialVersions > 0,
          ),
          sizeBytes: Number(sizeBytes),
          usedBy: _count.materialVersions,
        })),
      ),
      meta: pageMeta(total, page, limit),
    };
  }

  /** Replaces the editor's file link with one the browser can open. */
  async withViewableFile<T extends object>(detail: T): Promise<T> {
    const latest = (
      detail as {
        latest?: { media?: { id: string; url: string | null } | null } | null;
      }
    ).latest;
    if (!this.storage.isPrivate || !latest?.media) return detail;
    const asset = await this.prisma.mediaAsset.findUnique({
      where: { id: latest.media.id },
      select: { key: true },
    });
    if (!asset) return detail;
    const url = await viewUrl(
      this.storage,
      { key: asset.key, url: latest.media.url },
      true,
    );
    return {
      ...detail,
      latest: { ...latest, media: { ...latest.media, url } },
    };
  }

  /** Deletes an unused platform file from storage and the library. */
  async remove(id: string, caller: Caller) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id, organizationId: null },
      include: { _count: { select: { materialVersions: true } } },
    });
    if (!asset) throw new NotFoundException('File not found');
    if (asset._count.materialVersions > 0) {
      throw new ConflictException(
        `Used by ${asset._count.materialVersions} material version(s); replace it there first`,
      );
    }
    if (asset.url) {
      const blogs = await this.prisma.blog.count({
        where: { featuredImage: asset.url, deletedAt: null },
      });
      if (blogs)
        throw new ConflictException(
          `Used as the image of ${blogs} blog post(s)`,
        );
    }
    await this.prisma.mediaAsset.delete({ where: { id } });
    await this.storage.deleteObject(asset.key);
    await this.audit.log({
      actorId: caller.id,
      action: 'MEDIA_DELETED',
      entityType: 'MediaAsset',
      entityId: id,
      before: {
        originalName: asset.originalName,
        key: asset.key,
        mimeType: asset.mimeType,
      },
      ipAddress: caller.ip,
    });
    return { deleted: true };
  }

  /** Sets the display order of sibling exams, subjects or chapters. */
  async reorderTaxonomy(dto: TaxonomyOrderDto, caller: Caller) {
    const ids = [...new Set(dto.ids)];
    if (ids.length !== dto.ids.length)
      throw new BadRequestException('ids must be unique');
    let parents: Array<string | null>;
    if (dto.level === 'exams') {
      const rows = await this.prisma.exam.findMany({
        where: { id: { in: ids }, deletedAt: null },
        select: { categoryId: true },
      });
      if (rows.length !== ids.length)
        throw new NotFoundException('Some exams were not found');
      parents = rows.map((r) => r.categoryId);
    } else if (dto.level === 'subjects') {
      const rows = await this.prisma.subject.findMany({
        where: { id: { in: ids }, deletedAt: null },
        select: { examId: true },
      });
      if (rows.length !== ids.length)
        throw new NotFoundException('Some subjects were not found');
      parents = rows.map((r) => r.examId);
    } else {
      const rows = await this.prisma.topic.findMany({
        where: { id: { in: ids }, deletedAt: null },
        select: { subjectId: true },
      });
      if (rows.length !== ids.length)
        throw new NotFoundException('Some chapters were not found');
      parents = rows.map((r) => r.subjectId);
    }
    if (new Set(parents).size > 1)
      throw new BadRequestException(
        'Only reorder items that share the same parent',
      );

    await this.prisma.$transaction(
      ids.map((id, i) =>
        dto.level === 'exams'
          ? this.prisma.exam.update({ where: { id }, data: { sortOrder: i } })
          : dto.level === 'subjects'
            ? this.prisma.subject.update({
                where: { id },
                data: { sortOrder: i },
              })
            : this.prisma.topic.update({
                where: { id },
                data: { sortOrder: i },
              }),
      ),
    );
    await this.audit.log({
      actorId: caller.id,
      action: 'TAXONOMY_REORDERED',
      entityType: dto.level,
      entityId: parents[0] ?? 'root',
      after: { ids },
      ipAddress: caller.ip,
    });
    return { ordered: ids.length };
  }
}
