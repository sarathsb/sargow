import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomUUID } from 'crypto';
import { mkdir, unlink, writeFile } from 'fs/promises';
import { join, normalize, resolve, sep } from 'path';
import type {
  ObjectStorage,
  PutObjectInput,
  StoredObject,
} from './storage.types';

@Injectable()
export class LocalStorageService implements ObjectStorage {
  private readonly root: string;
  private readonly bucket: string;
  private readonly publicBase: string;

  constructor(private readonly config: ConfigService) {
    this.root =
      this.config.get<string>('STORAGE_LOCAL_ROOT') ??
      join(process.cwd(), 'storage');
    this.bucket =
      this.config.get<string>('STORAGE_BUCKET') ?? 'vidhyamithru-dev';
    this.publicBase =
      this.config.get<string>('STORAGE_PUBLIC_BASE_URL') ??
      `http://localhost:${this.config.get('PORT') ?? 3000}/api/v1/storage/files`;
  }

  async putObject(input: PutObjectInput): Promise<StoredObject> {
    const ext = this.extension(input.originalName, input.mimeType);
    const key = `${input.organizationId}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}${ext}`;
    const abs = this.absolutePath(key);
    await mkdir(join(abs, '..'), { recursive: true });
    await writeFile(abs, input.body);

    return {
      key,
      bucket: this.bucket,
      url: `${this.publicBase}/${this.bucket}/${key}`,
      sizeBytes: input.body.byteLength,
      mimeType: input.mimeType,
    };
  }

  // eslint-disable-next-line @typescript-eslint/require-await -- async so errors stay rejections
  async getSignedUrl(key: string): Promise<string> {
    // Local provider returns a stable path; auth is enforced by the media API.
    this.absolutePath(key); // validates containment
    return `${this.publicBase}/${this.bucket}/${key}`;
  }

  async deleteObject(key: string): Promise<void> {
    const abs = this.absolutePath(key);
    await unlink(abs).catch(() => undefined);
  }

  absolutePath(key: string) {
    if (!key || key.includes('\0')) {
      throw new BadRequestException('Invalid storage key');
    }
    const base = resolve(this.root, this.bucket);
    const abs = resolve(base, normalize(key));
    const prefix = base.endsWith(sep) ? base : `${base}${sep}`;
    if (abs !== base && !abs.startsWith(prefix)) {
      throw new BadRequestException('Invalid storage key');
    }
    return abs;
  }

  checksum(body: Buffer) {
    return createHash('sha256').update(body).digest('hex');
  }

  private extension(name: string, mimeType: string) {
    const fromName = name.includes('.')
      ? `.${name.split('.').pop()!.toLowerCase()}`
      : '';
    if (fromName && fromName.length <= 8 && !fromName.includes('..')) {
      return fromName;
    }
    if (mimeType === 'application/pdf') return '.pdf';
    if (mimeType.startsWith('image/')) return `.${mimeType.split('/')[1]}`;
    return '';
  }
}
