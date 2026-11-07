import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { AdminUsersService } from './admin-users.service';
import {
  PatchAdminUserStatusDto,
  PutAdminUserRolesDto,
} from './dto/admin-users.dto';

@ApiTags('admin-users')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly adminUsers: AdminUsersService) {}

  @RequirePermissions('user.read')
  @Get()
  list(@Query() query: PaginationQueryDto) {
    return this.adminUsers.list(query);
  }

  @RequirePermissions('user.read')
  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminUsers.getById(id);
  }

  @RequirePermissions('user.suspend')
  @Patch(':id/status')
  patchStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PatchAdminUserStatusDto,
  ) {
    return this.adminUsers.patchStatus(id, dto);
  }

  @RequirePermissions('user.roles')
  @Put(':id/roles')
  setRoles(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PutAdminUserRolesDto,
  ) {
    return this.adminUsers.setRoles(id, dto);
  }
}
