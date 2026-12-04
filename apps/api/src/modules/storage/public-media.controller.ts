import { Controller, Get, Param, ParseUUIDPipe, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../../common/decorators/auth.decorators';
import { MediaService } from './media.service';

/** Blog cover and banner images: <img> tags can't send a token. */
@ApiTags('media')
@Controller('media/images')
export class PublicMediaController {
  constructor(private readonly media: MediaService) {}

  @Public()
  @Get(':id')
  async image(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const url = await this.media.publicImage(id);
    // Helmet's same-origin default would block the website from showing it.
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.redirect(url);
  }
}
