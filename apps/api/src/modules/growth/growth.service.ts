import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import {
  CreateAffiliateDto,
  CreateBannerDto,
  CreateCampaignDto,
  CreateCouponDto,
  CreateReviewDto,
  CreateTicketDto,
  TicketCommentDto,
  TrackAnalyticsDto,
  UpdateCouponDto,
  UpdateTicketDto,
  UpsertFeatureFlagDto,
} from './dto/growth.dto';

@Injectable()
export class GrowthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ── Coupons ──────────────────────────────────────────────────────────────
  listCoupons() {
    return this.prisma.coupon.findMany({ orderBy: { createdAt: 'desc' } });
  }

  async createCoupon(dto: CreateCouponDto, actorId: string) {
    const coupon = await this.prisma.coupon.create({
      data: {
        code: dto.code.trim().toUpperCase(),
        description: dto.description,
        discountType: dto.discountType,
        discountValue: dto.discountValue,
        maxUses: dto.maxUses,
        startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
        endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
      },
    });
    await this.audit.log({
      actorId,
      action: 'COUPON_CREATED',
      entityType: 'Coupon',
      entityId: coupon.id,
      after: coupon,
    });
    return coupon;
  }

  async updateCoupon(id: string, dto: UpdateCouponDto, actorId: string) {
    const coupon = await this.prisma.coupon.update({
      where: { id },
      data: {
        description:
          dto.description === undefined ? undefined : dto.description,
        isActive: dto.isActive,
        maxUses: dto.maxUses === undefined ? undefined : dto.maxUses,
        endsAt:
          dto.endsAt === undefined
            ? undefined
            : dto.endsAt
              ? new Date(dto.endsAt)
              : null,
        startsAt:
          dto.startsAt === undefined
            ? undefined
            : dto.startsAt
              ? new Date(dto.startsAt)
              : null,
      },
    });
    await this.audit.log({
      actorId,
      action: 'COUPON_UPDATED',
      entityType: 'Coupon',
      entityId: coupon.id,
      after: coupon,
    });
    return coupon;
  }

  async validateCoupon(code: string) {
    const coupon = await this.loadValidCoupon(code);
    return {
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      valid: true,
      binding: false,
      note: 'Preview only — redemption occurs at checkout/payment success',
    };
  }

  /**
   * Quote a coupon against an amount inside a transaction-safe check.
   * Does not increment usedCount; redemption happens when payment succeeds.
   */
  async quoteCoupon(params: {
    code: string;
    userId: string;
    amountInPaise: number;
    planCode?: string;
  }) {
    const coupon = await this.loadValidCoupon(params.code);
    if (
      coupon.planCode &&
      params.planCode &&
      coupon.planCode !== params.planCode
    ) {
      throw new BadRequestException('Coupon not valid for this plan');
    }
    if (
      coupon.minAmountInPaise != null &&
      params.amountInPaise < coupon.minAmountInPaise
    ) {
      throw new BadRequestException('Order below coupon minimum amount');
    }
    if (coupon.maxUsesPerUser != null) {
      const used = await this.prisma.couponRedemption.count({
        where: { couponId: coupon.id, userId: params.userId },
      });
      if (used >= coupon.maxUsesPerUser) {
        throw new BadRequestException('Per-user coupon limit reached');
      }
    }

    const discountInPaise = this.computeDiscountInPaise(
      coupon.discountType,
      Number(coupon.discountValue),
      params.amountInPaise,
    );
    return {
      couponId: coupon.id,
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      discountInPaise,
      payableInPaise: Math.max(0, params.amountInPaise - discountInPaise),
      valid: true,
    };
  }

  private async loadValidCoupon(code: string) {
    const coupon = await this.prisma.coupon.findUnique({
      where: { code: code.trim().toUpperCase() },
    });
    if (!coupon || !coupon.isActive) {
      throw new NotFoundException('Coupon not found');
    }
    const now = new Date();
    if (coupon.startsAt && coupon.startsAt > now) {
      throw new BadRequestException('Coupon not started');
    }
    if (coupon.endsAt && coupon.endsAt < now) {
      throw new BadRequestException('Coupon expired');
    }
    if (coupon.maxUses != null && coupon.usedCount >= coupon.maxUses) {
      throw new BadRequestException('Coupon usage limit reached');
    }
    return coupon;
  }

  computeDiscountInPaise(
    discountType: string,
    discountValue: number,
    amountInPaise: number,
  ) {
    const type = discountType.toUpperCase();
    if (type === 'PERCENT' || type === 'PERCENTAGE') {
      return Math.min(
        amountInPaise,
        Math.floor((amountInPaise * discountValue) / 100),
      );
    }
    // FLAT amount assumed in paise if value looks large, else rupees*100
    const flat =
      discountValue >= 1000
        ? Math.floor(discountValue)
        : Math.floor(discountValue * 100);
    return Math.min(amountInPaise, flat);
  }

  // ── Campaigns ────────────────────────────────────────────────────────────
  listCampaigns() {
    return this.prisma.marketingCampaign.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async createCampaign(dto: CreateCampaignDto, actorId: string) {
    const campaign = await this.prisma.marketingCampaign.create({
      data: {
        name: dto.name.trim(),
        channel: dto.channel.trim().toUpperCase(),
        audience: dto.audience?.trim() ?? 'ALL',
        title: dto.title.trim(),
        body: dto.body.trim(),
        scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null,
        status: 'DRAFT',
      },
    });
    await this.audit.log({
      actorId,
      action: 'CAMPAIGN_CREATED',
      entityType: 'MarketingCampaign',
      entityId: campaign.id,
      after: campaign,
    });
    return campaign;
  }

  async sendCampaign(id: string, actorId: string) {
    const campaign = await this.prisma.marketingCampaign.findUnique({
      where: { id },
    });
    if (!campaign) throw new NotFoundException('Campaign not found');

    const users = await this.prisma.user.findMany({
      where: { deletedAt: null, isActive: true, isSuspended: false },
      select: { id: true },
      take: 500,
    });

    const now = new Date();
    if (users.length) {
      await this.prisma.notification.createMany({
        data: users.map((u) => ({
          userId: u.id,
          kind: 'GENERAL' as const,
          channel: 'IN_APP' as const,
          title: { en: campaign.title },
          body: { en: campaign.body },
          data: {
            type: 'MARKETING_CAMPAIGN',
            campaignId: campaign.id,
            channel: campaign.channel,
          },
          relatedEntityType: 'MarketingCampaign',
          relatedEntityId: campaign.id,
          sentAt: now,
        })),
      });
    }

    const updated = await this.prisma.marketingCampaign.update({
      where: { id },
      data: {
        status: 'SENT',
        sentAt: now,
        reachCount: users.length,
      },
    });
    await this.audit.log({
      actorId,
      action: 'CAMPAIGN_SENT',
      entityType: 'MarketingCampaign',
      entityId: id,
      after: updated,
    });
    return updated;
  }

  // ── Affiliates ───────────────────────────────────────────────────────────
  listAffiliates() {
    return this.prisma.affiliateProduct.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async createAffiliate(dto: CreateAffiliateDto, actorId: string) {
    const item = await this.prisma.affiliateProduct.create({
      data: {
        name: dto.name.trim(),
        url: dto.url.trim(),
        commissionPct: dto.commissionPct ?? 0,
      },
    });
    await this.audit.log({
      actorId,
      action: 'AFFILIATE_CREATED',
      entityType: 'AffiliateProduct',
      entityId: item.id,
      after: item,
    });
    return item;
  }

  async trackAffiliateClick(id: string, userId?: string) {
    const [item] = await this.prisma.$transaction([
      this.prisma.affiliateProduct.update({
        where: { id },
        data: { clickCount: { increment: 1 } },
      }),
      this.prisma.affiliateClick.create({
        data: { affiliateId: id, userId: userId ?? null },
      }),
    ]);
    return item;
  }

  // ── Banners / Ads ────────────────────────────────────────────────────────
  listActiveBanners() {
    const now = new Date();
    return this.prisma.banner.findMany({
      where: {
        isActive: true,
        OR: [{ startsAt: null }, { startsAt: { lte: now } }],
        AND: [{ OR: [{ endsAt: null }, { endsAt: { gte: now } }] }],
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
  }

  adminListBanners() {
    return this.prisma.banner.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async createBanner(dto: CreateBannerDto, actorId: string) {
    const banner = await this.prisma.banner.create({
      data: {
        title: dto.title,
        imageUrl: dto.imageUrl,
        linkUrl: dto.linkUrl,
        examId: dto.examId,
        isActive: dto.isActive ?? true,
        sortOrder: dto.sortOrder ?? 0,
        startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
        endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
      },
    });
    await this.audit.log({
      actorId,
      action: 'BANNER_CREATED',
      entityType: 'Banner',
      entityId: banner.id,
      after: banner,
    });
    return banner;
  }

  // ── Support tickets ──────────────────────────────────────────────────────
  listTickets() {
    return this.prisma.supportTicket.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        createdBy: { select: { id: true, displayName: true, email: true } },
        assignee: { select: { id: true, displayName: true, email: true } },
        _count: { select: { comments: true } },
      },
    });
  }

  async createTicket(dto: CreateTicketDto, actorId: string) {
    const ticket = await this.prisma.supportTicket.create({
      data: {
        subject: dto.subject.trim(),
        description: dto.description.trim(),
        priority: dto.priority?.toUpperCase() ?? 'MEDIUM',
        createdById: actorId,
      },
    });
    await this.audit.log({
      actorId,
      action: 'TICKET_CREATED',
      entityType: 'SupportTicket',
      entityId: ticket.id,
      after: ticket,
    });
    return ticket;
  }

  async updateTicket(id: string, dto: UpdateTicketDto, actorId: string) {
    const ticket = await this.prisma.supportTicket.update({
      where: { id },
      data: {
        status: dto.status?.toUpperCase(),
        priority: dto.priority?.toUpperCase(),
        assigneeId: dto.assigneeId === undefined ? undefined : dto.assigneeId,
      },
    });
    await this.audit.log({
      actorId,
      action: 'TICKET_UPDATED',
      entityType: 'SupportTicket',
      entityId: ticket.id,
      after: ticket,
    });
    return ticket;
  }

  async addTicketComment(id: string, dto: TicketCommentDto, actorId: string) {
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id },
    });
    if (!ticket) throw new NotFoundException('Ticket not found');
    return this.prisma.supportTicketComment.create({
      data: {
        ticketId: id,
        authorId: actorId,
        body: dto.body.trim(),
      },
    });
  }

  // ── Feature flags ────────────────────────────────────────────────────────
  adminListFlags() {
    return this.prisma.featureFlag.findMany({ orderBy: { key: 'asc' } });
  }

  async upsertFlag(dto: UpsertFeatureFlagDto, actorId: string) {
    const flag = await this.prisma.featureFlag.upsert({
      where: { key: dto.key },
      update: {
        description: dto.description,
        enabled: dto.enabled,
        rules: (dto.rules ?? undefined) as Prisma.InputJsonValue | undefined,
      },
      create: {
        key: dto.key,
        description: dto.description,
        enabled: dto.enabled,
        rules: (dto.rules ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
    await this.audit.log({
      actorId,
      action: 'FEATURE_FLAG_UPSERTED',
      entityType: 'FeatureFlag',
      entityId: flag.id,
      after: flag,
    });
    return flag;
  }

  // ── Audit ────────────────────────────────────────────────────────────────
  listAuditLogs(limit = 50) {
    return this.prisma.auditLog.findMany({
      take: Math.min(limit, 200),
      orderBy: { createdAt: 'desc' },
      include: {
        actor: { select: { id: true, displayName: true, email: true } },
        organization: { select: { id: true, name: true, code: true } },
      },
    });
  }

  // ── Analytics ────────────────────────────────────────────────────────────
  async track(dto: TrackAnalyticsDto, userId?: string) {
    const properties = this.sanitizeAnalyticsProperties(dto.properties);
    return this.prisma.analyticsEvent.create({
      data: {
        userId,
        eventName: dto.eventName.trim().slice(0, 120),
        properties: properties as Prisma.InputJsonValue | undefined,
        sessionId: dto.sessionId?.slice(0, 128),
      },
    });
  }

  /** Drop client-supplied identity / secret-like fields from analytics payloads. */
  sanitizeAnalyticsProperties(properties?: Record<string, unknown>) {
    if (!properties || typeof properties !== 'object') return undefined;
    const blocked = new Set([
      'userId',
      'organizationId',
      'orgId',
      'password',
      'token',
      'accessToken',
      'refreshToken',
      'otp',
      'authorization',
      'apiKey',
      'secret',
    ]);
    const out: Record<string, unknown> = {};
    let size = 0;
    for (const [key, value] of Object.entries(properties)) {
      if (blocked.has(key) || blocked.has(key.toLowerCase())) continue;
      const serialized = JSON.stringify(value);
      size += key.length + (serialized?.length ?? 0);
      if (size > 8_000) break;
      out[key] = value;
    }
    return Object.keys(out).length ? out : undefined;
  }

  async analyticsSummary() {
    const since = new Date();
    since.setDate(since.getDate() - 7);

    const [events, byDay, topEvents, activeSubs, attempts] = await Promise.all([
      this.prisma.analyticsEvent.count({
        where: { createdAt: { gte: since } },
      }),
      this.prisma.$queryRaw<Array<{ day: Date; count: bigint }>>`
        SELECT date_trunc('day', created_at) AS day, COUNT(*)::bigint AS count
        FROM analytics_events
        WHERE created_at >= ${since}
        GROUP BY 1
        ORDER BY 1 ASC
      `,
      this.prisma.analyticsEvent.groupBy({
        by: ['eventName'],
        where: { createdAt: { gte: since } },
        _count: true,
        orderBy: { _count: { eventName: 'desc' } },
        take: 10,
      }),
      this.prisma.subscription.count({
        where: { status: 'ACTIVE', endsAt: { gt: new Date() } },
      }),
      this.prisma.attempt.count({
        where: {
          createdAt: { gte: since },
          status: { in: ['SUBMITTED', 'AUTO_SUBMITTED'] },
        },
      }),
    ]);

    return {
      eventsLast7Days: events,
      attemptsLast7Days: attempts,
      activeSubscriptions: activeSubs,
      byDay: byDay.map((d) => ({
        day: d.day,
        count: Number(d.count),
      })),
      topEvents: topEvents.map((e) => ({
        eventName: e.eventName,
        count: e._count,
      })),
    };
  }

  // ── Reviews ──────────────────────────────────────────────────────────────
  async upsertReview(dto: CreateReviewDto, userId: string) {
    const review = await this.prisma.contentReview.upsert({
      where: {
        userId_entityType_entityId: {
          userId,
          entityType: dto.entityType,
          entityId: dto.entityId,
        },
      },
      update: {
        rating: dto.rating,
        comment: dto.comment,
        isHidden: false,
      },
      create: {
        userId,
        entityType: dto.entityType,
        entityId: dto.entityId,
        rating: dto.rating,
        comment: dto.comment,
      },
    });
    return review;
  }

  listReviews(entityType?: string, entityId?: string) {
    return this.prisma.contentReview.findMany({
      where: {
        isHidden: false,
        ...(entityType ? { entityType } : {}),
        ...(entityId ? { entityId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        user: { select: { id: true, displayName: true } },
      },
    });
  }

  async moderateReview(id: string, isHidden: boolean, actorId: string) {
    const review = await this.prisma.contentReview.update({
      where: { id },
      data: { isHidden },
    });
    await this.audit.log({
      actorId,
      action: isHidden ? 'REVIEW_HIDDEN' : 'REVIEW_SHOWN',
      entityType: 'ContentReview',
      entityId: id,
      after: review,
    });
    return review;
  }

  async subscriptionAnalytics() {
    const [active, plans, revenue] = await Promise.all([
      this.prisma.subscription.count({
        where: { status: 'ACTIVE', endsAt: { gt: new Date() } },
      }),
      this.prisma.subscription.groupBy({
        by: ['planId'],
        where: { status: 'ACTIVE', endsAt: { gt: new Date() } },
        _count: true,
      }),
      this.prisma.payment.aggregate({
        where: { status: 'SUCCESS', purpose: 'SUBSCRIPTION' },
        _sum: { amountInPaise: true },
        _count: true,
      }),
    ]);
    const planIds = plans.map((p) => p.planId);
    const planRows = await this.prisma.subscriptionPlan.findMany({
      where: { id: { in: planIds } },
      select: { id: true, code: true, name: true, priceInPaise: true },
    });
    const planMap = new Map(planRows.map((p) => [p.id, p]));
    return {
      activeSubscriptions: active,
      byPlan: plans.map((p) => ({
        plan: planMap.get(p.planId) ?? { id: p.planId },
        count: p._count,
      })),
      revenueInPaise: revenue._sum.amountInPaise ?? 0,
      successfulPayments: revenue._count,
    };
  }
}
