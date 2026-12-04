import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { pageMeta, paginate } from '../../common/dto/pagination.dto';
import { parseSort } from '../../common/dto/list-query';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { EntitlementsService } from '../subscriptions/entitlements.service';
import { CampaignSender } from './campaign-sender';
import type {
  AdPlacementDto,
  AffiliateUpdateDto,
  BannerDto,
  CampaignDto,
  CampaignListQueryDto,
  DateRangeDto,
  SegmentDto,
  SegmentRulesDto,
  TemplateDto,
} from './dto';
import { isChild } from './segments';

type Actor = { id: string; ip?: string };
const EDITABLE = ['DRAFT', 'SCHEDULED'];

/** Segments, templates, campaigns, ad placements and affiliate reports (admin plan §4.8, §4.9). */
@Injectable()
export class EngageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly sender: CampaignSender,
    private readonly entitlements: EntitlementsService,
  ) {}

  private log(
    actor: Actor,
    action: string,
    entityType: string,
    entityId: string,
    after?: unknown,
    before?: unknown,
  ) {
    return this.audit.log({
      actorId: actor.id,
      action,
      entityType,
      entityId,
      after,
      before,
      ipAddress: actor.ip,
    });
  }

  // ── Segments ─────────────────────────────────────────────────────────────
  listSegments() {
    return this.prisma.audienceSegment.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
  }

  async previewSegment(rules: SegmentRulesDto) {
    const where = await this.sender.audienceWhere(rules);
    const [count, sample] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        select: { id: true, displayName: true, email: true },
        take: 5,
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    return { count, sample };
  }

  async createSegment(dto: SegmentDto, actor: Actor) {
    const row = await this.prisma.audienceSegment.create({
      data: {
        name: dto.name.trim(),
        rules: dto.rules as Prisma.InputJsonValue,
        createdById: actor.id,
      },
    });
    await this.log(actor, 'SEGMENT_CREATED', 'AudienceSegment', row.id, row);
    return row;
  }

  async updateSegment(id: string, dto: SegmentDto, actor: Actor) {
    const before = await this.prisma.audienceSegment.findFirst({
      where: { id, deletedAt: null },
    });
    if (!before) throw new NotFoundException('Segment not found');
    const row = await this.prisma.audienceSegment.update({
      where: { id },
      data: {
        name: dto.name.trim(),
        rules: dto.rules as Prisma.InputJsonValue,
      },
    });
    await this.log(
      actor,
      'SEGMENT_UPDATED',
      'AudienceSegment',
      id,
      row,
      before,
    );
    return row;
  }

  async deleteSegment(id: string, actor: Actor) {
    const before = await this.prisma.audienceSegment.findFirst({
      where: { id, deletedAt: null },
    });
    if (!before) throw new NotFoundException('Segment not found');
    await this.prisma.audienceSegment.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    await this.log(
      actor,
      'SEGMENT_DELETED',
      'AudienceSegment',
      id,
      undefined,
      before,
    );
    return { ok: true };
  }

  // ── Templates ────────────────────────────────────────────────────────────
  listTemplates() {
    return this.prisma.notificationTemplate.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
  }

  async saveTemplate(id: string | null, dto: TemplateDto, actor: Actor) {
    const data = {
      name: dto.name.trim(),
      title: dto.title,
      body: dto.body,
      linkUrl: dto.linkUrl ?? null,
    };
    if (!id) {
      const row = await this.prisma.notificationTemplate.create({ data });
      await this.log(
        actor,
        'TEMPLATE_CREATED',
        'NotificationTemplate',
        row.id,
        row,
      );
      return row;
    }
    const before = await this.prisma.notificationTemplate.findFirst({
      where: { id, deletedAt: null },
    });
    if (!before) throw new NotFoundException('Template not found');
    const row = await this.prisma.notificationTemplate.update({
      where: { id },
      data,
    });
    await this.log(
      actor,
      'TEMPLATE_UPDATED',
      'NotificationTemplate',
      id,
      row,
      before,
    );
    return row;
  }

  async deleteTemplate(id: string, actor: Actor) {
    const before = await this.prisma.notificationTemplate.findFirst({
      where: { id, deletedAt: null },
    });
    if (!before) throw new NotFoundException('Template not found');
    await this.prisma.notificationTemplate.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    await this.log(
      actor,
      'TEMPLATE_DELETED',
      'NotificationTemplate',
      id,
      undefined,
      before,
    );
    return { ok: true };
  }

  // ── Campaigns ────────────────────────────────────────────────────────────
  async listCampaigns(q: CampaignListQueryDto) {
    const { skip, take, page, limit } = paginate(q.page, q.limit);
    const sort = parseSort(
      q.sort,
      ['createdAt', 'scheduledAt', 'sentAt', 'name', 'reachCount'] as const,
      { field: 'createdAt', dir: 'desc' },
    );
    const where: Prisma.MarketingCampaignWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.search
        ? { name: { contains: q.search, mode: 'insensitive' } }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.marketingCampaign.findMany({
        where,
        skip,
        take,
        orderBy: { [sort.field]: sort.dir },
        include: { segment: { select: { id: true, name: true } } },
      }),
      this.prisma.marketingCampaign.count({ where }),
    ]);
    return { items, meta: pageMeta(total, page, limit) };
  }

  async getCampaign(id: string) {
    const row = await this.prisma.marketingCampaign.findUnique({
      where: { id },
      include: {
        segment: true,
        template: { select: { id: true, name: true } },
      },
    });
    if (!row) throw new NotFoundException('Campaign not found');
    return row;
  }

  private async checkRefs(dto: CampaignDto) {
    if (
      dto.segmentId &&
      !(await this.prisma.audienceSegment.findFirst({
        where: { id: dto.segmentId, deletedAt: null },
      }))
    ) {
      throw new BadRequestException('Segment not found');
    }
    if (
      dto.templateId &&
      !(await this.prisma.notificationTemplate.findFirst({
        where: { id: dto.templateId, deletedAt: null },
      }))
    ) {
      throw new BadRequestException('Template not found');
    }
  }

  private campaignData(dto: CampaignDto) {
    const channels = [...new Set(dto.channels)];
    return {
      name: dto.name.trim(),
      channels,
      channel: channels.join(','),
      segmentId: dto.segmentId ?? null,
      templateId: dto.templateId ?? null,
      content: { title: dto.title, body: dto.body },
      title: dto.title.en,
      body: dto.body.en,
      audience: dto.segmentId ? 'SEGMENT' : 'ALL',
      linkUrl: dto.linkUrl ?? null,
    };
  }

  async createCampaign(dto: CampaignDto, actor: Actor) {
    await this.checkRefs(dto);
    const row = await this.prisma.marketingCampaign.create({
      data: {
        ...this.campaignData(dto),
        status: 'DRAFT',
        createdById: actor.id,
      },
    });
    await this.log(actor, 'CAMPAIGN_CREATED', 'MarketingCampaign', row.id, row);
    return row;
  }

  async updateCampaign(id: string, dto: CampaignDto, actor: Actor) {
    const before = await this.getCampaign(id);
    if (!EDITABLE.includes(before.status))
      throw new ConflictException(
        'Only draft or scheduled campaigns can be edited',
      );
    await this.checkRefs(dto);
    const row = await this.prisma.marketingCampaign.update({
      where: { id },
      data: this.campaignData(dto),
    });
    await this.log(
      actor,
      'CAMPAIGN_UPDATED',
      'MarketingCampaign',
      id,
      row,
      before,
    );
    return row;
  }

  /** Schedules the campaign, or sends it now when no time is given. */
  async schedule(id: string, scheduledAt: string | undefined, actor: Actor) {
    const before = await this.getCampaign(id);
    if (!EDITABLE.includes(before.status))
      throw new ConflictException(
        'This campaign was already sent or cancelled',
      );
    if (!before.channels.length || !before.content)
      throw new BadRequestException(
        'Choose channels and write the message first',
      );
    const at = scheduledAt ? new Date(scheduledAt) : null;
    if (at && at.getTime() <= Date.now())
      throw new BadRequestException('Pick a time in the future');
    const claimed = await this.prisma.marketingCampaign.updateMany({
      where: { id, status: { in: EDITABLE } },
      data: at
        ? { status: 'SCHEDULED', scheduledAt: at }
        : { status: 'SENDING', scheduledAt: new Date() },
    });
    if (!claimed.count)
      throw new ConflictException(
        'This campaign changed; reload and try again',
      );
    await this.log(
      actor,
      at ? 'CAMPAIGN_SCHEDULED' : 'CAMPAIGN_SENT',
      'MarketingCampaign',
      id,
      { scheduledAt: at ?? 'now' },
    );
    // Sending now happens in the background; the list shows progress.
    if (!at) void this.sender.run(id).catch(() => undefined);
    return this.getCampaign(id);
  }

  async cancel(id: string, actor: Actor) {
    const before = await this.getCampaign(id);
    const done = await this.prisma.marketingCampaign.updateMany({
      where: { id, status: { in: ['DRAFT', 'SCHEDULED', 'SENDING'] } },
      data: { status: 'CANCELLED' },
    });
    if (!done.count)
      throw new ConflictException(
        'Only campaigns not yet sent can be cancelled',
      );
    await this.log(
      actor,
      'CAMPAIGN_CANCELLED',
      'MarketingCampaign',
      id,
      { status: 'CANCELLED' },
      { status: before.status },
    );
    return { ok: true };
  }

  async stats(id: string) {
    const c = await this.getCampaign(id);
    const rows = await this.prisma.campaignDelivery.groupBy({
      by: ['channel', 'status'],
      where: { campaignId: id },
      _count: { _all: true },
    });
    const opened = await this.prisma.campaignDelivery.groupBy({
      by: ['channel'],
      where: { campaignId: id, openedAt: { not: null } },
      _count: { _all: true },
    });
    const clicked = await this.prisma.campaignDelivery.groupBy({
      by: ['channel'],
      where: { campaignId: id, clickedAt: { not: null } },
      _count: { _all: true },
    });
    const failures = await this.prisma.campaignDelivery.groupBy({
      by: ['error'],
      where: { campaignId: id, status: { in: ['FAILED', 'SKIPPED'] } },
      _count: { _all: true },
      orderBy: { _count: { error: 'desc' } },
      take: 5,
    });
    const channels = c.channels.map((ch) => {
      const n = (status: string) =>
        rows.find((r) => r.channel === ch && r.status === status)?._count
          ._all ?? 0;
      return {
        channel: ch,
        sent: n('SENT'),
        failed: n('FAILED'),
        skipped: n('SKIPPED'),
        opened: opened.find((o) => o.channel === ch)?._count._all ?? 0,
        clicked: clicked.find((o) => o.channel === ch)?._count._all ?? 0,
      };
    });
    return {
      status: c.status,
      lastError: c.lastError,
      channels,
      failures: failures.map((f) => ({
        reason: f.error ?? 'Unknown',
        count: f._count._all,
      })),
    };
  }

  /** The learner opened or tapped a campaign (push or in-app). */
  async learnerEvent(
    userId: string,
    campaignId: string,
    type: 'opened' | 'clicked',
  ) {
    const now = new Date();
    const data =
      type === 'opened' ? { openedAt: now } : { clickedAt: now, openedAt: now };
    const res = await this.prisma.campaignDelivery.updateMany({
      where: {
        campaignId,
        userId,
        channel: { in: ['PUSH', 'IN_APP'] },
        status: 'SENT',
        ...(type === 'opened' ? { openedAt: null } : { clickedAt: null }),
      },
      data,
    });
    return { updated: res.count };
  }

  /** Email link: records the click and returns where to send the browser. */
  async emailClick(deliveryId: string) {
    const d = await this.prisma.campaignDelivery.findFirst({
      where: { id: deliveryId, channel: 'EMAIL' },
      include: { campaign: { select: { linkUrl: true } } },
    });
    if (!d?.campaign.linkUrl) throw new NotFoundException('Link not found');
    if (!d.clickedAt) {
      const now = new Date();
      await this.prisma.campaignDelivery.update({
        where: { id: d.id },
        data: { clickedAt: now, openedAt: d.openedAt ?? now },
      });
    }
    return d.campaign.linkUrl;
  }

  // ── Ads ──────────────────────────────────────────────────────────────────
  listPlacements() {
    return this.prisma.adPlacement.findMany({
      orderBy: [{ screen: 'asc' }, { key: 'asc' }],
    });
  }

  async savePlacement(id: string | null, dto: AdPlacementDto, actor: Actor) {
    const data = {
      key: dto.key,
      name: dto.name.trim(),
      screen: dto.screen.trim(),
      format: dto.format,
      androidUnitId: dto.androidUnitId,
      iosUnitId: dto.iosUnitId ?? null,
      dailyCap: dto.dailyCap ?? null,
      minIntervalSec: dto.minIntervalSec ?? null,
      isEnabled: dto.isEnabled ?? false,
    };
    try {
      if (!id) {
        const row = await this.prisma.adPlacement.create({ data });
        await this.log(
          actor,
          'AD_PLACEMENT_CREATED',
          'AdPlacement',
          row.id,
          row,
        );
        return row;
      }
      const before = await this.prisma.adPlacement.findUnique({
        where: { id },
      });
      if (!before) throw new NotFoundException('Placement not found');
      const row = await this.prisma.adPlacement.update({ where: { id }, data });
      await this.log(
        actor,
        'AD_PLACEMENT_UPDATED',
        'AdPlacement',
        id,
        row,
        before,
      );
      return row;
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      )
        throw new ConflictException('That key is already used');
      throw e;
    }
  }

  async deletePlacement(id: string, actor: Actor) {
    const before = await this.prisma.adPlacement.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Placement not found');
    await this.prisma.adPlacement.delete({ where: { id } });
    await this.log(
      actor,
      'AD_PLACEMENT_DELETED',
      'AdPlacement',
      id,
      undefined,
      before,
    );
    return { ok: true };
  }

  /**
   * What this learner may see: nothing for premium learners; under-18s or
   * learners with no birth year get child-directed, non-personalised, G-rated
   * requests (DPDP: no tracking of children).
   */
  async adsConfig(userId: string) {
    if (await this.entitlements.hasPremiumAccess(userId))
      return { enabled: false, reason: 'premium', placements: [] };
    const [pref, placements] = await Promise.all([
      this.prisma.userPreference.findUnique({
        where: { userId },
        select: { birthYear: true },
      }),
      this.prisma.adPlacement.findMany({
        where: { isEnabled: true },
        select: {
          key: true,
          screen: true,
          format: true,
          androidUnitId: true,
          iosUnitId: true,
          dailyCap: true,
          minIntervalSec: true,
        },
      }),
    ]);
    const child = isChild(pref?.birthYear);
    return {
      enabled: placements.length > 0,
      reason: placements.length ? null : 'none',
      childDirected: child,
      nonPersonalized: child,
      maxAdContentRating: child ? 'G' : 'PG',
      placements,
    };
  }

  // ── Banners ──────────────────────────────────────────────────────────────
  listBanners() {
    return this.prisma.banner.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      include: { exam: { select: { id: true, name: true } } },
    });
  }

  async saveBanner(id: string | null, dto: BannerDto, actor: Actor) {
    const date = (v?: string | null) => (v ? new Date(v) : null);
    if (
      dto.startsAt &&
      dto.endsAt &&
      new Date(dto.startsAt) >= new Date(dto.endsAt)
    )
      throw new BadRequestException('The banner must start before it ends');
    const data = {
      title: dto.title,
      imageUrl: dto.imageUrl,
      linkUrl: dto.linkUrl ?? null,
      examId: dto.examId ?? null,
      isActive: dto.isActive ?? true,
      sortOrder: dto.sortOrder ?? 0,
      startsAt: date(dto.startsAt),
      endsAt: date(dto.endsAt),
    };
    if (!id) {
      const row = await this.prisma.banner.create({ data });
      await this.log(actor, 'BANNER_CREATED', 'Banner', row.id, row);
      return row;
    }
    const before = await this.prisma.banner.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Banner not found');
    const row = await this.prisma.banner.update({ where: { id }, data });
    await this.log(actor, 'BANNER_UPDATED', 'Banner', id, row, before);
    return row;
  }

  async deleteBanner(id: string, actor: Actor) {
    const before = await this.prisma.banner.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Banner not found');
    await this.prisma.banner.delete({ where: { id } });
    await this.log(actor, 'BANNER_DELETED', 'Banner', id, undefined, before);
    return { ok: true };
  }

  // ── Affiliates ───────────────────────────────────────────────────────────
  listAffiliates() {
    return this.prisma.affiliateProduct.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async createAffiliate(dto: AffiliateUpdateDto, actor: Actor) {
    if (!dto.name || !dto.url)
      throw new BadRequestException('Name and link are required');
    const row = await this.prisma.affiliateProduct.create({
      data: {
        name: dto.name.trim(),
        url: dto.url,
        partner: dto.partner?.trim() || null,
        commissionPct: dto.commissionPct ?? 0,
        isActive: dto.isActive ?? true,
      },
    });
    await this.log(actor, 'AFFILIATE_CREATED', 'AffiliateProduct', row.id, row);
    return row;
  }

  async updateAffiliate(id: string, dto: AffiliateUpdateDto, actor: Actor) {
    const before = await this.prisma.affiliateProduct.findUnique({
      where: { id },
    });
    if (!before) throw new NotFoundException('Affiliate link not found');
    const row = await this.prisma.affiliateProduct.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        url: dto.url,
        partner:
          dto.partner === undefined ? undefined : dto.partner?.trim() || null,
        commissionPct: dto.commissionPct,
        isActive: dto.isActive,
      },
    });
    await this.log(
      actor,
      'AFFILIATE_UPDATED',
      'AffiliateProduct',
      id,
      row,
      before,
    );
    return row;
  }

  /** Clicks per India day in the range (default: last 30 days). */
  async affiliateClicks(id: string, q: DateRangeDto) {
    const aff = await this.prisma.affiliateProduct.findUnique({
      where: { id },
    });
    if (!aff) throw new NotFoundException('Affiliate link not found');
    const to = q.to ? new Date(q.to) : new Date();
    const from = q.from
      ? new Date(q.from)
      : new Date(to.getTime() - 30 * 86_400_000);
    if (from > to) throw new BadRequestException('from must be before to');
    const rows = await this.prisma.$queryRaw<
      Array<{ day: Date; clicks: bigint; users: bigint }>
    >`
      SELECT (created_at AT TIME ZONE 'Asia/Kolkata')::date AS day, COUNT(*) AS clicks, COUNT(DISTINCT user_id) AS users
      FROM affiliate_clicks
      WHERE affiliate_id = ${id}::uuid AND created_at >= ${from} AND created_at <= ${to}
      GROUP BY 1 ORDER BY 1`;
    const days = rows.map((r) => ({
      day: r.day.toISOString().slice(0, 10),
      clicks: Number(r.clicks),
      users: Number(r.users),
    }));
    return {
      affiliate: {
        id: aff.id,
        name: aff.name,
        partner: aff.partner,
        totalClicks: aff.clickCount,
        conversions: aff.conversionCount,
      },
      from: from.toISOString(),
      to: to.toISOString(),
      total: days.reduce((n, d) => n + d.clicks, 0),
      days,
    };
  }
}
