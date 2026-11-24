import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, Public } from '../../common/decorators/auth.decorators';
import { RequiresConsent } from '../../common/decorators/requires-consent.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { BlogEngagementService } from './blog-engagement.service';
import { BlogsService } from './blogs.service';
import { CreateCommentDto } from './dto/blog-engagement.dto';

type AuthUser = { id: string };

@ApiTags('blogs')
@Controller('blogs')
export class BlogsController {
  constructor(
    private readonly blogs: BlogsService,
    private readonly engagement: BlogEngagementService,
  ) {}

  @Public()
  @Get()
  list(@Query() query: PaginationQueryDto) {
    return this.blogs.list(query);
  }

  @ApiBearerAuth()
  @Get('me/likes')
  myLikes(@CurrentUser() user: AuthUser) {
    return this.engagement.myLikedBlogIds(user.id);
  }

  @ApiBearerAuth()
  @Delete('comments/:commentId')
  deleteComment(
    @Param('commentId', ParseUUIDPipe) commentId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.engagement.deleteOwnComment(commentId, user.id);
  }

  @ApiBearerAuth()
  @Get(':id/comments')
  comments(@Param('id', ParseUUIDPipe) id: string) {
    return this.engagement.listComments(id);
  }

  @ApiBearerAuth()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @RequiresConsent()
  @Post(':id/comments')
  addComment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateCommentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.engagement.addComment(id, user.id, dto.body);
  }

  @ApiBearerAuth()
  @Put(':id/like')
  like(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.engagement.like(id, user.id);
  }

  @ApiBearerAuth()
  @Delete(':id/like')
  unlike(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.engagement.unlike(id, user.id);
  }

  @Public()
  @Get(':slug')
  get(@Param('slug') slug: string) {
    return this.blogs.getBySlug(slug);
  }
}
