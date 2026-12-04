import { NotFoundException } from '@nestjs/common';
import { publicImageUrl, viewUrl } from './media-urls';
import { MediaService } from './media.service';

const privateStorage = {
  isPrivate: true,
  getSignedUrl: jest.fn().mockResolvedValue('https://spaces/signed'),
};
const ID = '11111111-1111-1111-1111-111111111111';
const PERMANENT = `https://api.test/api/v1/media/images/${ID}`;

describe('media links on a private bucket', () => {
  beforeEach(() => (process.env.PUBLIC_API_URL = 'https://api.test/'));
  afterEach(() => delete process.env.PUBLIC_API_URL);

  it('gives platform images a permanent API link', () => {
    expect(publicImageUrl(privateStorage, ID, 'image/png')).toBe(PERMANENT);
  });

  it('gives no permanent link to other files, or on local storage', () => {
    expect(publicImageUrl(privateStorage, ID, 'application/pdf')).toBeNull();
    expect(publicImageUrl({}, ID, 'image/png')).toBeNull();
  });

  it('keeps the permanent link of an unattached image', async () => {
    const asset = { key: 'k', url: PERMANENT };
    await expect(viewUrl(privateStorage, asset, false)).resolves.toBe(
      PERMANENT,
    );
  });

  it('signs material files and anything without a permanent link', async () => {
    const image = { key: 'k', url: PERMANENT };
    const pdf = { key: 'k', url: 'https://spaces/files/k' };
    await expect(viewUrl(privateStorage, image, true)).resolves.toBe(
      'https://spaces/signed',
    );
    await expect(viewUrl(privateStorage, pdf, false)).resolves.toBe(
      'https://spaces/signed',
    );
  });

  it('leaves local storage links alone', async () => {
    const asset = { key: 'k', url: 'http://localhost/files/k' };
    await expect(viewUrl({} as never, asset, true)).resolves.toBe(asset.url);
  });

  const service = (found: { key: string } | null) => {
    const findFirst = jest.fn().mockResolvedValue(found);
    const svc = new MediaService(
      { mediaAsset: { findFirst } } as never,
      privateStorage as never,
      {} as never,
    );
    return { svc, findFirst };
  };

  it('serves only platform images that no study material uses', async () => {
    const { svc, findFirst } = service({ key: 'k' });
    await expect(svc.publicImage(ID)).resolves.toBe('https://spaces/signed');
    expect(findFirst).toHaveBeenCalledWith({
      where: {
        id: ID,
        organizationId: null,
        mimeType: { startsWith: 'image/' },
        materialVersions: { none: {} },
      },
      select: { key: true },
    });
  });

  it('answers 404 for anything else', async () => {
    await expect(service(null).svc.publicImage(ID)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
