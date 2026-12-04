import { ConfigService } from '@nestjs/config';
import { S3StorageService } from './s3-storage.service';

// Credentials and expected signature are AWS's published SigV4 query-string example.
const service = (extra: Record<string, string> = {}) =>
  new S3StorageService(
    new ConfigService({
      S3_ENDPOINT: 'https://blr1.digitaloceanspaces.com',
      S3_REGION: 'us-east-1',
      S3_BUCKET: 'files',
      S3_ACCESS_KEY_ID: 'AKIAIOSFODNN7EXAMPLE',
      S3_SECRET_ACCESS_KEY: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
      ...extra,
    }),
  );

describe('S3StorageService signing', () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('presigns downloads exactly as the AWS SigV4 example does', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2013-05-24T00:00:00Z'));
    // The AWS example is virtual-hosted; here its bucket host plays the endpoint.
    const url = new URL(
      await service({
        S3_ENDPOINT: 'https://examplebucket.s3.amazonaws.com',
        S3_BUCKET: '.',
      }).getSignedUrl('test.txt', 86400),
    );
    expect(url.pathname).toBe('/test.txt');
    expect(url.searchParams.get('X-Amz-Signature')).toBe(
      'aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404',
    );
  });

  it('signs against the storage endpoint with a short default expiry', async () => {
    const url = new URL(
      await service({
        STORAGE_PUBLIC_BASE_URL: 'https://cdn.example.com',
      }).getSignedUrl('platform/2026-12-03/a.pdf'),
    );
    expect(url.origin).toBe('https://blr1.digitaloceanspaces.com');
    expect(url.pathname).toBe('/files/platform/2026-12-03/a.pdf');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('300');
    expect(url.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/);
  });

  it('sends an authorised DELETE', async () => {
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(null, { status: 204 }));
    await service().deleteObject('platform/a.pdf');
    const [url, init] = fetchMock.mock.calls[0];
    expect((url as URL).href).toBe(
      'https://blr1.digitaloceanspaces.com/files/platform/a.pdf',
    );
    expect(init?.method).toBe('DELETE');
    expect((init?.headers as Record<string, string>).Authorization).toMatch(
      /^AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE\/\d{8}\/us-east-1\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/,
    );
  });
});
