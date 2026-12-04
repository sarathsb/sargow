import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import {
  CurrentUser,
  Public,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import {
  AdPlacementDto,
  AffiliateUpdateDto,
  BannerDto,
  CampaignDto,
  CampaignEventDto,
  CampaignListQueryDto,
  DateRangeDto,
  ScheduleDto,
  SegmentDto,
  SegmentPreviewDto,
  TemplateDto,
} from './dto';
import { EngageService } from './engage.service';

type User = { id: string };
const actor = (u: User, req: Request) => ({ id: u.id, ip: req.ip });

/** Staff: audience segments, templates, campaigns, ad placements, affiliate reports. */
@ApiTags('admin-engage')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@Controller('admin')
export class EngageAdminController {
  constructor(private readonly engage: EngageService) {}

  @RequirePermissions('campaign.manage')
  @Get('segments')
  segments() {
    return this.engage.listSegments();
  }

  @RequirePermissions('campaign.manage')
  @Post('segments/preview')
  preview(@Body() dto: SegmentPreviewDto) {
    return this.engage.previewSegment(dto.rules);
  }

  @RequirePermissions('campaign.manage')
  @Post('segments')
  createSegment(
    @Body() dto: SegmentDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.engage.createSegment(dto, actor(u, req));
  }

  @RequirePermissions('campaign.manage')
  @Put('segments/:id')
  updateSegment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SegmentDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.engage.updateSegment(id, dto, actor(u, req));
  }

  @RequirePermissions('campaign.manage')
  @Delete('segments/:id')
  deleteSegment(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.engage.deleteSegment(id, actor(u, req));
  }

  @RequirePermissions('campaign.manage')
  @Get('notification-templates')
  templates() {
    return this.engage.listTemplates();
  }

  @RequirePermissions('campaign.manage')
  @Post('notification-templates')
  createTemplate(
    @Body() dto: TemplateDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.engage.saveTemplate(null, dto, actor(u, req));
  }

  @RequirePermissions('campaign.manage')
  @Put('notification-templates/:id')
  updateTemplate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TemplateDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.engage.saveTemplate(id, dto, actor(u, req));
  }

  @RequirePermissions('campaign.manage')
  @Delete('notification-templates/:id')
  deleteTemplate(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.engage.deleteTemplate(id, actor(u, req));
  }

  @RequirePermissions('campaign.manage')
  @Get('campaigns')
  campaigns(@Query() q: CampaignListQueryDto) {
    return this.engage.listCampaigns(q);
  }

  @RequirePermissions('campaign.manage')
  @Get('campaigns/:id')
  campaign(@Param('id', ParseUUIDPipe) id: string) {
    return this.engage.getCampaign(id);
  }

  @RequirePermissions('campaign.manage')
  @Post('campaigns')
  createCampaign(
    @Body() dto: CampaignDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.engage.createCampaign(dto, actor(u, req));
  }

  @RequirePermissions('campaign.manage')
  @Put('campaigns/:id')
  updateCampaign(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CampaignDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.engage.updateCampaign(id, dto, actor(u, req));
  }

  /** Body `{ scheduledAt }` schedules it; an empty body sends it now. */
  @RequirePermissions('campaign.manage')
  @Post('campaigns/:id/schedule')
  schedule(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ScheduleDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.engage.schedule(id, dto.scheduledAt, actor(u, req));
  }

  @RequirePermissions('campaign.manage')
  @Post('campaigns/:id/cancel')
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.engage.cancel(id, actor(u, req));
  }

  @RequirePermissions('campaign.manage')
  @Get('campaigns/:id/stats')
  stats(@Param('id', ParseUUIDPipe) id: string) {
    return this.engage.stats(id);
  }

  @RequirePermissions('ads.manage')
  @Get('ad-placements')
  placements() {
    return this.engage.listPlacements();
  }

  @RequirePermissions('ads.manage')
  @Post('ad-placements')
  createPlacement(
    @Body() dto: AdPlacementDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.engage.savePlacement(null, dto, actor(u, req));
  }

  @RequirePermissions('ads.manage')
  @Put('ad-placements/:id')
  updatePlacement(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdPlacementDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.engage.savePlacement(id, dto, actor(u, req));
  }

  @RequirePermissions('ads.manage')
  @Delete('ad-placements/:id')
  deletePlacement(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.engage.deletePlacement(id, actor(u, req));
  }

  @RequirePermissions('banner.manage')
  @Get('banners')
  banners() {
    return this.engage.listBanners();
  }

  @RequirePermissions('banner.manage')
  @Post('banners')
  createBanner(
    @Body() dto: BannerDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.engage.saveBanner(null, dto, actor(u, req));
  }

  @RequirePermissions('banner.manage')
  @Put('banners/:id')
  updateBanner(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: BannerDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.engage.saveBanner(id, dto, actor(u, req));
  }

  @RequirePermissions('banner.manage')
  @Delete('banners/:id')
  deleteBanner(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.engage.deleteBanner(id, actor(u, req));
  }

  @RequirePermissions('affiliate.manage')
  @Get('affiliates')
  affiliates() {
    return this.engage.listAffiliates();
  }

  @RequirePermissions('affiliate.manage')
  @Post('affiliates')
  createAffiliate(
    @Body() dto: AffiliateUpdateDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.engage.createAffiliate(dto, actor(u, req));
  }

  @RequirePermissions('affiliate.manage')
  @Patch('affiliates/:id')
  updateAffiliate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AffiliateUpdateDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.engage.updateAffiliate(id, dto, actor(u, req));
  }

  @RequirePermissions('affiliate.manage')
  @Get('affiliates/:id/clicks')
  affiliateClicks(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: DateRangeDto,
  ) {
    return this.engage.affiliateClicks(id, q);
  }
}

/** Learner side: ad config, campaign open/click events, email link redirect. */
@ApiTags('engage')
@ApiBearerAuth()
@Controller()
export class EngageLearnerController {
  constructor(private readonly engage: EngageService) {}

  @Get('ads/config')
  adsConfig(@CurrentUser() u: User) {
    return this.engage.adsConfig(u.id);
  }

  @Post('campaigns/:id/events')
  event(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CampaignEventDto,
    @CurrentUser() u: User,
  ) {
    return this.engage.learnerEvent(u.id, id, dto.type);
  }

  /** Tracked link in campaign emails; redirects to the campaign link. */
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('c/:deliveryId')
  async emailClick(
    @Param('deliveryId', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    res.redirect(302, await this.engage.emailClick(id));
  }
}
