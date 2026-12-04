import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { localizedTextErrors } from '../../common/localized';
import {
  normalizeStem,
  questionTextHash,
  similarity,
} from '../questions/question-duplicates';
import { ContentAdminService } from './content-admin.service';
import { availableActions, canTransition } from './content-workflow';
import { MediaLibraryService } from './media-library.service';

const editor = {
  id: 'e1',
  roles: ['QUESTION_EDITOR'],
  permissions: ['content.read', 'content.update'],
};
const manager = {
  id: 'm1',
  roles: ['CONTENT_MANAGER'],
  permissions: ['content.read', 'content.update', 'content.publish'],
};

function make(row: Record<string, unknown> | null, count = 1) {
  const blog = {
    findFirst: jest.fn().mockResolvedValue(row),
    updateMany: jest.fn().mockResolvedValue({ count }),
    findMany: jest.fn().mockResolvedValue(row ? [row] : []),
    update: jest.fn(),
  };
  const prisma: any = {
    blog,
    studyMaterial: blog,
    feedItem: { ...blog, findMany: jest.fn().mockResolvedValue([]) },
    quiz: { ...blog, findMany: jest.fn().mockResolvedValue([]) },
    mockTest: { ...blog, findMany: jest.fn().mockResolvedValue([]) },
    catalogCourse: { ...blog, findMany: jest.fn().mockResolvedValue([]) },
    auditLog: {
      findFirst: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
    },
    $transaction: jest.fn((fn: (tx: unknown) => unknown) => fn(prisma)),
    materialVersion: { findFirst: jest.fn(), create: jest.fn() },
  };
  const audit = { log: jest.fn() };
  return {
    svc: new ContentAdminService(prisma as never, audit as never),
    prisma,
    audit,
    blog,
  };
}

describe('content workflow rules', () => {
  it('follows DRAFT → REVIEW → APPROVED → PUBLISHED', () => {
    expect(canTransition('submit', 'DRAFT')).toBe(true);
    expect(canTransition('publish', 'DRAFT')).toBe(false);
    expect(canTransition('publish', 'APPROVED')).toBe(true);
    expect(canTransition('restore', 'ARCHIVED')).toBe(true);
  });

  it('offers only actions the caller may take', () => {
    const has = (p: 'update' | 'publish') =>
      editor.permissions.includes(`content.${p}`);
    expect(availableActions('DRAFT', has, false)).toEqual(['submit']);
    expect(availableActions('REVIEW', has, false)).toEqual([]);
    const all = () => true;
    expect(availableActions('APPROVED', all, false)).not.toContain(
      'unschedule',
    );
    expect(availableActions('APPROVED', all, true)).toContain('unschedule');
  });
});

describe('ContentAdminService.transition', () => {
  it('needs content.publish to approve', async () => {
    const { svc } = make({ id: 'b', status: 'REVIEW' });
    await expect(
      svc.transition('blogs', 'b', { action: 'approve' }, editor),
    ).rejects.toThrow(ForbiddenException);
  });

  it('refuses a step from the wrong status', async () => {
    const { svc } = make({ id: 'b', status: 'DRAFT' });
    await expect(
      svc.transition('blogs', 'b', { action: 'publish' }, manager),
    ).rejects.toThrow(ConflictException);
  });

  it('publishes, keeps the first publish date and audits', async () => {
    const first = new Date('2026-01-01');
    const { svc, blog, audit } = make({
      id: 'b',
      status: 'APPROVED',
      publishedAt: first,
      scheduledAt: null,
    });
    await svc.transition('blogs', 'b', { action: 'publish' }, manager);
    expect(blog.updateMany).toHaveBeenCalledWith({
      where: { id: 'b', status: 'APPROVED', deletedAt: null },
      data: { status: 'PUBLISHED', publishedAt: first, scheduledAt: null },
    });
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'BLOG_PUBLISHED', actorId: 'm1' }),
    );
  });

  it('reports a concurrent change as a conflict', async () => {
    const { svc } = make({ id: 'b', status: 'DRAFT' }, 0);
    await expect(
      svc.transition('blogs', 'b', { action: 'submit' }, editor),
    ).rejects.toThrow(ConflictException);
  });

  it('needs a note to reject and a future time to schedule', async () => {
    const { svc } = make({ id: 'b', status: 'REVIEW' });
    await expect(
      svc.transition('blogs', 'b', { action: 'reject' }, manager),
    ).rejects.toThrow(BadRequestException);
    const s2 = make({ id: 'b', status: 'APPROVED' }).svc;
    await expect(
      s2.transition(
        'blogs',
        'b',
        {
          action: 'schedule',
          scheduledAt: new Date(Date.now() - 1000).toISOString(),
        },
        manager,
      ),
    ).rejects.toThrow(BadRequestException);
  });
});

describe('ContentAdminService.publishDue', () => {
  it('publishes approved items whose time has come', async () => {
    const due = {
      id: 'b',
      status: 'APPROVED',
      publishedAt: null,
      scheduledAt: new Date('2026-11-19T10:00:00Z'),
    };
    const { svc, blog, audit } = make(due);
    const now = new Date('2026-11-19T10:00:30Z');
    const res = await svc.publishDue(now);
    // blogs + materials share the mock delegate here; feed has nothing due.
    expect(res.published).toBe(2);
    expect(blog.updateMany).toHaveBeenCalledWith({
      where: { id: 'b', status: 'APPROVED', scheduledAt: { lte: now } },
      data: { status: 'PUBLISHED', publishedAt: now, scheduledAt: null },
    });
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'BLOG_PUBLISHED' }),
    );
  });
});

describe('ContentAdminService.restoreVersion', () => {
  it('needs content.publish to change live content', async () => {
    const { svc } = make({ id: 'b', status: 'PUBLISHED' });
    await expect(
      svc.restoreVersion('blogs', 'b', 'v1', editor),
    ).rejects.toThrow(ForbiddenException);
  });

  it('copies only restorable fields and bumps the material version', async () => {
    const { svc, prisma, blog } = make({
      id: 'm',
      status: 'DRAFT',
      currentVersion: 3,
    });
    prisma.auditLog.findFirst.mockResolvedValue({
      after: { title: { en: 'Old' }, status: 'PUBLISHED', currentVersion: 1 },
    });
    prisma.materialVersion.findFirst.mockResolvedValue({
      body: { en: 'old body' },
      mediaId: null,
    });
    await svc.restoreVersion('materials', 'm', 'v1', manager);
    expect(prisma.materialVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ version: 4 }),
      }),
    );
    const data = blog.update.mock.calls[0][0].data;
    expect(data).toEqual({ title: { en: 'Old' }, currentVersion: 4 });
  });
});

describe('MediaLibraryService', () => {
  it('refuses to delete a file that is in use', async () => {
    const prisma = {
      mediaAsset: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'a',
          key: 'k',
          url: null,
          _count: { materialVersions: 2 },
        }),
        delete: jest.fn(),
      },
    };
    const storage = { deleteObject: jest.fn() };
    const svc = new MediaLibraryService(
      prisma as never,
      { log: jest.fn() } as never,
      storage as never,
    );
    await expect(svc.remove('a', manager)).rejects.toThrow(ConflictException);
    expect(storage.deleteObject).not.toHaveBeenCalled();
  });

  it('only reorders siblings', async () => {
    const prisma = {
      subject: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ examId: 'x' }, { examId: 'y' }]),
      },
    };
    const svc = new MediaLibraryService(
      prisma as never,
      {} as never,
      {} as never,
    );
    await expect(
      svc.reorderTaxonomy({ level: 'subjects', ids: ['a', 'b'] }, manager),
    ).rejects.toThrow(BadRequestException);
  });
});

describe('localized text and duplicates', () => {
  it('accepts en/ml/hi only and requires English when asked', () => {
    expect(
      localizedTextErrors(
        { en: 'Hi', hi: 'नमस्ते' },
        { max: 50, requireEn: true },
      ),
    ).toEqual([]);
    expect(
      localizedTextErrors({ ml: 'x', ta: 'y' }, { max: 50, requireEn: true }),
    ).toHaveLength(2);
  });

  it('hashes questions ignoring case, markup and punctuation', () => {
    expect(questionTextHash({ en: '<p>Capital of Kerala?</p>' })).toBe(
      questionTextHash({ en: 'capital of  kerala' }),
    );
    expect(
      similarity(
        normalizeStem({ en: 'Who wrote the Kerala song' }),
        normalizeStem({ en: 'Who wrote the Kerala song?' }),
      ),
    ).toBe(1);
  });
});
