import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { MaterialKind } from '@prisma/client';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { CurrentUser, Public } from '../../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { MaterialAccessService } from './material-access.service';
import { StudyMaterialsService } from './study-materials.service';

/** Keeps header-safe characters only; falls back to "material". */
function safeFileName(name: string | null) {
  const cleaned = (name ?? '')
    .replace(/[^\w.\- ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'material';
}

export class StudyMaterialListQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  examId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  examSlug?: string;

  @IsOptional()
  @IsUUID()
  subjectId?: string;

  @IsOptional()
  @IsUUID()
  topicId?: string;

  @IsOptional()
  @IsEnum(MaterialKind)
  kind?: MaterialKind;
}

@ApiTags('study-materials')
@Controller('study-materials')
export class StudyMaterialsController {
  constructor(
    private readonly materials: StudyMaterialsService,
    private readonly access: MaterialAccessService,
  ) {}

  @Public()
  @Get()
  list(@Query() query: StudyMaterialListQueryDto) {
    return this.materials.list(query);
  }

  /** Where and how the app opens this material's content (checks premium). */
  @ApiBearerAuth()
  @Get(':id/access')
  getAccess(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { id: string },
  ) {
    return this.access.access(id, user.id);
  }

  /**
   * Streams the file on the local storage driver (sendFile handles Range for
   * video seeking); redirects to a signed URL on S3. Premium PDFs are stamped
   * with the learner's watermark and sent whole. Re-checks premium.
   */
  @ApiBearerAuth()
  @Get(':id/file')
  async file(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { id: string },
    @Res() res: Response,
  ) {
    const resolved = await this.access.resolveFile(id, user.id);
    if (resolved.type === 'remote') {
      return res.redirect(302, resolved.url);
    }
    if (resolved.type === 'buffer') {
      res.type(resolved.mimeType);
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader(
        'Content-Disposition',
        `inline; filename="${safeFileName(resolved.fileName)}"`,
      );
      return res.send(resolved.bytes);
    }
    res.type(resolved.mimeType);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${safeFileName(resolved.fileName)}"`,
    );
    return res.sendFile(resolved.absolutePath);
  }

  /** Detail requires auth so premium media can be entitlement-gated. */
  @ApiBearerAuth()
  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user: { id: string }) {
    return this.materials.get(id, user.id);
  }
}
