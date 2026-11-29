import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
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
  | { type: 'remote'; url: string };

/**
 * Learner access to study material files. Every call re-checks that the
 * material is published and that premium materials have premium access.
 */
@Injectable()
export class MaterialAccessService {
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
    if (this.isLocal()) {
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
