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
  readonly isPrivate = true;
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
    const url = this.objectUrl(key);

    const res = await fetch(url, {
      method: 'PUT',
      headers: {
        ...this.signedHeaders('PUT', url, input.body),
        'Content-Type': input.mimeType,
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

  /**
   * Time-limited download link (SigV4 query signing), so the bucket can stay
   * private. Signed against the storage endpoint, not STORAGE_PUBLIC_BASE_URL.
   */
  // eslint-disable-next-line @typescript-eslint/require-await -- async so errors stay rejections
  async getSignedUrl(key: string, expiresInSeconds = 300): Promise<string> {
    this.assertConfigured();
    const url = this.objectUrl(key);
    const { amzDate, scope } = this.signingTime();
    // Appended in alphabetical order, which the signature requires.
    const query = [
      ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
      ['X-Amz-Credential', `${this.accessKey}/${scope}`],
      ['X-Amz-Date', amzDate],
      ['X-Amz-Expires', String(expiresInSeconds)],
      ['X-Amz-SignedHeaders', 'host'],
    ]
      .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
      .join('&');
    const signature = this.sign(amzDate, scope, [
      'GET',
      url.pathname,
      query,
      `host:${url.host}\n`,
      'host',
      'UNSIGNED-PAYLOAD',
    ]);
    return `${url.href}?${query}&X-Amz-Signature=${signature}`;
  }

  /** Best effort: callers have already removed their record, so failures are logged. */
  async deleteObject(key: string): Promise<void> {
    this.assertConfigured();
    const url = this.objectUrl(key);
    try {
      const res = await fetch(url, {
        method: 'DELETE',
        headers: this.signedHeaders('DELETE', url, Buffer.alloc(0)),
      });
      if (!res.ok) this.logger.error(`S3 delete failed: ${res.status} ${key}`);
    } catch {
      this.logger.error(`S3 delete failed: no response for ${key}`);
    }
  }

  private objectUrl(key: string) {
    return new URL(`${this.endpoint.replace(/\/$/, '')}/${this.bucket}/${key}`);
  }

  private signingTime() {
    const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
    const scope = `${amzDate.slice(0, 8)}/${this.region}/s3/aws4_request`;
    return { amzDate, scope };
  }

  private signedHeaders(method: 'PUT' | 'DELETE', url: URL, body: Buffer) {
    const { amzDate, scope } = this.signingTime();
    const payloadHash = createHash('sha256').update(body).digest('hex');
    const signed = 'host;x-amz-content-sha256;x-amz-date';
    const signature = this.sign(amzDate, scope, [
      method,
      url.pathname,
      '',
      `host:${url.host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`,
      signed,
      payloadHash,
    ]);
    return {
      Authorization: `AWS4-HMAC-SHA256 Credential=${this.accessKey}/${scope}, SignedHeaders=${signed}, Signature=${signature}`,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
    };
  }

  private sign(amzDate: string, scope: string, canonicalRequest: string[]) {
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      scope,
      createHash('sha256').update(canonicalRequest.join('\n')).digest('hex'),
    ].join('\n');
    const signingKey = this.getSignatureKey(
      this.secretKey,
      amzDate.slice(0, 8),
      this.region,
      's3',
    );
    return createHmac('sha256', signingKey).update(stringToSign).digest('hex');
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
