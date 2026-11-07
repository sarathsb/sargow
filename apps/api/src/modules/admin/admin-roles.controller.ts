import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../common/decorators/auth.decorators';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { AdminUsersService } from './admin-users.service';

@ApiTags('admin-roles')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@Controller('admin')
export class AdminRolesController {
  constructor(private readonly adminUsers: AdminUsersService) {}

  @RequirePermissions('user.read')
  @Get('roles')
  listRoles() {
    return this.adminUsers.listRoles();
  }
}
