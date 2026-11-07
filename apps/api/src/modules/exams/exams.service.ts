import { Injectable } from '@nestjs/common';
import { ContentStatus, EducationLevel } from '@prisma/client';
import {
  pageMeta,
  paginate,
  PaginationQueryDto,
} from '../../common/dto/pagination.dto';
import { PrismaService } from '../../prisma/prisma.module';

@Injectable()
export class ExamsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: PaginationQueryDto & { level?: EducationLevel }) {
    const { skip, take, page, limit } = paginate(query.page, query.limit);
    const where = {
      deletedAt: null,
      status: ContentStatus.PUBLISHED,
      ...(query.level ? { level: query.level } : {}),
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
      where: { slug, deletedAt: null, status: ContentStatus.PUBLISHED },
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
}
