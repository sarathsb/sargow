import { NotFoundException } from '@nestjs/common';
import { MediaService } from './media.service';

const ORG_A = '11111111-1111-1111-1111-111111111111';
const ORG_B = '22222222-2222-2222-2222-222222222222';
const MEDIA_B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

describe('MediaService tenant isolation', () => {
  it('getForOrg does not return OrgB media under OrgA', async () => {
    const prisma = {
      mediaAsset: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
    };
    const service = new MediaService(
      prisma as never,
      { getSignedUrl: jest.fn() } as never,
      { absolutePath: jest.fn() } as never,
    );
    await expect(service.getForOrg(ORG_A, MEDIA_B)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.mediaAsset.findFirst).toHaveBeenCalledWith({
      where: { id: MEDIA_B, organizationId: ORG_A },
    });
  });

  it('upload stores object under requesting organizationId key prefix', async () => {
    const putObject = jest.fn().mockResolvedValue({
      key: `${ORG_A}/2026-10-04/uuid.pdf`,
      bucket: 'b',
      url: 'http://x',
      sizeBytes: 3,
      mimeType: 'application/pdf',
    });
    const create = jest.fn().mockResolvedValue({
      id: 'm1',
      organizationId: ORG_A,
      sizeBytes: BigInt(3),
    });
    const service = new MediaService(
      { mediaAsset: { create } } as never,
      { putObject } as never,
      { absolutePath: jest.fn() } as never,
    );
    await service.upload({
      organizationId: ORG_A,
      actorId: 'user-a',
      file: {
        originalname: 'a.pdf',
        mimetype: 'application/pdf',
        buffer: Buffer.from('pdf'),
        size: 3,
      },
    });
    expect(putObject).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: ORG_A }),
    );
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ organizationId: ORG_A }),
      }),
    );
    expect(JSON.stringify(putObject.mock.calls)).not.toContain(ORG_B);
  });

  it('rejects oversized uploads before storage write', async () => {
    const putObject = jest.fn();
    const service = new MediaService(
      { mediaAsset: { create: jest.fn() } } as never,
      { putObject } as never,
      { absolutePath: jest.fn() } as never,
    );
    await expect(
      service.upload({
        organizationId: ORG_A,
        actorId: 'user-a',
        file: {
          originalname: 'big.bin',
          mimetype: 'application/octet-stream',
          buffer: Buffer.alloc(10),
          size: 26 * 1024 * 1024,
        },
      }),
    ).rejects.toThrow(/25MB/);
    expect(putObject).not.toHaveBeenCalled();
  });
});
