import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { readFile } from 'fs/promises';
import { ConfigService } from '@nestjs/config';
import { ContentStatus, MaterialKind } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { LocalStorageService } from '../storage/local-storage.service';
import { OBJECT_STORAGE, type ObjectStorage } from '../storage/storage.types';
import { EntitlementsService } from '../subscriptions/entitlements.service';
import {
  type ConceptMap,
  isAllowedInteractiveUrl,
  parseAllowedHosts,
} from './material-validation';
import {
  MAX_WATERMARK_BYTES,
  watermarkLabel,
  watermarkPdf,
} from './pdf-watermark';

const PDF_MIME = 'application/pdf';

const SIGNED_URL_SECONDS = 900;

export type MaterialAccess =
  | {
      kind: MaterialKind;
      delivery: 'file';
      url: string;
      requiresAuth: boolean;
      mimeType: string;
      expiresAt: string | null;
      fileName: string | null;
    }
  | { kind: 'INTERACTIVE'; delivery: 'embed'; url: string }
  | { kind: 'CONCEPT_MAP'; delivery: 'map'; conceptMap: ConceptMap }
  | { kind: 'NOTE'; delivery: 'text'; body: Record<string, string> };

export type ResolvedFile =
  | {
      type: 'local';
      absolutePath: string;
      mimeType: string;
      fileName: string | null;
    }
  | { type: 'remote'; url: string }
  | {
      /** A premium PDF stamped for this learner; never cache it. */
      type: 'buffer';
      bytes: Buffer;
      mimeType: string;
      fileName: string | null;
    };

/**
 * Learner access to study material files. Every call re-checks that the
 * material is published and that premium materials have premium access.
 */
@Injectable()
export class MaterialAccessService {
  private readonly logger = new Logger(MaterialAccessService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    private readonly local: LocalStorageService,
    private readonly entitlements: EntitlementsService,
    private readonly config: ConfigService,
  ) {}

  async access(materialId: string, userId: string): Promise<MaterialAccess> {
    const item = await this.load(materialId, userId);

    if (item.kind === MaterialKind.INTERACTIVE) {
      const hosts = parseAllowedHosts(
        this.config.get<string>('INTERACTIVE_ALLOWED_HOSTS'),
      );
      if (
        !item.interactiveUrl ||
        !isAllowedInteractiveUrl(item.interactiveUrl, hosts)
      ) {
        throw new NotFoundException('Activity not found');
      }
      return {
        kind: 'INTERACTIVE',
        delivery: 'embed',
        url: item.interactiveUrl,
      };
    }
    if (item.kind === MaterialKind.CONCEPT_MAP && item.conceptMap) {
      return {
        kind: 'CONCEPT_MAP',
        delivery: 'map',
        conceptMap: item.conceptMap as ConceptMap,
      };
    }
    const latest = item.versions[0];
    if (item.kind === MaterialKind.NOTE) {
      if (!latest?.body) throw new NotFoundException('Note not found');
      return {
        kind: 'NOTE',
        delivery: 'text',
        body: latest.body as Record<string, string>,
      };
    }

    const media = latest?.media;
    if (!media) throw new NotFoundException('File not found');
    // Premium PDFs are stamped per learner, so they only come through the API.
    if (this.isLocal() || needsWatermark(item.isPremium, media.mimeType)) {
      return {
        kind: item.kind,
        delivery: 'file',
        url: `/study-materials/${item.id}/file`,
        requiresAuth: true,
        mimeType: media.mimeType,
        expiresAt: null,
        fileName: media.originalName ?? null,
      };
    }
    const url = await this.storage.getSignedUrl(media.key, SIGNED_URL_SECONDS);
    return {
      kind: item.kind,
      delivery: 'file',
      url,
      requiresAuth: false,
      mimeType: media.mimeType,
      expiresAt: new Date(Date.now() + SIGNED_URL_SECONDS * 1000).toISOString(),
      fileName: media.originalName ?? null,
    };
  }

  async resolveFile(materialId: string, userId: string): Promise<ResolvedFile> {
    const item = await this.load(materialId, userId);
    const media = item.versions[0]?.media;
    if (!media) throw new NotFoundException('File not found');
    if (needsWatermark(item.isPremium, media.mimeType)) {
      return {
        type: 'buffer',
        bytes: await this.stamped(media.key, Number(media.sizeBytes), userId),
        mimeType: PDF_MIME,
        fileName: media.originalName ?? null,
      };
    }
    if (this.isLocal()) {
      return {
        type: 'local',
        absolutePath: this.local.absolutePath(media.key),
        mimeType: media.mimeType,
        fileName: media.originalName ?? null,
      };
    }
    return {
      type: 'remote',
      url: await this.storage.getSignedUrl(media.key, SIGNED_URL_SECONDS),
    };
  }

  /** Fails closed: a premium PDF that cannot be stamped is not served. */
  private async stamped(key: string, sizeBytes: number, userId: string) {
    if (sizeBytes > MAX_WATERMARK_BYTES) {
      this.logger.warn(`Premium PDF too large to watermark: ${key}`);
      throw new ServiceUnavailableException('This file cannot be opened now');
    }
    try {
      const original = await this.readObject(key);
      const out = await watermarkPdf(original, watermarkLabel(userId));
      return Buffer.from(out);
    } catch (err) {
      this.logger.error(
        `Premium PDF watermark failed for ${key}: ${(err as Error).message}`,
      );
      throw new ServiceUnavailableException('This file cannot be opened now');
    }
  }

  private async readObject(key: string): Promise<Uint8Array> {
    if (this.isLocal()) return readFile(this.local.absolutePath(key));
    const url = await this.storage.getSignedUrl(key, 60);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`storage answered ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  }

  private isLocal() {
    return (
      (this.config.get<string>('STORAGE_DRIVER') ?? 'local').toLowerCase() ===
      'local'
    );
  }

  private async load(materialId: string, userId: string) {
    const item = await this.prisma.studyMaterial.findFirst({
      where: {
        id: materialId,
        deletedAt: null,
        status: ContentStatus.PUBLISHED,
      },
      include: {
        versions: {
          orderBy: { version: 'desc' },
          take: 1,
          include: { media: true },
        },
      },
    });
    if (!item) throw new NotFoundException('Study material not found');
    if (item.isPremium && !(await this.entitlements.hasPremiumAccess(userId))) {
      throw new ForbiddenException('Premium subscription required');
    }
    return item;
  }
}

/** FR-CNT-02: premium PDFs carry the learner's watermark. */
export function needsWatermark(isPremium: boolean, mimeType: string): boolean {
  return isPremium && mimeType === PDF_MIME;
}
