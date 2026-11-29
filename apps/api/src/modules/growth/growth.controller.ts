import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  CurrentUser,
  Public,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { RequiresConsent } from '../../common/decorators/requires-consent.decorator';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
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
  ValidateCouponDto,
} from './dto/growth.dto';
import { GrowthService } from './growth.service';

type AuthUser = { id: string };

@ApiTags('growth')
@Controller()
export class GrowthController {
  constructor(private readonly growth: GrowthService) {}

  // Public / learner
  @Public()
  @Get('banners')
  banners() {
    return this.growth.listActiveBanners();
  }

  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Post('affiliates/:id/click')
  affiliateClick(@Param('id', ParseUUIDPipe) id: string) {
    return this.growth.trackAffiliateClick(id);
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('coupons/validate')
  validateCoupon(@Body() dto: ValidateCouponDto) {
    return this.growth.validateCoupon(dto.code);
  }

  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Post('analytics/events')
  track(@Body() dto: TrackAnalyticsDto) {
    return this.growth.track(dto);
  }

  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Post('analytics/events/me')
  trackAuthenticated(
    @Body() dto: TrackAnalyticsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.growth.track(dto, user.id);
  }

  @RequiresConsent()
  @Post('reviews')
  createReview(@Body() dto: CreateReviewDto, @CurrentUser() user: AuthUser) {
    return this.growth.upsertReview(dto, user.id);
  }

  @Public()
  @Get('reviews')
  listReviews(
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
  ) {
    return this.growth.listReviews(entityType, entityId);
  }

  @Post('support/tickets')
  createTicket(@Body() dto: CreateTicketDto, @CurrentUser() user: AuthUser) {
    return this.growth.createTicket(dto, user.id);
  }
}

@ApiTags('admin-growth')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@Controller('admin')
export class AdminGrowthController {
  constructor(private readonly growth: GrowthService) {}

  @RequirePermissions('coupon.manage')
  @Get('coupons')
  listCoupons() {
    return this.growth.listCoupons();
  }

  @RequirePermissions('coupon.manage')
  @Post('coupons')
  createCoupon(@Body() dto: CreateCouponDto, @CurrentUser() user: AuthUser) {
    return this.growth.createCoupon(dto, user.id);
  }

  @RequirePermissions('coupon.manage')
  @Patch('coupons/:id')
  updateCoupon(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCouponDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.growth.updateCoupon(id, dto, user.id);
  }

  @RequirePermissions('subscription.read')
  @Get('subscriptions/analytics')
  subscriptionAnalytics() {
    return this.growth.subscriptionAnalytics();
  }

  @RequirePermissions('campaign.manage')
  @Get('campaigns')
  listCampaigns() {
    return this.growth.listCampaigns();
  }

  @RequirePermissions('campaign.manage')
  @Post('campaigns')
  createCampaign(
    @Body() dto: CreateCampaignDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.growth.createCampaign(dto, user.id);
  }

  @RequirePermissions('campaign.manage')
  @Post('campaigns/:id/send')
  sendCampaign(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.growth.sendCampaign(id, user.id);
  }

  @RequirePermissions('affiliate.manage')
  @Get('affiliates')
  listAffiliates() {
    return this.growth.listAffiliates();
  }

  @RequirePermissions('affiliate.manage')
  @Post('affiliates')
  createAffiliate(
    @Body() dto: CreateAffiliateDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.growth.createAffiliate(dto, user.id);
  }

  @RequirePermissions('banner.manage')
  @Get('banners')
  adminBanners() {
    return this.growth.adminListBanners();
  }

  @RequirePermissions('banner.manage')
  @Post('banners')
  createBanner(@Body() dto: CreateBannerDto, @CurrentUser() user: AuthUser) {
    return this.growth.createBanner(dto, user.id);
  }

  @RequirePermissions('ticket.manage')
  @Get('support/tickets')
  listTickets() {
    return this.growth.listTickets();
  }

  @RequirePermissions('ticket.manage')
  @Patch('support/tickets/:id')
  updateTicket(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTicketDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.growth.updateTicket(id, dto, user.id);
  }

  @RequirePermissions('ticket.manage')
  @Post('support/tickets/:id/comments')
  commentTicket(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TicketCommentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.growth.addTicketComment(id, dto, user.id);
  }

  @RequirePermissions('featureFlag.manage')
  @Get('feature-flags')
  listFlags() {
    return this.growth.adminListFlags();
  }

  @RequirePermissions('featureFlag.manage')
  @Post('feature-flags')
  upsertFlag(@Body() dto: UpsertFeatureFlagDto, @CurrentUser() user: AuthUser) {
    return this.growth.upsertFlag(dto, user.id);
  }

  @RequirePermissions('audit.read')
  @Get('audit-logs')
  auditLogs(@Query('limit') limit?: string) {
    return this.growth.listAuditLogs(limit ? Number(limit) : 50);
  }

  @RequirePermissions('analytics.read')
  @Get('analytics/summary')
  analyticsSummary() {
    return this.growth.analyticsSummary();
  }

  @RequirePermissions('review.moderate')
  @Get('reviews')
  adminReviews(
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
  ) {
    return this.growth.listReviews(entityType, entityId);
  }

  @RequirePermissions('review.moderate')
  @Patch('reviews/:id/hide')
  hideReview(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.growth.moderateReview(id, true, user.id);
  }
}
