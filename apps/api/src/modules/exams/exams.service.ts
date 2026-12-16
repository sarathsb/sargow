import { Injectable } from '@nestjs/common';
import { ContentStatus } from '@prisma/client';
import {
  pageMeta,
  paginate,
  PaginationQueryDto,
} from '../../common/dto/pagination.dto';
import { inShownGroup } from './visible-exams';
import { PrismaService } from '../../prisma/prisma.module';

@Injectable()
export class ExamsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: PaginationQueryDto & { level?: string }) {
    const { skip, take, page, limit } = paginate(query.page, query.limit);
    const where = {
      deletedAt: null,
      status: ContentStatus.PUBLISHED,
      ...(query.level ? { level: query.level } : {}),
      AND: inShownGroup(),
      ...(query.search
        ? {
            OR: [
              {
                slug: { contains: query.search, mode: 'insensitive' as const },
              },
              {
                code: { contains: query.search, mode: 'insensitive' as const },
              },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.exam.findMany({
        where,
        skip,
        take,
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
        select: {
          id: true,
          slug: true,
          code: true,
          name: true,
          description: true,
          localeCodes: true,
          isPremium: true,
          level: true,
          category: { select: { id: true, slug: true, name: true } },
        },
      }),
      this.prisma.exam.count({ where }),
    ]);

    return { items, meta: pageMeta(total, page, limit) };
  }

  async getBySlug(slug: string) {
    return this.prisma.exam.findFirst({
      where: {
        slug,
        deletedAt: null,
        status: ContentStatus.PUBLISHED,
        AND: inShownGroup(),
      },
      include: {
        subjects: {
          where: { deletedAt: null, status: ContentStatus.PUBLISHED },
          orderBy: { sortOrder: 'asc' },
          include: {
            topics: {
              where: { deletedAt: null, status: ContentStatus.PUBLISHED },
              orderBy: { sortOrder: 'asc' },
            },
          },
        },
      },
    });
  }

  /**
   * The groups that have at least one published class or exam, with
   * how many, so the app shows only levels that have something to open. What
   * exists is decided in the admin panel (Content > Classes & materials), nothing
   * is listed in the app itself.
   */
  async levels() {
    const rows = await this.prisma.exam.groupBy({
      by: ['level'],
      where: {
        deletedAt: null,
        status: ContentStatus.PUBLISHED,
        level: { not: null },
      },
      _count: { _all: true },
    });
    const counts = new Map(rows.map((r) => [r.level, r._count._all]));
    const groups = await this.prisma.educationGroup.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    return {
      items: groups
        .filter((g) => counts.has(g.code))
        .map((g) => ({
          level: g.code,
          count: counts.get(g.code)!,
          name: g.name,
          caption: g.caption,
          color: g.color,
          sortOrder: g.sortOrder,
        })),
    };
  }
}
