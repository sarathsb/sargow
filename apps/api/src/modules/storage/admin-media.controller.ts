import {
  Controller,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { tmpdir } from 'os';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  CurrentUser,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { MediaService, PLATFORM_MEDIA_MAX_BYTES } from './media.service';

type AuthUser = { id: string };

/** Platform-wide files for Sargow study materials (not tied to an institute). */
@ApiTags('admin-media')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@Controller('admin/media')
export class AdminMediaController {
  constructor(private readonly media: MediaService) {}

  @RequirePermissions('content.create')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post()
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(
    // Disk, not memory: large videos must not sit in RAM while they upload.
    FileInterceptor('file', {
      dest: tmpdir(),
      limits: { fileSize: PLATFORM_MEDIA_MAX_BYTES },
    }),
  )
  upload(
    @UploadedFile()
    file: {
      originalname: string;
      mimetype: string;
      size: number;
      path: string;
    },
    @CurrentUser() user: AuthUser,
  ) {
    return this.media.uploadPlatform({ actorId: user.id, file });
  }
}
