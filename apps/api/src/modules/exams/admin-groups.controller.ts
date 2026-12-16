import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { AuditService } from '../audit/audit.service';
import { CreateGroupDto, ReorderGroupsDto, UpdateGroupDto } from './groups.dto';
import { GroupsService } from './groups.service';

type AuthUser = { id: string };

@ApiTags('admin-taxonomy')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@Controller('admin/taxonomy/groups')
export class AdminGroupsController {
  constructor(
    private readonly groups: GroupsService,
    private readonly audit: AuditService,
  ) {}

  private log(actorId: string, action: string, code: string, after?: object) {
    return this.audit.log({
      actorId,
      action,
      entityType: 'EducationGroup',
      entityId: code,
      after,
    });
  }

  @RequirePermissions('question.read')
  @Get()
  list() {
    return this.groups.list(false);
  }

  @RequirePermissions('question.update')
  @Post()
  async create(@Body() dto: CreateGroupDto, @CurrentUser() user: AuthUser) {
    const group = await this.groups.create(dto);
    await this.log(user.id, 'GROUP_CREATED', group.code, group);
    return group;
  }

  @RequirePermissions('question.update')
  @Put('order')
  async order(@Body() dto: ReorderGroupsDto, @CurrentUser() user: AuthUser) {
    await this.groups.reorder(dto.codes);
    await this.log(user.id, 'GROUPS_REORDERED', dto.codes.join(','));
    return { ok: true };
  }

  @RequirePermissions('question.update')
  @Patch(':code')
  async update(
    @Param('code') code: string,
    @Body() dto: UpdateGroupDto,
    @CurrentUser() user: AuthUser,
  ) {
    const group = await this.groups.update(code, dto);
    await this.log(user.id, 'GROUP_UPDATED', code, group);
    return group;
  }

  @RequirePermissions('question.update')
  @Delete(':code')
  async remove(@Param('code') code: string, @CurrentUser() user: AuthUser) {
    await this.groups.remove(code);
    await this.log(user.id, 'GROUP_DELETED', code);
    return { ok: true };
  }
}
