import { ConfigService } from '@nestjs/config';
import { existsSync } from 'fs';
import { mkdtemp, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { LocalStorageService } from './local-storage.service';

describe('LocalStorageService roundtrip', () => {
  let root: string;
  let service: LocalStorageService;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'vm-storage-'));
    service = new LocalStorageService(
      new ConfigService({
        STORAGE_LOCAL_ROOT: root,
        STORAGE_BUCKET: 'bucket',
        STORAGE_PUBLIC_BASE_URL: 'http://localhost/files',
      }),
    );
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('uploads, resolves URL, and deletes object under org prefix', async () => {
    const orgId = '11111111-1111-1111-1111-111111111111';
    const stored = await service.putObject({
      organizationId: orgId,
      originalName: 'notes.pdf',
      mimeType: 'application/pdf',
      body: Buffer.from('%PDF-1.4'),
    });
    expect(stored.key.startsWith(`${orgId}/`)).toBe(true);
    expect(existsSync(service.absolutePath(stored.key))).toBe(true);

    const url = await service.getSignedUrl(stored.key);
    expect(url).toContain(stored.key);

    await service.deleteObject(stored.key);
    expect(existsSync(service.absolutePath(stored.key))).toBe(false);
  });

  it('rejects invalid signed-url keys (path traversal)', async () => {
    await expect(service.getSignedUrl('../secret')).rejects.toThrow(
      /Invalid storage key/,
    );
  });
});
