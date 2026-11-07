import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiHeader,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import {
  CurrentTenant,
  CurrentUser,
  RequireOrgPermissions,
  RequireTenant,
} from '../../common/decorators/auth.decorators';
import { TenantGuard } from '../../common/guards/tenant.guard';
import {
  assertPathOrg,
  type TenantContext,
} from '../organizations/tenant.service';
import { MediaService } from './media.service';

type AuthUser = { id: string };

@ApiTags('media')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@UseGuards(TenantGuard)
@RequireTenant()
@Controller('organizations/:orgId/media')
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @RequireOrgPermissions('material.create')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post()
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 25 * 1024 * 1024 } }),
  )
  upload(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @UploadedFile()
    file: {
      originalname: string;
      mimetype: string;
      buffer: Buffer;
      size: number;
    },
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.media.upload({
      organizationId: tenant.organizationId,
      actorId: user.id,
      file,
    });
  }

  @RequireOrgPermissions('material.read')
  @Get(':mediaId')
  async download(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('mediaId', ParseUUIDPipe) mediaId: string,
    @CurrentTenant() tenant: TenantContext,
    @Res() res: Response,
  ) {
    assertPathOrg(tenant, orgId);
    const { asset, stream, url } = await this.media.openStream(
      tenant.organizationId,
      mediaId,
    );
    if (!stream) {
      return res.redirect(url);
    }
    res.setHeader('Content-Type', asset.mimeType);
    if (asset.originalName) {
      res.setHeader(
        'Content-Disposition',
        `inline; filename="${asset.originalName}"`,
      );
    }
    stream.pipe(res);
  }
}
