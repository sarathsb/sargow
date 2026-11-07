import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { resolve } from 'path';
import { LocalStorageService } from './local-storage.service';

describe('LocalStorageService path containment', () => {
  const root = resolve(process.cwd(), 'tmp-storage-test');
  const service = new LocalStorageService(
    new ConfigService({
      STORAGE_LOCAL_ROOT: root,
      STORAGE_BUCKET: 'bucket',
      STORAGE_PUBLIC_BASE_URL: 'http://localhost/files',
    }),
  );

  it('allows keys under org/date/uuid', () => {
    const abs = service.absolutePath(
      '11111111-1111-1111-1111-111111111111/2026-10-04/file.pdf',
    );
    expect(abs.startsWith(resolve(root, 'bucket'))).toBe(true);
  });

  it('rejects path traversal', () => {
    expect(() => service.absolutePath('../etc/passwd')).toThrow(
      BadRequestException,
    );
    expect(() => service.absolutePath('a/../../etc/passwd')).toThrow(
      BadRequestException,
    );
  });
});
