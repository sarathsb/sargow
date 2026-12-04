import {
  Body,
  ForbiddenException,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { AdminSavedViewsService } from './admin-saved-views.service';
import { AdminSearchService } from './admin-search.service';
import {
  AdminSearchQueryDto,
  CreateSavedViewDto,
  SavedViewsQueryDto,
  UpdateSavedViewDto,
} from './dto/admin-saved-views.dto';

type Caller = { id: string; roles?: string[]; permissions?: string[] };

/** Staff only: learners (USER / PREMIUM_USER roles alone) get 403. */
function staff(user: Caller): Caller {
  if (!user.roles?.some((r) => r !== 'USER' && r !== 'PREMIUM_USER')) {
    throw new ForbiddenException('Staff only');
  }
  return user;
}

/**
 * Per-staff workspace helpers: global search (results limited to what the
 * caller may read) and saved table views (each user sees only their own).
 */
@ApiTags('admin-workspace')
@ApiBearerAuth()
@Controller('admin')
export class AdminWorkspaceController {
  constructor(
    private readonly searchService: AdminSearchService,
    private readonly views: AdminSavedViewsService,
  ) {}

  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Get('search')
  search(@Query() q: AdminSearchQueryDto, @CurrentUser() caller: Caller) {
    return this.searchService.search(q.q, staff(caller));
  }

  @Get('saved-views')
  listViews(@Query() q: SavedViewsQueryDto, @CurrentUser() caller: Caller) {
    return this.views.list(staff(caller).id, q.tableKey);
  }

  @Post('saved-views')
  createView(@Body() dto: CreateSavedViewDto, @CurrentUser() caller: Caller) {
    return this.views.create(staff(caller).id, dto);
  }

  @Patch('saved-views/:id')
  updateView(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSavedViewDto,
    @CurrentUser() caller: Caller,
  ) {
    return this.views.update(staff(caller).id, id, dto);
  }

  @Delete('saved-views/:id')
  deleteView(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() caller: Caller,
  ) {
    return this.views.remove(staff(caller).id, id);
  }
}
