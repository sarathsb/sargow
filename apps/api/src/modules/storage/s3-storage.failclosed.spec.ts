import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3StorageService } from './s3-storage.service';

describe('S3StorageService fail-closed', () => {
  it('reports not configured without credentials', () => {
    const service = new S3StorageService(new ConfigService({}));
    expect(service.isConfigured()).toBe(false);
  });

  it('refuses put/get/delete when misconfigured (no fake success)', async () => {
    const service = new S3StorageService(
      new ConfigService({
        S3_ENDPOINT: '',
        S3_BUCKET: '',
        S3_ACCESS_KEY_ID: '',
        S3_SECRET_ACCESS_KEY: '',
      }),
    );
    await expect(
      service.putObject({
        organizationId: '11111111-1111-1111-1111-111111111111',
        originalName: 'a.pdf',
        mimeType: 'application/pdf',
        body: Buffer.from('x'),
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(service.getSignedUrl('a/b')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    await expect(service.deleteObject('a/b')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
