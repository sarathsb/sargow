import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Public } from '../../common/decorators/auth.decorators';
import { SearchQueryDto } from './dto/search-query.dto';
import { SearchService } from './search.service';
import { DoubtQueryDto } from './dto/doubt-query.dto';
import { DoubtService } from './doubt.service';

@ApiTags('search')
@ApiBearerAuth()
@Controller('search')
export class SearchController {
  constructor(
    private readonly search: SearchService,
    private readonly doubts: DoubtService,
  ) {}

  /** Mithru's doubt box: signed in only. */
  @Get('doubt')
  doubt(@Query() query: DoubtQueryDto, @CurrentUser() user: { id: string }) {
    return this.doubts.search(query.q, user.id, query.topicId);
  }

  @Public()
  @Get()
  searchContent(@Query() query: SearchQueryDto) {
    return this.search.search(query);
  }
}
