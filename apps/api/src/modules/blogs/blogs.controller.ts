import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { BlogsService } from './blogs.service';

@ApiTags('blogs')
@Controller('blogs')
export class BlogsController {
  constructor(private readonly blogs: BlogsService) {}

  @Public()
  @Get()
  list(@Query() query: PaginationQueryDto) {
    return this.blogs.list(query);
  }

  @Public()
  @Get(':slug')
  get(@Param('slug') slug: string) {
    return this.blogs.getBySlug(slug);
  }
}
