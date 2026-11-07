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
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import {
  CreatePlannerItemDto,
  PlannerListQueryDto,
  UpdatePlannerItemDto,
} from './dto/planner.dto';
import { PlannerService } from './planner.service';

type AuthUser = { id: string };

@ApiTags('planner')
@ApiBearerAuth()
@Controller('planner')
export class PlannerController {
  constructor(private readonly planner: PlannerService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: PlannerListQueryDto) {
    return this.planner.list(user.id, query);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePlannerItemDto) {
    return this.planner.create(user.id, dto);
  }

  @Patch(':id/done')
  markDone(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.planner.markDone(user.id, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePlannerItemDto,
  ) {
    return this.planner.update(user.id, id, dto);
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.planner.remove(user.id, id);
  }
}
