import { inShownGroup } from '../exams/visible-exams';
import { Injectable } from '@nestjs/common';
import { ContentStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { SearchQueryDto } from './dto/search-query.dto';
import { SearchContentType, SearchResultItem } from './search.types';
import {
  parseSearchTypes,
  pickLocalizedLabel,
  searchHref,
  slugOrLocalizedJsonFilter,
} from './search.util';

const PUBLISHED = ContentStatus.PUBLISHED;

@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaService) {}

  async search(query: SearchQueryDto) {
    const q = query.q.trim();
    const types = parseSearchTypes(query.types);
    const limit = query.limit ?? 20;
    const perType = Math.max(1, Math.ceil(limit / types.length));

    const chunks = await Promise.all(
      types.map((type) => this.searchType(type, q, perType)),
    );
    const items = chunks.flat().slice(0, limit);
    return { q, types, items };
  }

  private async searchType(
    type: SearchContentType,
    q: string,
    take: number,
  ): Promise<SearchResultItem[]> {
    switch (type) {
      case 'quiz':
        return this.searchQuizzes(q, take);
      case 'mock':
        return this.searchMockTests(q, take);
      case 'material':
        return this.searchMaterials(q, take);
      case 'blog':
        return this.searchBlogs(q, take);
      case 'exam':
        return this.searchExams(q, take);
      default:
        return [];
    }
  }

  private async searchQuizzes(q: string, take: number) {
    const rows = await this.prisma.quiz.findMany({
      where: {
        organizationId: null,
        quizType: { not: 'BATTLE' },
        deletedAt: null,
        status: PUBLISHED,
        OR: slugOrLocalizedJsonFilter('title', q),
      },
      take,
      orderBy: { publishedAt: 'desc' },
      select: { id: true, slug: true, title: true },
    });
    return rows.map((row) => this.toResult('quiz', row));
  }

  private async searchMockTests(q: string, take: number) {
    const rows = await this.prisma.mockTest.findMany({
      where: {
        deletedAt: null,
        status: PUBLISHED,
        OR: slugOrLocalizedJsonFilter('title', q),
      },
      take,
      orderBy: { publishedAt: 'desc' },
      select: { id: true, slug: true, title: true },
    });
    return rows.map((row) => this.toResult('mock', row));
  }

  private async searchMaterials(q: string, take: number) {
    const rows = await this.prisma.studyMaterial.findMany({
      where: {
        deletedAt: null,
        status: PUBLISHED,
        OR: slugOrLocalizedJsonFilter('title', q),
      },
      take,
      orderBy: { publishedAt: 'desc' },
      select: { id: true, slug: true, title: true },
    });
    return rows.map((row) => this.toResult('material', row));
  }

  private async searchBlogs(q: string, take: number) {
    const rows = await this.prisma.blog.findMany({
      where: {
        deletedAt: null,
        status: PUBLISHED,
        OR: slugOrLocalizedJsonFilter('title', q),
      },
      take,
      orderBy: { publishedAt: 'desc' },
      select: { id: true, slug: true, title: true },
    });
    return rows.map((row) => this.toResult('blog', row));
  }

  private async searchExams(q: string, take: number) {
    const rows = await this.prisma.exam.findMany({
      where: {
        deletedAt: null,
        status: PUBLISHED,
        OR: [
          ...slugOrLocalizedJsonFilter('name', q),
          { code: { contains: q, mode: 'insensitive' } },
        ],
        AND: inShownGroup(),
      },
      take,
      orderBy: [{ sortOrder: 'asc' }, { publishedAt: 'desc' }],
      select: { id: true, slug: true, name: true },
    });
    return rows.map((row) =>
      this.toResult('exam', {
        id: row.id,
        slug: row.slug,
        title: row.name,
      }),
    );
  }

  private toResult(
    type: SearchContentType,
    row: { id: string; slug: string; title: unknown },
  ): SearchResultItem {
    const title = pickLocalizedLabel(row.title, row.slug);
    return {
      id: row.id,
      title,
      type,
      slug: row.slug,
      href: searchHref(type, row.id, row.slug),
    };
  }
}
