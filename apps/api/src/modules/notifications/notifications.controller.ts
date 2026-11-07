import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import {
  CurrentTenant,
  CurrentUser,
  RequireOrgPermissions,
  RequireTenant,
} from '../../common/decorators/auth.decorators';
import { TenantGuard } from '../../common/guards/tenant.guard';
import {
  assertPathOrg,
  type TenantContext,
} from '../organizations/tenant.service';
import {
  CreateAnnouncementDto,
  NotificationQueryDto,
  RegisterDeviceTokenDto,
} from './dto/notifications.dto';
import { NotificationsService } from './notifications.service';
import { RemindersService } from './reminders.service';

type AuthUser = { id: string };

@ApiTags('notifications')
@ApiBearerAuth()
@Controller()
export class NotificationsController {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly reminders: RemindersService,
  ) {}

  @Post('users/me/device-tokens')
  registerDevice(
    @CurrentUser() user: AuthUser,
    @Body() dto: RegisterDeviceTokenDto,
  ) {
    return this.notifications.registerDevice(user.id, dto);
  }

  @Delete('users/me/device-tokens')
  deactivateDevice(
    @CurrentUser() user: AuthUser,
    @Query('token') token: string,
    @Body() dto?: RegisterDeviceTokenDto,
  ) {
    return this.notifications.deactivateDevice(
      user.id,
      token || dto?.token || '',
    );
  }

  @Get('users/me/notifications')
  inbox(
    @CurrentUser() user: AuthUser,
    @Query() query: NotificationQueryDto,
  ) {
    return this.notifications.listInbox(
      user.id,
      undefined,
      query.filter === 'unread',
    );
  }

  @Get('users/me/notifications/unread-count')
  unreadCount(@CurrentUser() user: AuthUser) {
    return this.notifications.unreadCount(user.id);
  }

  @Patch('users/me/notifications/:id/read')
  markRead(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.notifications.markRead(user.id, id);
  }

  @Post('users/me/notifications/read-all')
  markAllRead(@CurrentUser() user: AuthUser) {
    return this.notifications.markAllRead(user.id);
  }

  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @UseGuards(TenantGuard)
  @RequireTenant()
  @RequireOrgPermissions('announcement.read')
  @Get('organizations/:orgId/announcements')
  listAnnouncements(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    const staffLike = ['OWNER', 'ADMIN', 'TEACHER', 'STAFF'].includes(
      tenant.role,
    );
    return this.notifications.listAnnouncements(
      tenant.organizationId,
      staffLike,
    );
  }

  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @UseGuards(TenantGuard)
  @RequireTenant()
  @RequireOrgPermissions('announcement.create')
  @Post('organizations/:orgId/announcements')
  createAnnouncement(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: CreateAnnouncementDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.notifications.createAnnouncement(
      tenant.organizationId,
      dto,
      user.id,
    );
  }

  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @UseGuards(TenantGuard)
  @RequireTenant()
  @RequireOrgPermissions('announcement.publish')
  @Post('organizations/:orgId/announcements/:announcementId/publish')
  publishAnnouncement(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('announcementId', ParseUUIDPipe) announcementId: string,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.notifications.publishAnnouncement(
      tenant.organizationId,
      announcementId,
      user.id,
    );
  }

  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @UseGuards(TenantGuard)
  @RequireTenant()
  @RequireOrgPermissions('notification.send')
  @Post('organizations/:orgId/reminders/dispatch')
  dispatchReminders(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.reminders.dispatchDueReminders(tenant.organizationId);
  }

  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @UseGuards(TenantGuard)
  @RequireTenant()
  @RequireOrgPermissions('announcement.read')
  @Get('organizations/:orgId/notifications/inbox')
  orgInbox(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
    @Query() query: NotificationQueryDto,
  ) {
    assertPathOrg(tenant, orgId);
    return this.notifications.listInbox(
      user.id,
      tenant.organizationId,
      query.filter === 'unread',
    );
  }
}
