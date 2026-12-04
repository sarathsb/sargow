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
import { ContentStatus } from '@prisma/client';
import {
  CurrentUser,
  Public,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import {
  AdminFeedQueryDto,
  CreateFeedItemDto,
  FeedQueryDto,
  UpdateFeedItemDto,
} from './dto/feed.dto';
import { FeedService } from './feed.service';

type AuthUser = { id: string };

@ApiTags('feed')
@Controller('feed')
export class FeedController {
  constructor(private readonly feed: FeedService) {}

  @Public()
  @Get()
  list(@Query() query: FeedQueryDto) {
    return this.feed.list(query);
  }
}

@ApiTags('admin-feed')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@Controller('admin/feed')
export class AdminFeedController {
  constructor(private readonly feed: FeedService) {}

  @RequirePermissions('content.read')
  @Get()
  list(@Query() query: AdminFeedQueryDto) {
    return this.feed.adminList(query);
  }

  @RequirePermissions('content.create')
  @Post()
  create(@Body() dto: CreateFeedItemDto, @CurrentUser() user: AuthUser) {
    return this.feed.create(dto, user.id);
  }

  @RequirePermissions('content.create')
  @Post('import-pib')
  importPib(@CurrentUser() user: AuthUser) {
    return this.feed.importPib(user.id);
  }

  @RequirePermissions('content.update')
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFeedItemDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.feed.update(id, dto, user.id);
  }

  @RequirePermissions('content.publish')
  @Post(':id/publish')
  publish(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.feed.setStatus(id, ContentStatus.PUBLISHED, user.id);
  }

  @RequirePermissions('content.publish')
  @Post(':id/archive')
  archive(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.feed.setStatus(id, ContentStatus.ARCHIVED, user.id);
  }
}
