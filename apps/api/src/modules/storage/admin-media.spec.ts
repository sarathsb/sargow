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
