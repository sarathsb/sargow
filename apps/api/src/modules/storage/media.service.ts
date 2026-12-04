import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { MediaType } from '@prisma/client';
import { createHash, randomUUID } from 'crypto';
import { createReadStream, existsSync } from 'fs';
import { readFile, unlink } from 'fs/promises';
import { PrismaService } from '../../prisma/prisma.module';
import { publicImageUrl, viewUrl } from './media-urls';
import { LocalStorageService } from './local-storage.service';
import {
  OBJECT_STORAGE,
  type ObjectStorage,
  type StoredObject,
} from './storage.types';

/** File types admins may upload for platform-wide study materials. No SVG (can carry script). */
export const PLATFORM_MEDIA_MIME = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'video/mp4',
];
export const PLATFORM_MEDIA_MAX_BYTES = 100 * 1024 * 1024;

type UploadedFileInput = {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
};

/** Platform uploads arrive on disk (multer disk storage) or, in tests, in memory. */
type PlatformFileInput = {
  originalname: string;
  mimetype: string;
  size: number;
  path?: string;
  buffer?: Buffer;
};

@Injectable()
export class MediaService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    private readonly local: LocalStorageService,
  ) {}

  /**
   * Platform uploads can be 100 MB. Only one is read into memory and sent at
   * a time, so concurrent admin uploads can't exhaust the API's memory.
   */
  private platformQueue: Promise<unknown> = Promise.resolve();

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

    return this.saveAsset(
      stored,
      params.file,
      params.organizationId,
      params.actorId,
    );
  }

  /** Platform-wide upload (no organization), used for Sargow study materials. */
  async uploadPlatform(params: { actorId: string; file: PlatformFileInput }) {
    const { file } = params;
    try {
      if (!file?.size || (!file.path && !file.buffer?.length)) {
        throw new BadRequestException('File is required');
      }
      if (file.size > PLATFORM_MEDIA_MAX_BYTES) {
        throw new BadRequestException('File exceeds 100MB limit');
      }
      if (!PLATFORM_MEDIA_MIME.includes(file.mimetype)) {
        throw new BadRequestException(
          `File type not allowed. Use: ${PLATFORM_MEDIA_MIME.join(', ')}`,
        );
      }
      const run = this.platformQueue.then(async () => {
        const body = file.buffer ?? (await readFile(file.path!));
        const stored = await this.storage.putObject({
          // Only a key prefix here; the asset row has no organization.
          organizationId: 'platform',
          originalName: file.originalname,
          mimeType: file.mimetype,
          body,
        });
        return this.saveAsset(
          stored,
          { ...file, buffer: body },
          null,
          params.actorId,
        );
      });
      this.platformQueue = run.catch(() => undefined);
      return await run;
    } finally {
      if (file?.path) await unlink(file.path).catch(() => undefined);
    }
  }

  async getPlatformAsset(id: string) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id, organizationId: null },
    });
    if (!asset) throw new NotFoundException('Media asset not found');
    return asset;
  }

  /** Signed link for a platform image that no study material uses. */
  async publicImage(id: string) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: {
        id,
        organizationId: null,
        mimeType: { startsWith: 'image/' },
        materialVersions: { none: {} },
      },
      select: { key: true },
    });
    if (!asset) throw new NotFoundException('Image not found');
    return this.storage.getSignedUrl(asset.key, 3600);
  }

  private async saveAsset(
    stored: StoredObject,
    file: UploadedFileInput,
    organizationId: string | null,
    actorId: string,
  ) {
    const id = randomUUID();
    const imageUrl = organizationId
      ? null
      : publicImageUrl(this.storage, id, stored.mimeType);
    const asset = await this.prisma.mediaAsset.create({
      data: {
        id,
        organizationId,
        key: stored.key,
        bucket: stored.bucket,
        url: imageUrl ?? stored.url,
        originalName: file.originalname,
        mimeType: stored.mimeType,
        sizeBytes: BigInt(stored.sizeBytes),
        type: this.mapType(stored.mimeType),
        checksum: createHash('sha256').update(file.buffer).digest('hex'),
        createdByUserId: actorId,
      },
    });
    return {
      ...asset,
      url: await viewUrl(this.storage, asset, false),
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
    const stream = existsSync(localPath) ? createReadStream(localPath) : null;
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
