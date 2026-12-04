import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import {
  CurrentUser,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequireReauth } from '../../common/guards/reauth.guard';
import { AdminSecurityService, type Staff } from './admin-security.service';
import {
  CreateRoleDto,
  InviteStaffDto,
  UpdateRoleDto,
} from './dto/security.dto';

export const staffOf = (user: Staff, req: Request): Staff => ({
  id: user.id,
  roles: user.roles,
  permissions: user.permissions,
  ip: req.ip,
  userAgent: req.get('user-agent')?.slice(0, 300),
});

@ApiTags('admin-security')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@Controller('admin')
export class AdminSecurityController {
  constructor(private readonly security: AdminSecurityService) {}

  @RequirePermissions('role.manage')
  @Get('permissions')
  permissions() {
    return this.security.listPermissions();
  }

  @RequirePermissions('role.manage')
  @RequireReauth()
  @Post('roles')
  createRole(
    @Body() dto: CreateRoleDto,
    @CurrentUser() user: Staff,
    @Req() req: Request,
  ) {
    return this.security.createRole(dto, staffOf(user, req));
  }

  @RequirePermissions('role.manage')
  @RequireReauth()
  @Patch('roles/:id')
  updateRole(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRoleDto,
    @CurrentUser() user: Staff,
    @Req() req: Request,
  ) {
    return this.security.updateRole(id, dto, staffOf(user, req));
  }

  @RequirePermissions('role.manage')
  @RequireReauth()
  @Delete('roles/:id')
  deleteRole(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: Staff,
    @Req() req: Request,
  ) {
    return this.security.deleteRole(id, staffOf(user, req));
  }

  @RequirePermissions('user.roles')
  @RequireReauth()
  @Post('staff/invite')
  invite(
    @Body() dto: InviteStaffDto,
    @CurrentUser() user: Staff,
    @Req() req: Request,
  ) {
    return this.security.invite(dto, staffOf(user, req));
  }

  @RequirePermissions('session.manage')
  @Get('sessions')
  sessions() {
    return this.security.staffSessions();
  }

  @RequirePermissions('session.manage')
  @Delete('sessions/:id')
  revoke(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: Staff,
    @Req() req: Request,
  ) {
    return this.security.revokeSession(id, staffOf(user, req));
  }

  @RequirePermissions('user.suspend')
  @Post('users/:id/unlock')
  unlock(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: Staff,
    @Req() req: Request,
  ) {
    return this.security.unlock(id, staffOf(user, req));
  }
}
