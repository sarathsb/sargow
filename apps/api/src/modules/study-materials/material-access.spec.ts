import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ContentStatus, MaterialKind } from '@prisma/client';
import { MaterialAccessService } from './material-access.service';
import { StudyMaterialsController } from './study-materials.controller';

const MAP = { nodes: [{ id: 'a', label: { en: 'Force' } }], edges: [] };

function material(over: Record<string, unknown> = {}) {
  return {
    id: 'm1',
    kind: MaterialKind.PDF,
    isPremium: false,
    status: ContentStatus.PUBLISHED,
    interactiveUrl: null,
    conceptMap: null,
    versions: [
      {
        version: 1,
        body: null,
        media: {
          key: 'platform/2026-11-15/x.pdf',
          mimeType: 'application/pdf',
          originalName: 'Force "notes".pdf',
        },
      },
    ],
    ...over,
  };
}

function setup(opts: {
  row?: ReturnType<typeof material> | null;
  premium?: boolean;
  driver?: string;
  hosts?: string;
}) {
  const findFirst = jest
    .fn()
    .mockResolvedValue(opts.row === undefined ? material() : opts.row);
  const storage = {
    getSignedUrl: jest.fn().mockResolvedValue('https://s3.example/signed'),
  };
  const local = {
    absolutePath: jest.fn((key: string) => `/data/sargow-dev/${key}`),
  };
  const entitlements = {
    hasPremiumAccess: jest.fn().mockResolvedValue(opts.premium ?? false),
  };
  const config = {
    get: jest.fn((key: string) => {
      if (key === 'STORAGE_DRIVER') return opts.driver;
      if (key === 'INTERACTIVE_ALLOWED_HOSTS') return opts.hosts;
      return undefined;
    }),
  };
  const service = new MaterialAccessService(
    { studyMaterial: { findFirst } } as never,
    storage as never,
    local as never,
    entitlements as never,
    config as never,
  );
  return { service, findFirst, storage, local, entitlements };
}

describe('MaterialAccessService', () => {
  it('only loads published, non-deleted materials', async () => {
    const { service, findFirst } = setup({});
    await service.access('m1', 'u1');
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'm1', deletedAt: null, status: ContentStatus.PUBLISHED },
      }),
    );
  });

  it('returns 404 for unpublished or deleted materials', async () => {
    const { service } = setup({ row: null });
    await expect(service.access('m1', 'u1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.resolveFile('m1', 'u1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('returns 403 for premium materials without premium', async () => {
    const { service } = setup({ row: material({ isPremium: true }) });
    await expect(service.access('m1', 'u1')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('file() rejects non-premium even with a direct call', async () => {
    const { service, local } = setup({ row: material({ isPremium: true }) });
    await expect(service.resolveFile('m1', 'u1')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(local.absolutePath).not.toHaveBeenCalled();
  });

  it('lets premium users through', async () => {
    const { service } = setup({
      row: material({ isPremium: true }),
      premium: true,
    });
    await expect(service.access('m1', 'u1')).resolves.toMatchObject({
      delivery: 'file',
    });
  });

  it('returns 404 when a file kind has no file', async () => {
    const { service } = setup({ row: material({ versions: [] }) });
    await expect(service.access('m1', 'u1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('local driver returns a relative URL that needs auth', async () => {
    const { service, storage } = setup({});
    await expect(service.access('m1', 'u1')).resolves.toEqual({
      kind: MaterialKind.PDF,
      delivery: 'file',
      url: '/study-materials/m1/file',
      requiresAuth: true,
      mimeType: 'application/pdf',
      expiresAt: null,
      fileName: 'Force "notes".pdf',
    });
    expect(storage.getSignedUrl).not.toHaveBeenCalled();
  });

  it('s3 driver returns a 15-minute signed URL', async () => {
    const { service, storage } = setup({ driver: 's3' });
    const before = Date.now();
    const res = await service.access('m1', 'u1');
    expect(storage.getSignedUrl).toHaveBeenCalledWith(
      'platform/2026-11-15/x.pdf',
      900,
    );
    expect(res).toMatchObject({
      delivery: 'file',
      url: 'https://s3.example/signed',
      requiresAuth: false,
    });
    const expires = Date.parse((res as { expiresAt: string }).expiresAt);
    expect(expires - before).toBeGreaterThanOrEqual(899_000);
    expect(expires - before).toBeLessThanOrEqual(901_000);
  });

  it('returns the interactive URL only while its host is allowed', async () => {
    const row = material({
      kind: MaterialKind.INTERACTIVE,
      interactiveUrl: 'https://www.geogebra.org/m/abc',
      versions: [],
    });
    await expect(setup({ row }).service.access('m1', 'u1')).resolves.toEqual({
      kind: 'INTERACTIVE',
      delivery: 'embed',
      url: 'https://www.geogebra.org/m/abc',
    });
    await expect(
      setup({ row, hosts: 'phet.colorado.edu' }).service.access('m1', 'u1'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns the concept map', async () => {
    const row = material({
      kind: MaterialKind.CONCEPT_MAP,
      conceptMap: MAP,
      versions: [],
    });
    await expect(setup({ row }).service.access('m1', 'u1')).resolves.toEqual({
      kind: 'CONCEPT_MAP',
      delivery: 'map',
      conceptMap: MAP,
    });
  });

  it('serves a concept map image as a file', async () => {
    const row = material({
      kind: MaterialKind.CONCEPT_MAP,
      versions: [
        {
          version: 1,
          body: null,
          media: { key: 'k.png', mimeType: 'image/png', originalName: null },
        },
      ],
    });
    await expect(
      setup({ row }).service.access('m1', 'u1'),
    ).resolves.toMatchObject({ delivery: 'file', mimeType: 'image/png' });
  });

  it('returns the note body', async () => {
    const row = material({
      kind: MaterialKind.NOTE,
      versions: [{ version: 1, body: { en: 'Newton' }, media: null }],
    });
    await expect(setup({ row }).service.access('m1', 'u1')).resolves.toEqual({
      kind: 'NOTE',
      delivery: 'text',
      body: { en: 'Newton' },
    });
  });

  it('resolveFile gives a local path on the local driver', async () => {
    const { service, local } = setup({});
    await expect(service.resolveFile('m1', 'u1')).resolves.toEqual({
      type: 'local',
      absolutePath: '/data/sargow-dev/platform/2026-11-15/x.pdf',
      mimeType: 'application/pdf',
      fileName: 'Force "notes".pdf',
    });
    expect(local.absolutePath).toHaveBeenCalledWith(
      'platform/2026-11-15/x.pdf',
    );
  });

  it('resolveFile redirects to a signed URL on s3', async () => {
    const { service } = setup({ driver: 's3' });
    await expect(service.resolveFile('m1', 'u1')).resolves.toEqual({
      type: 'remote',
      url: 'https://s3.example/signed',
    });
  });
});

describe('StudyMaterialsController file route', () => {
  function res() {
    return {
      setHeader: jest.fn(),
      sendFile: jest.fn(),
      redirect: jest.fn(),
      type: jest.fn(),
    };
  }

  it('streams local files with sendFile and a safe file name', async () => {
    const access = {
      resolveFile: jest.fn().mockResolvedValue({
        type: 'local',
        absolutePath: '/data/x.pdf',
        mimeType: 'application/pdf',
        fileName: 'Force "notes"\r\n.pdf',
      }),
    };
    const controller = new StudyMaterialsController(
      {} as never,
      access as never,
    );
    const r = res();
    await controller.file('m1', { id: 'u1' }, r as never);
    expect(r.sendFile).toHaveBeenCalledWith('/data/x.pdf');
    expect(r.type).toHaveBeenCalledWith('application/pdf');
    expect(r.setHeader).toHaveBeenCalledWith(
      'Content-Disposition',
      'inline; filename="Force notes.pdf"',
    );
  });

  it('sends stamped premium PDFs whole and uncached', async () => {
    const bytes = Buffer.from('%PDF-stamped');
    const access = {
      resolveFile: jest.fn().mockResolvedValue({
        type: 'buffer',
        bytes,
        mimeType: 'application/pdf',
        fileName: 'x.pdf',
      }),
    };
    const controller = new StudyMaterialsController(
      {} as never,
      access as never,
    );
    const r = { ...res(), send: jest.fn() };
    await controller.file('m1', { id: 'u1' }, r as never);
    expect(r.send).toHaveBeenCalledWith(bytes);
    expect(r.setHeader).toHaveBeenCalledWith(
      'Cache-Control',
      'private, no-store',
    );
    expect(r.sendFile).not.toHaveBeenCalled();
  });

  it('redirects to remote files', async () => {
    const access = {
      resolveFile: jest
        .fn()
        .mockResolvedValue({ type: 'remote', url: 'https://s3/x' }),
    };
    const controller = new StudyMaterialsController(
      {} as never,
      access as never,
    );
    const r = res();
    await controller.file('m1', { id: 'u1' }, r as never);
    expect(r.redirect).toHaveBeenCalledWith(302, 'https://s3/x');
    expect(r.sendFile).not.toHaveBeenCalled();
  });
});
