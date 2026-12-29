import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ContentStatus, MaterialKind } from '@prisma/client';
import { StudyMaterialsService } from './study-materials.service';

type Tx = {
  studyMaterial: { create: jest.Mock; update: jest.Mock };
  materialVersion: { create: jest.Mock };
};

function setup(opts: {
  asset?: { id: string; mimeType: string } | Error;
  existing?: Record<string, unknown> | null;
  latestVersion?: Record<string, unknown> | null;
}) {
  const tx: Tx = {
    studyMaterial: {
      create: jest
        .fn()
        .mockImplementation(({ data }: { data: object }) =>
          Promise.resolve({ id: 'sm1', ...data }),
        ),
      update: jest
        .fn()
        .mockImplementation(({ data }: { data: object }) =>
          Promise.resolve({ id: 'sm1', ...data }),
        ),
    },
    materialVersion: { create: jest.fn().mockResolvedValue({}) },
  };
  const prisma = {
    $transaction: jest.fn((fn: (t: Tx) => unknown) => fn(tx)),
    studyMaterial: {
      findFirst: jest.fn().mockResolvedValue(opts.existing ?? null),
    },
    materialVersion: {
      findFirst: jest.fn().mockResolvedValue(opts.latestVersion ?? null),
    },
  };
  const media = {
    getPlatformAsset: jest.fn((id: string) => {
      if (opts.asset instanceof Error) return Promise.reject(opts.asset);
      return Promise.resolve(opts.asset ?? { id, mimeType: 'application/pdf' });
    }),
  };
  const config = { get: jest.fn().mockReturnValue(undefined) };
  const service = new StudyMaterialsService(
    prisma as never,
    { log: jest.fn() } as never,
    { hasPremiumAccess: jest.fn() } as never,
    media as never,
    config as never,
  );
  return { service, tx, prisma, media };
}

const base = { slug: 'force-notes', title: { en: 'Force' } };

describe('StudyMaterialsService kinds', () => {
  it('derives kind from legacy materialType when kind is missing', async () => {
    const { service, tx } = setup({});
    await service.create(
      { ...base, materialType: 'NOTES', body: { en: 'Newton' } },
      'admin',
    );
    expect(tx.studyMaterial.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        kind: MaterialKind.NOTE,
        materialType: 'NOTES',
      }),
    });
  });

  it('writes kind into materialType for older app builds', async () => {
    const { service, tx } = setup({
      asset: { id: 'a1', mimeType: 'video/mp4' },
    });
    await service.create(
      { ...base, kind: MaterialKind.VIDEO, mediaId: 'a1' },
      'admin',
    );
    expect(tx.studyMaterial.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ kind: 'VIDEO', materialType: 'VIDEO' }),
    });
  });

  it('rejects a VIDEO without an mp4', async () => {
    const { service, tx } = setup({
      asset: { id: 'a1', mimeType: 'application/pdf' },
    });
    await expect(
      service.create(
        { ...base, kind: MaterialKind.VIDEO, mediaId: 'a1' },
        'admin',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.studyMaterial.create).not.toHaveBeenCalled();
  });

  it('rejects media that belongs to an organization', async () => {
    const { service, tx } = setup({
      asset: new NotFoundException('Media asset not found'),
    });
    await expect(
      service.create(
        { ...base, kind: MaterialKind.PDF, mediaId: 'org-a1' },
        'admin',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(tx.studyMaterial.create).not.toHaveBeenCalled();
  });

  it('rejects an interactive URL on a host that is not allowed', async () => {
    const { service } = setup({});
    await expect(
      service.create(
        {
          ...base,
          kind: MaterialKind.INTERACTIVE,
          interactiveUrl: 'https://evil.com/x',
        },
        'admin',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('creates a new version when the file is replaced', async () => {
    const { service, tx } = setup({
      asset: { id: 'a2', mimeType: 'application/pdf' },
      existing: {
        id: 'sm1',
        kind: MaterialKind.PDF,
        currentVersion: 2,
        status: ContentStatus.DRAFT,
      },
      latestVersion: {
        version: 2,
        mediaId: 'a1',
        media: { mimeType: 'application/pdf' },
      },
    });
    await service.update(
      'sm1',
      { mediaId: 'a2', changeNote: 'Fix typo' },
      'admin',
    );
    expect(tx.materialVersion.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        materialId: 'sm1',
        version: 3,
        mediaId: 'a2',
        changeNote: 'Fix typo',
      }),
    });
    expect(tx.studyMaterial.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ currentVersion: 3 }),
      }),
    );
  });

  it('does not create a version for metadata-only edits', async () => {
    const { service, tx } = setup({
      existing: { id: 'sm1', kind: MaterialKind.PDF, currentVersion: 2 },
      latestVersion: { version: 2, media: { mimeType: 'application/pdf' } },
    });
    await service.update('sm1', { isPremium: true }, 'admin');
    expect(tx.materialVersion.create).not.toHaveBeenCalled();
  });

  it('re-validates the merged material on update', async () => {
    const { service, tx } = setup({
      existing: { id: 'sm1', kind: MaterialKind.VIDEO, currentVersion: 1 },
      latestVersion: { version: 1, media: { mimeType: 'video/mp4' } },
    });
    await expect(
      service.update('sm1', { kind: MaterialKind.PDF }, 'admin'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.studyMaterial.update).not.toHaveBeenCalled();
  });
});

describe('StudyMaterialsService question papers', () => {
  const paper = {
    ...base,
    kind: MaterialKind.QUESTION_PAPER,
    mediaId: 'a1',
    examId: 'e1',
    paperType: 'PREVIOUS',
    paperYear: 2025,
  };

  it('saves a paper with no subject or chapter', async () => {
    const { service, tx } = setup({});
    await service.create(paper, 'admin');
    expect(tx.studyMaterial.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        kind: 'QUESTION_PAPER',
        examId: 'e1',
        paperType: 'PREVIOUS',
        paperYear: 2025,
        topicId: null,
      }),
    });
  });

  it.each([
    { examId: undefined },
    { paperYear: undefined },
    { paperType: undefined },
  ])('rejects a paper missing %j', async (missing) => {
    const { service, tx } = setup({});
    await expect(
      service.create({ ...paper, ...missing }, 'admin'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.studyMaterial.create).not.toHaveBeenCalled();
  });

  it('never puts a paper in a chapter', async () => {
    const { service, tx } = setup({});
    await service.create({ ...paper, topicId: 't1' }, 'admin');
    expect(tx.studyMaterial.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ topicId: null }),
    });
  });

  it('refuses to clear the year of a saved paper', async () => {
    const { service, tx } = setup({
      existing: { id: 'sm1', ...paper, currentVersion: 1 },
      latestVersion: { version: 1, media: { mimeType: 'application/pdf' } },
    });
    await expect(
      service.update('sm1', { paperYear: null }, 'admin'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.studyMaterial.update).not.toHaveBeenCalled();
  });

  it('drops the paper details when the type changes', async () => {
    const { service, tx } = setup({
      existing: { id: 'sm1', ...paper, currentVersion: 1 },
      latestVersion: { version: 1, media: { mimeType: 'application/pdf' } },
    });
    await service.update('sm1', { kind: MaterialKind.PDF }, 'admin');
    expect(tx.studyMaterial.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ paperType: null, paperYear: null }),
      }),
    );
  });

  it('lists papers of an exam by slug, newest year first', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new StudyMaterialsService(
      {
        $transaction: jest.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
        studyMaterial: { findMany, count: jest.fn().mockResolvedValue(0) },
      } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    await service.list({
      kind: MaterialKind.QUESTION_PAPER,
      examSlug: 'sslc',
      subjectId: 's1',
    });
    const args = (
      findMany.mock.calls[0] as [
        { where: object; orderBy: object[]; select: object },
      ]
    )[0];
    expect(args.where).toMatchObject({
      status: ContentStatus.PUBLISHED,
      kind: 'QUESTION_PAPER',
      exam: { slug: 'sslc' },
      subjectId: 's1',
    });
    expect(args.orderBy[0]).toEqual({
      paperYear: { sort: 'desc', nulls: 'last' },
    });
    expect(args.select).toMatchObject({ paperType: true, paperYear: true });
  });
});

describe('StudyMaterialsService adminList', () => {
  it('returns what the edit form needs', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new StudyMaterialsService(
      {
        $transaction: jest.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
        studyMaterial: { findMany, count: jest.fn().mockResolvedValue(0) },
      } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    await service.adminList({});
    const select = (
      findMany.mock.calls[0] as [{ select: Record<string, unknown> }]
    )[0].select;
    expect(select).toMatchObject({
      kind: true,
      interactiveUrl: true,
      conceptMap: true,
      subjectId: true,
      topicId: true,
      examId: true,
      versions: {
        orderBy: { version: 'desc' },
        take: 1,
        select: { body: true, media: { select: { mimeType: true } } },
      },
    });
  });
});
