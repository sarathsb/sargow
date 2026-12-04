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
import {
  AddCardsDto,
  CardQueryDto,
  DeckQueryDto,
  PublishCardDto,
  ReviewCardDto,
} from './revision.dto';
import { RevisionService } from './revision.service';

@ApiTags('revision')
@ApiBearerAuth()
@Controller('revision-cards')
export class RevisionController {
  constructor(private readonly revision: RevisionService) {}

  @Get('decks')
  decks(@Query() q: DeckQueryDto) {
    return this.revision.decks(q.trackSlug, q.kind);
  }

  @Get('due')
  due(@CurrentUser() user: { id: string }) {
    return this.revision.due(user.id);
  }

  @Get()
  cards(@Query() q: CardQueryDto, @CurrentUser() user: { id: string }) {
    return this.revision.cards(q.topicId, q.kind, user.id);
  }

  @Post(':id/review')
  review(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewCardDto,
    @CurrentUser() user: { id: string },
  ) {
    return this.revision.review(user.id, id, dto.known);
  }
}

@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@Controller('admin/revision-cards')
export class AdminRevisionController {
  constructor(private readonly revision: RevisionService) {}

  @Get()
  @RequirePermissions('content.publish')
  list(@Query() q: CardQueryDto) {
    return this.revision.adminList(q.topicId, q.kind);
  }

  @Post()
  @RequirePermissions('content.publish')
  add(@Body() dto: AddCardsDto, @CurrentUser() user: { id: string }) {
    return this.revision.add(dto, user.id);
  }

  @Patch(':id')
  @RequirePermissions('content.publish')
  publish(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PublishCardDto,
    @CurrentUser() user: { id: string },
  ) {
    return this.revision.setPublished(id, dto.published, user.id);
  }

  @Delete(':id')
  @RequirePermissions('content.publish')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { id: string },
  ) {
    return this.revision.remove(id, user.id);
  }
}
