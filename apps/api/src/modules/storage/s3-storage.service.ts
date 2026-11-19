import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, createHmac, randomUUID } from 'crypto';
import type {
  ObjectStorage,
  PutObjectInput,
  StoredObject,
} from './storage.types';

/**
 * Minimal S3-compatible put via AWS Signature V4 (no SDK dependency).
 * Configure STORAGE_DRIVER=s3 plus S3_* / STORAGE_* env vars.
 * Does not invent credentials — fails closed when misconfigured.
 */
@Injectable()
export class S3StorageService implements ObjectStorage {
  private readonly logger = new Logger(S3StorageService.name);
  private readonly endpoint: string;
  private readonly region: string;
  private readonly bucket: string;
  private readonly accessKey: string;
  private readonly secretKey: string;
  private readonly publicBase: string;

  constructor(private readonly config: ConfigService) {
    this.endpoint =
      this.config.get<string>('S3_ENDPOINT') ??
      this.config.get<string>('STORAGE_S3_ENDPOINT') ??
      '';
    this.region =
      this.config.get<string>('S3_REGION') ??
      this.config.get<string>('AWS_REGION') ??
      'auto';
    this.bucket =
      this.config.get<string>('S3_BUCKET') ??
      this.config.get<string>('STORAGE_BUCKET') ??
      '';
    this.accessKey =
      this.config.get<string>('S3_ACCESS_KEY_ID') ??
      this.config.get<string>('AWS_ACCESS_KEY_ID') ??
      '';
    this.secretKey =
      this.config.get<string>('S3_SECRET_ACCESS_KEY') ??
      this.config.get<string>('AWS_SECRET_ACCESS_KEY') ??
      '';
    this.publicBase =
      this.config.get<string>('STORAGE_PUBLIC_BASE_URL') ??
      (this.endpoint && this.bucket
        ? `${this.endpoint.replace(/\/$/, '')}/${this.bucket}`
        : '');
  }

  isConfigured() {
    return Boolean(
      this.endpoint && this.bucket && this.accessKey && this.secretKey,
    );
  }

  private assertConfigured() {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException('Object storage is not configured');
    }
  }

  async putObject(input: PutObjectInput): Promise<StoredObject> {
    this.assertConfigured();
    const ext = input.originalName.includes('.')
      ? `.${input.originalName.split('.').pop()!.toLowerCase()}`
      : '';
    const key = `${input.organizationId}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}${ext}`;
    const url = new URL(
      `${this.endpoint.replace(/\/$/, '')}/${this.bucket}/${key}`,
    );
    const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const payloadHash = createHash('sha256').update(input.body).digest('hex');
    const canonicalHeaders = `host:${url.host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
    const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
    const canonicalRequest = [
      'PUT',
      url.pathname,
      '',
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join('\n');
    const credentialScope = `${dateStamp}/${this.region}/s3/aws4_request`;
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      createHash('sha256').update(canonicalRequest).digest('hex'),
    ].join('\n');
    const signingKey = this.getSignatureKey(
      this.secretKey,
      dateStamp,
      this.region,
      's3',
    );
    const signature = createHmac('sha256', signingKey)
      .update(stringToSign)
      .digest('hex');
    const authorization = `AWS4-HMAC-SHA256 Credential=${this.accessKey}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

    const res = await fetch(url, {
      method: 'PUT',
      headers: {
        Authorization: authorization,
        'Content-Type': input.mimeType,
        'x-amz-content-sha256': payloadHash,
        'x-amz-date': amzDate,
      },
      // A view over the same memory, not a second copy of the file.
      body: new Uint8Array(
        input.body.buffer as ArrayBuffer,
        input.body.byteOffset,
        input.body.byteLength,
      ),
    });
    if (!res.ok) {
      this.logger.error(`S3 put failed: ${res.status}`);
      throw new ServiceUnavailableException('Object storage upload failed');
    }

    return {
      key,
      bucket: this.bucket,
      url: `${this.publicBase.replace(/\/$/, '')}/${key}`,
      sizeBytes: input.body.byteLength,
      mimeType: input.mimeType,
    };
  }

  // eslint-disable-next-line @typescript-eslint/require-await -- async so errors stay rejections
  async getSignedUrl(key: string): Promise<string> {
    this.assertConfigured();
    // Stable public URL — prefer CDN/public bucket for Phase 8; signed GET can be added later.
    return `${this.publicBase.replace(/\/$/, '')}/${key}`;
  }

  async deleteObject(key: string): Promise<void> {
    this.assertConfigured();
    const url = new URL(
      `${this.endpoint.replace(/\/$/, '')}/${this.bucket}/${key}`,
    );
    await fetch(url, { method: 'DELETE' }).catch(() => undefined);
  }

  private getSignatureKey(
    key: string,
    dateStamp: string,
    regionName: string,
    serviceName: string,
  ) {
    const kDate = createHmac('sha256', `AWS4${key}`).update(dateStamp).digest();
    const kRegion = createHmac('sha256', kDate).update(regionName).digest();
    const kService = createHmac('sha256', kRegion).update(serviceName).digest();
    return createHmac('sha256', kService).update('aws4_request').digest();
  }
}
