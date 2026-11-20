import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { type Caller, ContentAdminService } from './content-admin.service';
import { CONTENT_KINDS, type ContentKind } from './content-registry';
import { AppCatalogService } from './app-catalog.service';
import { AppClassesDto, ContentListQueryDto, MediaListQueryDto, TaxonomyOrderDto, TransitionDto } from './dto';
import { MediaLibraryService } from './media-library.service';

type User = { id: string; roles?: string[]; permissions?: string[] };

function kindOf(raw: string): ContentKind {
  if (!(CONTENT_KINDS as readonly string[]).includes(raw)) throw new NotFoundException('Unknown content type');
  return raw as ContentKind;
}

const caller = (u: User, req: Request): Caller => ({ ...u, ip: req.ip });

/**
 * One lifecycle for study materials, blogs and news/CA/GK:
 * list with filters, workflow actions, version history and restore,
 * plus the platform media library and taxonomy ordering.
 */
@ApiTags('admin-content')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@Controller('admin')
export class ContentAdminController {
  constructor(
    private readonly content: ContentAdminService,
    private readonly media: MediaLibraryService,
    private readonly catalog: AppCatalogService,
  ) {}

  @Get('content/:kind')
  list(@Param('kind') kind: string, @Query() q: ContentListQueryDto, @CurrentUser() u: User, @Req() req: Request) {
    return this.content.list(kindOf(kind), q, caller(u, req));
  }

  @Get('content/:kind/:id')
  get(@Param('kind') kind: string, @Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: User, @Req() req: Request) {
    return this.content.detail(kindOf(kind), id, caller(u, req));
  }

  /** Each content type has its own read/update/publish permissions (content-registry.ts); the service checks them. */
  @Post('content/:kind/:id/transition')
  transition(
    @Param('kind') kind: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransitionDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.content.transition(kindOf(kind), id, dto, caller(u, req));
  }

  @Get('content/:kind/:id/versions')
  versions(@Param('kind') kind: string, @Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: User, @Req() req: Request) {
    return this.content.versions(kindOf(kind), id, caller(u, req));
  }

  @Post('content/:kind/:id/versions/:versionId/restore')
  restore(
    @Param('kind') kind: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.content.restoreVersion(kindOf(kind), id, versionId, caller(u, req));
  }

  @RequirePermissions('content.read')
  @Get('media')
  listMedia(@Query() q: MediaListQueryDto) {
    return this.media.list(q);
  }

  @RequirePermissions('content.delete')
  @Delete('media/:id')
  deleteMedia(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: User, @Req() req: Request) {
    return this.media.remove(id, caller(u, req));
  }

  @RequirePermissions('question.update')
  @Put('taxonomy/order')
  reorder(@Body() dto: TaxonomyOrderDto, @CurrentUser() u: User, @Req() req: Request) {
    return this.media.reorderTaxonomy(dto, caller(u, req));
  }

  /** The classes the learner app knows (LKG to PG, skills) and whether each exists yet. */
  @RequirePermissions('question.read')
  @Get('taxonomy/catalog')
  appClasses(@CurrentUser() u: User, @Req() req: Request) {
    return this.catalog.status(caller(u, req));
  }

  @RequirePermissions('question.create')
  @Post('taxonomy/catalog')
  createAppClasses(@Body() dto: AppClassesDto, @CurrentUser() u: User, @Req() req: Request) {
    return this.catalog.create(dto.slugs, caller(u, req));
  }
}
