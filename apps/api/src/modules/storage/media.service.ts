import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { MediaType } from '@prisma/client';
import { createHash } from 'crypto';
import { createReadStream, existsSync } from 'fs';
import { PrismaService } from '../../prisma/prisma.module';
import { LocalStorageService } from './local-storage.service';
import { OBJECT_STORAGE, type ObjectStorage } from './storage.types';

@Injectable()
export class MediaService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    private readonly local: LocalStorageService,
  ) {}

  async upload(params: {
    organizationId: string;
    actorId: string;
    file: {
      originalname: string;
      mimetype: string;
      buffer: Buffer;
      size: number;
    };
  }) {
    if (!params.file?.buffer?.length) {
      throw new BadRequestException('File is required');
    }
    if (params.file.size > 25 * 1024 * 1024) {
      throw new BadRequestException('File exceeds 25MB limit');
    }

    const stored = await this.storage.putObject({
      organizationId: params.organizationId,
      originalName: params.file.originalname,
      mimeType: params.file.mimetype,
      body: params.file.buffer,
    });

    const asset = await this.prisma.mediaAsset.create({
      data: {
        organizationId: params.organizationId,
        key: stored.key,
        bucket: stored.bucket,
        url: stored.url,
        originalName: params.file.originalname,
        mimeType: stored.mimeType,
        sizeBytes: BigInt(stored.sizeBytes),
        type: this.mapType(stored.mimeType),
        checksum: createHash('sha256')
          .update(params.file.buffer)
          .digest('hex'),
        createdByUserId: params.actorId,
      },
    });
    return {
      ...asset,
      sizeBytes: Number(asset.sizeBytes),
    };
  }

  async getForOrg(organizationId: string, mediaId: string) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id: mediaId, organizationId },
    });
    if (!asset) throw new NotFoundException('Media asset not found');
    return asset;
  }

  async openStream(organizationId: string, mediaId: string) {
    const asset = await this.getForOrg(organizationId, mediaId);
    const url = await this.storage.getSignedUrl(asset.key);
    const localPath = this.local.absolutePath(asset.key);
    const stream = existsSync(localPath)
      ? createReadStream(localPath)
      : null;
    return {
      asset,
      url,
      stream,
    };
  }

  private mapType(mime: string): MediaType {
    if (mime === 'application/pdf') return MediaType.PDF;
    if (mime.startsWith('image/')) return MediaType.IMAGE;
    if (mime.startsWith('video/')) return MediaType.VIDEO;
    if (mime.startsWith('audio/')) return MediaType.AUDIO;
    return MediaType.OTHER;
  }
}
