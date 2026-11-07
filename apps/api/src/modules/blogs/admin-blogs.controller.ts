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
import { BlogEngagementService } from './blog-engagement.service';
import { CommentQueryDto, ModerateCommentDto } from './dto/blog-engagement.dto';
import { CreateBlogDto, UpdateBlogDto } from './dto/blog.dto';
import { BlogsService } from './blogs.service';

type AuthUser = { id: string };

@ApiTags('admin-blogs')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@Controller('admin/blogs')
export class AdminBlogsController {
  constructor(
    private readonly blogs: BlogsService,
    private readonly engagement: BlogEngagementService,
  ) {}

  @RequirePermissions('content.read')
  @Get('comments')
  comments(@Query() query: CommentQueryDto) {
    return this.engagement.adminListComments(query.status);
  }

  @RequirePermissions('content.update')
  @Patch('comments/:commentId')
  moderateComment(
    @Param('commentId', ParseUUIDPipe) commentId: string,
    @Body() dto: ModerateCommentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.engagement.moderateComment(commentId, dto.status, user.id);
  }

  @RequirePermissions('content.read')
  @Get()
  adminList(@Query() query: PaginationQueryDto) {
    return this.blogs.adminList(query);
  }

  @RequirePermissions('content.read')
  @Get(':id')
  adminGet(@Param('id', ParseUUIDPipe) id: string) {
    return this.blogs.adminGet(id);
  }

  @RequirePermissions('content.create')
  @Post()
  create(@Body() dto: CreateBlogDto, @CurrentUser() user: AuthUser) {
    return this.blogs.create(dto, user.id);
  }

  @RequirePermissions('content.update')
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBlogDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.blogs.update(id, dto, user.id);
  }

  @RequirePermissions('content.publish')
  @Post(':id/publish')
  publish(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.blogs.publish(id, user.id);
  }
}
