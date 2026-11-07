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
import {
  CurrentUser,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import {
  CreateStudyMaterialDto,
  UpdateStudyMaterialDto,
} from './dto/material.dto';
import { StudyMaterialsService } from './study-materials.service';

type AuthUser = { id: string };

@ApiTags('admin-study-materials')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@Controller('admin/study-materials')
export class AdminStudyMaterialsController {
  constructor(private readonly materials: StudyMaterialsService) {}

  @RequirePermissions('content.read')
  @Get()
  adminList(@Query() query: PaginationQueryDto) {
    return this.materials.adminList(query);
  }

  @RequirePermissions('content.create')
  @Post()
  create(@Body() dto: CreateStudyMaterialDto, @CurrentUser() user: AuthUser) {
    return this.materials.create(dto, user.id);
  }

  @RequirePermissions('content.update')
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStudyMaterialDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.materials.update(id, dto, user.id);
  }

  @RequirePermissions('content.publish')
  @Post(':id/publish')
  publish(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.materials.publish(id, user.id);
  }
}
