import { existsSync, mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { MediaService, PLATFORM_MEDIA_MAX_BYTES } from './media.service';

function file(mimetype: string, size = 3) {
  return {
    originalname: 'f.bin',
    mimetype,
    buffer: Buffer.alloc(size, 1),
    size,
  };
}

function setup() {
  const putObject = jest.fn().mockResolvedValue({
    key: 'platform/2026-11-15/uuid.pdf',
    bucket: 'b',
    url: 'http://x',
    sizeBytes: 3,
    mimeType: 'application/pdf',
  });
  const create = jest
    .fn()
    .mockImplementation(({ data }: { data: Record<string, unknown> }) =>
      Promise.resolve({ id: 'm1', ...data }),
    );
  const findFirst = jest.fn().mockResolvedValue(null);
  const service = new MediaService(
    { mediaAsset: { create, findFirst } } as never,
    { putObject } as never,
    { absolutePath: jest.fn() } as never,
  );
  return { service, putObject, create, findFirst };
}

describe('MediaService platform uploads', () => {
  it('stores platform uploads with no organization', async () => {
    const { service, putObject, create } = setup();
    const asset = await service.uploadPlatform({
      actorId: 'admin-1',
      file: file('application/pdf'),
    });
    expect(putObject).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: 'platform' }),
    );
    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId: null,
        createdByUserId: 'admin-1',
      }),
    });
    expect(typeof asset.sizeBytes).toBe('number');
    expect(asset.sizeBytes).toBe(3);
  });

  it.each(['image/svg+xml', 'text/html', 'application/zip'])(
    'rejects %s',
    async (mime) => {
      const { service, putObject } = setup();
      await expect(
        service.uploadPlatform({ actorId: 'admin-1', file: file(mime) }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(putObject).not.toHaveBeenCalled();
    },
  );

  it('rejects empty files and files over 100 MB', async () => {
    const { service, putObject } = setup();
    await expect(
      service.uploadPlatform({
        actorId: 'admin-1',
        file: file('application/pdf', 0),
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    const big = {
      ...file('video/mp4', 1),
      size: PLATFORM_MEDIA_MAX_BYTES + 1,
    };
    await expect(
      service.uploadPlatform({ actorId: 'admin-1', file: big }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(putObject).not.toHaveBeenCalled();
  });

  it('getPlatformAsset never returns an organization asset', async () => {
    const { service, findFirst } = setup();
    await expect(service.getPlatformAsset('m9')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: 'm9', organizationId: null },
    });
  });
});

describe('MediaService platform uploads from disk', () => {
  function diskFile(name: string, bytes = 5) {
    const dir = mkdtempSync(join(tmpdir(), 'sargow-upload-'));
    const path = join(dir, name);
    writeFileSync(path, Buffer.alloc(bytes, 7));
    return { originalname: name, mimetype: 'video/mp4', size: bytes, path };
  }

  it('reads the temp file and deletes it afterwards', async () => {
    const { service, putObject } = setup();
    const f = diskFile('a.mp4');
    await service.uploadPlatform({ actorId: 'admin-1', file: f });
    const body = (putObject.mock.calls[0] as [{ body: Buffer }])[0].body;
    expect(body.length).toBe(5);
    expect(existsSync(f.path)).toBe(false);
  });

  it('deletes the temp file when the type is rejected', async () => {
    const { service } = setup();
    const f = { ...diskFile('a.svg'), mimetype: 'image/svg+xml' };
    await expect(
      service.uploadPlatform({ actorId: 'admin-1', file: f }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(existsSync(f.path)).toBe(false);
  });

  it('sends one upload at a time', async () => {
    const { service, putObject } = setup();
    let release!: () => void;
    let active = 0;
    let maxActive = 0;
    putObject.mockImplementation(async () => {
      active++;
      maxActive = Math.max(maxActive, active);
      await new Promise<void>((r) => (release = r));
      active--;
      return {
        key: 'platform/x.mp4',
        bucket: 'b',
        url: 'u',
        sizeBytes: 5,
        mimeType: 'video/mp4',
      };
    });
    const first = service.uploadPlatform({
      actorId: 'a',
      file: diskFile('1.mp4'),
    });
    const second = service.uploadPlatform({
      actorId: 'a',
      file: diskFile('2.mp4'),
    });
    // Disk work before each upload takes as long as it takes, so wait for the call, not for a time.
    const calls = async (n: number) => {
      while (putObject.mock.calls.length < n) {
        await new Promise((r) => setTimeout(r, 5));
      }
    };
    await calls(1);
    // Room for a second upload to slip in, if the queue were broken.
    await new Promise((r) => setTimeout(r, 20));
    expect(putObject).toHaveBeenCalledTimes(1);
    release();
    await calls(2);
    release();
    await Promise.all([first, second]);
    expect(maxActive).toBe(1);
  });
});
