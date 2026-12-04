import { Injectable, NotFoundException } from '@nestjs/common';
import { ContentStatus, Prisma } from '@prisma/client';
import {
  pageMeta,
  paginate,
  PaginationQueryDto,
} from '../../common/dto/pagination.dto';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { CreateBlogDto, UpdateBlogDto } from './dto/blog.dto';

@Injectable()
export class BlogsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(query: PaginationQueryDto) {
    const { skip, take, page, limit } = paginate(query.page, query.limit);
    const where = {
      deletedAt: null,
      status: ContentStatus.PUBLISHED,
      ...(query.search
        ? { slug: { contains: query.search, mode: 'insensitive' as const } }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.blog.findMany({
        where,
        skip,
        take,
        orderBy: { publishedAt: 'desc' },
        select: {
          id: true,
          slug: true,
          title: true,
          excerpt: true,
          featuredImage: true,
          locale: true,
          publishedAt: true,
          category: { select: { id: true, slug: true, name: true } },
          exam: { select: { id: true, slug: true, name: true } },
          _count: {
            select: {
              likes: true,
              comments: { where: { status: 'VISIBLE', deletedAt: null } },
            },
          },
        },
      }),
      this.prisma.blog.count({ where }),
    ]);
    return { items, meta: pageMeta(total, page, limit) };
  }

  async getBySlug(slug: string) {
    const blog = await this.prisma.blog.findFirst({
      where: { slug, deletedAt: null, status: ContentStatus.PUBLISHED },
      include: {
        category: true,
        exam: { select: { id: true, slug: true, name: true } },
        tags: { include: { tag: true } },
        author: { select: { id: true, displayName: true } },
      },
    });
    if (!blog) throw new NotFoundException('Blog not found');
    return blog;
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
      this.prisma.blog.findMany({
        where,
        skip,
        take,
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          slug: true,
          title: true,
          excerpt: true,
          locale: true,
          status: true,
          publishedAt: true,
          updatedAt: true,
          author: { select: { id: true, displayName: true } },
          category: { select: { id: true, slug: true, name: true } },
        },
      }),
      this.prisma.blog.count({ where }),
    ]);
    return { items, meta: pageMeta(total, page, limit) };
  }

  async adminGet(id: string) {
    const blog = await this.prisma.blog.findFirst({
      where: { id, deletedAt: null },
      include: {
        category: true,
        exam: { select: { id: true, slug: true, name: true } },
        tags: { include: { tag: true } },
        author: { select: { id: true, displayName: true } },
      },
    });
    if (!blog) throw new NotFoundException('Blog not found');
    return blog;
  }

  async create(dto: CreateBlogDto, actorId: string) {
    const blog = await this.prisma.blog.create({
      data: {
        slug: dto.slug.trim(),
        title: dto.title,
        excerpt: dto.excerpt ?? undefined,
        body: dto.body,
        featuredImage: dto.featuredImage,
        examId: dto.examId,
        categoryId: dto.categoryId,
        authorId: actorId,
        locale: dto.locale ?? 'en',
        seoTitle: dto.seoTitle,
        seoDescription: dto.seoDescription,
        canonicalUrl: dto.canonicalUrl,
        status: ContentStatus.DRAFT,
      },
    });
    await this.audit.log({
      actorId,
      action: 'BLOG_CREATED',
      entityType: 'Blog',
      entityId: blog.id,
      after: blog,
    });
    return blog;
  }

  async update(id: string, dto: UpdateBlogDto, actorId: string) {
    const existing = await this.prisma.blog.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Blog not found');

    const blog = await this.prisma.blog.update({
      where: { id },
      data: {
        title:
          dto.title === undefined
            ? undefined
            : (dto.title as Prisma.InputJsonValue),
        excerpt:
          dto.excerpt === undefined
            ? undefined
            : dto.excerpt === null
              ? Prisma.JsonNull
              : (dto.excerpt as Prisma.InputJsonValue),
        body:
          dto.body === undefined
            ? undefined
            : (dto.body as Prisma.InputJsonValue),
        featuredImage:
          dto.featuredImage === undefined ? undefined : dto.featuredImage,
        examId: dto.examId === undefined ? undefined : dto.examId,
        categoryId: dto.categoryId === undefined ? undefined : dto.categoryId,
        locale: dto.locale,
        seoTitle: dto.seoTitle === undefined ? undefined : dto.seoTitle,
        seoDescription:
          dto.seoDescription === undefined ? undefined : dto.seoDescription,
        canonicalUrl:
          dto.canonicalUrl === undefined ? undefined : dto.canonicalUrl,
      },
    });
    await this.audit.log({
      actorId,
      action: 'BLOG_UPDATED',
      entityType: 'Blog',
      entityId: blog.id,
      before: existing,
      after: blog,
    });
    return blog;
  }

  async publish(id: string, actorId: string) {
    const existing = await this.prisma.blog.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Blog not found');

    const blog = await this.prisma.blog.update({
      where: { id },
      data: {
        status: ContentStatus.PUBLISHED,
        publishedAt: existing.publishedAt ?? new Date(),
      },
    });
    await this.audit.log({
      actorId,
      action: 'BLOG_PUBLISHED',
      entityType: 'Blog',
      entityId: blog.id,
      before: existing,
      after: blog,
    });
    return blog;
  }
}
