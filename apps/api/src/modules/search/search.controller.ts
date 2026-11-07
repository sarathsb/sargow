import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  Public,
} from '../../common/decorators/auth.decorators';
import { SearchQueryDto } from './dto/search-query.dto';
import { SearchService } from './search.service';

@ApiTags('search')
@ApiBearerAuth()
@Controller('search')
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Public()
  @Get()
  searchContent(
    @Query() query: SearchQueryDto,
    @CurrentUser() user?: { id: string },
  ) {
    return this.search.search(query, user?.id);
  }
}
