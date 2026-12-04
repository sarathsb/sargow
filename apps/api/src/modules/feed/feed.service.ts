import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ContentStatus, FeedKind, Prisma } from '@prisma/client';
import { pageMeta, paginate } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import {
  AdminFeedQueryDto,
  CreateFeedItemDto,
  FeedQueryDto,
  UpdateFeedItemDto,
} from './dto/feed.dto';
import { PIB_FEED_URL, parsePibFeed } from './pib';

@Injectable()
export class FeedService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async page(where: Prisma.FeedItemWhereInput, query: FeedQueryDto) {
    const { skip, take, page, limit } = paginate(query.page, query.limit);
    const [items, total] = await this.prisma.$transaction([
      this.prisma.feedItem.findMany({
        where,
        skip,
        take,
        orderBy: [
          { isHighlight: 'desc' },
          { publishedAt: { sort: 'desc', nulls: 'first' } },
          { createdAt: 'desc' },
        ],
      }),
      this.prisma.feedItem.count({ where }),
    ]);
    return { items, meta: pageMeta(total, page, limit) };
  }

  list(query: FeedQueryDto) {
    return this.page(
      {
        deletedAt: null,
        status: ContentStatus.PUBLISHED,
        ...(query.kind ? { kind: query.kind } : {}),
        ...(query.category ? { category: query.category } : {}),
      },
      query,
    );
  }

  adminList(query: AdminFeedQueryDto) {
    return this.page(
      {
        deletedAt: null,
        ...(query.status ? { status: query.status } : {}),
        ...(query.kind ? { kind: query.kind } : {}),
        ...(query.category ? { category: query.category } : {}),
      },
      query,
    );
  }

  /** News is shown as a short summary, so it must credit and link its source. */
  private assertNewsSource(
    kind: FeedKind,
    sourceName?: string | null,
    sourceUrl?: string | null,
  ) {
    if (kind === FeedKind.NEWS && (!sourceName || !sourceUrl)) {
      throw new BadRequestException('News needs a source name and link');
    }
  }

  async create(dto: CreateFeedItemDto, actorId: string) {
    this.assertNewsSource(dto.kind, dto.sourceName, dto.sourceUrl);
    const item = await this.prisma.feedItem.create({
      data: { ...dto, status: ContentStatus.DRAFT },
    });
    await this.audit.log({
      actorId,
      action: 'FEED_ITEM_CREATED',
      entityType: 'FeedItem',
      entityId: item.id,
      after: item,
    });
    return item;
  }

  /** New PIB headlines as drafts. Staff write the summary, then publish. */
  async importPib(actorId: string) {
    let xml: string;
    try {
      const res = await fetch(PIB_FEED_URL, {
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      xml = await res.text();
    } catch {
      throw new BadGatewayException('Could not read the PIB feed');
    }
    const found = parsePibFeed(xml);
    // Deleted ones count too: a release thrown away stays away.
    const known = await this.prisma.feedItem.findMany({
      where: { sourceUrl: { in: found.map((i) => i.url) } },
      select: { sourceUrl: true },
    });
    const seen = new Set(known.map((k) => k.sourceUrl));
    const fresh = [...new Map(found.map((i) => [i.url, i])).values()].filter(
      (i) => !seen.has(i.url),
    );
    if (!fresh.length) return { added: 0 };
    const { count } = await this.prisma.feedItem.createMany({
      data: fresh.map((i) => ({
        kind: FeedKind.CURRENT_AFFAIRS,
        category: 'NATIONAL',
        title: { en: i.title },
        sourceName: 'PIB',
        sourceUrl: i.url,
        status: ContentStatus.DRAFT,
      })),
    });
    await this.audit.log({
      actorId,
      action: 'FEED_PIB_IMPORTED',
      entityType: 'FeedItem',
      entityId: 'pib',
      after: { count, urls: fresh.map((i) => i.url) },
    });
    return { added: count };
  }

  private async requireItem(id: string) {
    const item = await this.prisma.feedItem.findFirst({
      where: { id, deletedAt: null },
    });
    if (!item) throw new NotFoundException('Feed item not found');
    return item;
  }

  async update(id: string, dto: UpdateFeedItemDto, actorId: string) {
    const before = await this.requireItem(id);
    this.assertNewsSource(
      before.kind,
      dto.sourceName ?? before.sourceName,
      dto.sourceUrl ?? before.sourceUrl,
    );
    const after = await this.prisma.feedItem.update({
      where: { id },
      data: dto,
    });
    await this.audit.log({
      actorId,
      action: 'FEED_ITEM_UPDATED',
      entityType: 'FeedItem',
      entityId: id,
      before,
      after,
    });
    return after;
  }

  async setStatus(id: string, status: ContentStatus, actorId: string) {
    const before = await this.requireItem(id);
    const after = await this.prisma.feedItem.update({
      where: { id },
      data: {
        status,
        publishedAt:
          status === ContentStatus.PUBLISHED
            ? (before.publishedAt ?? new Date())
            : before.publishedAt,
      },
    });
    await this.audit.log({
      actorId,
      action: 'FEED_ITEM_STATUS',
      entityType: 'FeedItem',
      entityId: id,
      before,
      after,
    });
    return after;
  }
}
