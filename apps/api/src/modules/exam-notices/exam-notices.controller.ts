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
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { NoticeQueryDto, SaveNoticeDto } from './exam-notices.dto';
import { ExamNoticesService } from './exam-notices.service';

@ApiTags('exam-notices')
@ApiBearerAuth()
@Controller('exam-notices')
export class ExamNoticesController {
  constructor(private readonly notices: ExamNoticesService) {}

  @Get()
  list(@CurrentUser() user: { id: string }, @Query() query: NoticeQueryDto) {
    return this.notices.upcoming(user.id, query.trackSlug);
  }

  @Post(':id/follow')
  follow(
    @CurrentUser() user: { id: string },
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.notices.follow(user.id, id);
  }

  @Delete(':id/follow')
  unfollow(
    @CurrentUser() user: { id: string },
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.notices.unfollow(user.id, id);
  }
}

@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@Controller('admin/exam-notices')
export class AdminExamNoticesController {
  constructor(private readonly notices: ExamNoticesService) {}

  @Get()
  @RequirePermissions('content.publish')
  list() {
    return this.notices.adminList();
  }

  @Post()
  @RequirePermissions('content.publish')
  create(@Body() dto: SaveNoticeDto, @CurrentUser() user: { id: string }) {
    return this.notices.create(dto, user.id);
  }

  @Patch(':id')
  @RequirePermissions('content.publish')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveNoticeDto,
    @CurrentUser() user: { id: string },
  ) {
    return this.notices.update(id, dto, user.id);
  }

  @Delete(':id')
  @RequirePermissions('content.publish')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { id: string },
  ) {
    return this.notices.remove(id, user.id);
  }
}
