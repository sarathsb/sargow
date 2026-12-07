import { ServiceUnavailableException } from '@nestjs/common';
import { ContentStatus, MaterialKind } from '@prisma/client';
import { PDFDocument } from 'pdf-lib';
import {
  MaterialAccessService,
  needsWatermark,
} from './material-access.service';
import {
  MAX_WATERMARK_BYTES,
  watermarkLabel,
  watermarkPdf,
} from './pdf-watermark';

async function samplePdf(pages = 2) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([595, 842]);
  return doc.save();
}

describe('watermarkLabel', () => {
  it('uses a short id and the date, never personal details', () => {
    expect(
      watermarkLabel(
        '1a2b3c4d-5e6f-7a8b-9c0d-112233445566',
        new Date('2026-12-07T10:00:00Z'),
      ),
    ).toBe('Sargow · 1A2B3C4D · 2026-12-07');
  });
});

describe('watermarkPdf', () => {
  it('keeps every page and adds the stamp to each', async () => {
    const original = await samplePdf(3);
    const out = await watermarkPdf(original, 'Sargow · ABCD1234 · 2026-12-07');
    const doc = await PDFDocument.load(out);
    expect(doc.getPageCount()).toBe(3);
    expect(out.length).toBeGreaterThan(original.length);
  });

  it('rejects bytes that are not a PDF', async () => {
    await expect(
      watermarkPdf(new TextEncoder().encode('not a pdf'), 'x'),
    ).rejects.toBeDefined();
  });
});

describe('needsWatermark', () => {
  it('applies to premium PDFs only', () => {
    expect(needsWatermark(true, 'application/pdf')).toBe(true);
    expect(needsWatermark(false, 'application/pdf')).toBe(false);
    expect(needsWatermark(true, 'image/png')).toBe(false);
  });
});

describe('MaterialAccessService with premium PDFs', () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  function setup(opts: { premium: boolean; sizeBytes?: number }) {
    const row = {
      id: 'm1',
      kind: MaterialKind.PDF,
      isPremium: opts.premium,
      status: ContentStatus.PUBLISHED,
      interactiveUrl: null,
      conceptMap: null,
      versions: [
        {
          version: 1,
          body: null,
          media: {
            key: 'platform/x.pdf',
            mimeType: 'application/pdf',
            originalName: 'x.pdf',
            sizeBytes: BigInt(opts.sizeBytes ?? 1000),
          },
        },
      ],
    };
    const storage = {
      getSignedUrl: jest.fn().mockResolvedValue('https://s3.example/signed'),
    };
    const service = new MaterialAccessService(
      {
        studyMaterial: { findFirst: jest.fn().mockResolvedValue(row) },
      } as never,
      storage as never,
      { absolutePath: jest.fn() } as never,
      { hasPremiumAccess: jest.fn().mockResolvedValue(true) } as never,
      {
        get: jest.fn((k: string) =>
          k === 'STORAGE_DRIVER' ? 's3' : undefined,
        ),
      } as never,
    );
    return { service, storage };
  }

  it('on s3, access points premium PDFs at the API instead of a signed link', async () => {
    const { service, storage } = setup({ premium: true });
    await expect(service.access('m1', 'u1')).resolves.toMatchObject({
      url: '/study-materials/m1/file',
      requiresAuth: true,
      expiresAt: null,
    });
    expect(storage.getSignedUrl).not.toHaveBeenCalled();
  });

  it('free PDFs keep the signed link', async () => {
    const { service } = setup({ premium: false });
    await expect(service.access('m1', 'u1')).resolves.toMatchObject({
      url: 'https://s3.example/signed',
    });
  });

  it('resolveFile returns the stamped bytes', async () => {
    const pdf = await samplePdf(1);
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      arrayBuffer: async () =>
        pdf.buffer.slice(pdf.byteOffset, pdf.byteOffset + pdf.byteLength),
    }) as never;
    const { service } = setup({ premium: true });
    const file = await service.resolveFile('m1', 'u1');
    expect(file.type).toBe('buffer');
    if (file.type !== 'buffer') return;
    expect(file.mimeType).toBe('application/pdf');
    const doc = await PDFDocument.load(file.bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(file.bytes.length).toBeGreaterThan(pdf.length);
  });

  it('never serves an unstamped copy when stamping fails', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      arrayBuffer: async () => new TextEncoder().encode('broken').buffer,
    }) as never;
    const { service } = setup({ premium: true });
    await expect(service.resolveFile('m1', 'u1')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('refuses files over the size cap without downloading them', async () => {
    global.fetch = jest.fn() as never;
    const { service } = setup({
      premium: true,
      sizeBytes: MAX_WATERMARK_BYTES + 1,
    });
    await expect(service.resolveFile('m1', 'u1')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
