import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ContentStatus, Prisma } from '@prisma/client';
import { parseSort } from '../../common/dto/list-query';
import { pageMeta, paginate } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import {
  CONTENT,
  type ContentDelegate,
  type ContentKind,
} from './content-registry';
import {
  availableActions,
  canTransition,
  WORKFLOW,
  type WorkflowAction,
} from './content-workflow';
import type { ContentListQueryDto, TransitionDto } from './dto';

export type Caller = {
  id: string;
  roles?: string[];
  permissions?: string[];
  ip?: string;
};

const PAST: Record<WorkflowAction, string> = {
  submit: 'SUBMITTED',
  approve: 'APPROVED',
  reject: 'REJECTED',
  publish: 'PUBLISHED',
  schedule: 'SCHEDULED',
  unschedule: 'UNSCHEDULED',
  unpublish: 'UNPUBLISHED',
  archive: 'ARCHIVED',
  restore: 'RESTORED',
};

const LIST_SELECT: Record<ContentKind, Record<string, unknown>> = {
  materials: {
    id: true,
    slug: true,
    title: true,
    kind: true,
    status: true,
    locale: true,
    isPremium: true,
    currentVersion: true,
    publishedAt: true,
    scheduledAt: true,
    updatedAt: true,
    paperType: true,
    paperYear: true,
    exam: { select: { id: true, name: true } },
    subject: { select: { id: true, name: true } },
    topic: { select: { id: true, name: true } },
  },
  blogs: {
    id: true,
    slug: true,
    title: true,
    status: true,
    locale: true,
    publishedAt: true,
    scheduledAt: true,
    updatedAt: true,
    author: { select: { id: true, displayName: true } },
    category: { select: { id: true, name: true } },
    _count: { select: { likes: true, comments: true } },
  },
  feed: {
    id: true,
    kind: true,
    category: true,
    title: true,
    status: true,
    isHighlight: true,
    publishedAt: true,
    scheduledAt: true,
    updatedAt: true,
  },
  quizzes: {
    id: true,
    slug: true,
    title: true,
    status: true,
    quizType: true,
    sortOrder: true,
    isDaily: true,
    isPremium: true,
    durationSec: true,
    totalMarks: true,
    opensAt: true,
    closesAt: true,
    publishedAt: true,
    scheduledAt: true,
    updatedAt: true,
    exam: { select: { id: true, name: true } },
    _count: { select: { questions: true, attempts: true } },
  },
  mocks: {
    id: true,
    slug: true,
    title: true,
    status: true,
    isPremium: true,
    durationSec: true,
    totalMarks: true,
    opensAt: true,
    closesAt: true,
    publishedAt: true,
    scheduledAt: true,
    updatedAt: true,
    exam: { select: { id: true, name: true } },
    _count: { select: { questions: true, attempts: true } },
  },
  courses: {
    id: true,
    slug: true,
    title: true,
    status: true,
    priceInPaise: true,
    includedInPlanIds: true,
    publishedAt: true,
    scheduledAt: true,
    updatedAt: true,
    exam: { select: { id: true, name: true } },
    _count: { select: { modules: true, enrollments: true, cohorts: true } },
  },
};

export function can(caller: Caller, permission: string) {
  return Boolean(
    caller.roles?.includes('SUPER_ADMIN') ||
    caller.permissions?.includes(permission),
  );
}

@Injectable()
export class ContentAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  delegate(kind: ContentKind): ContentDelegate {
    const map = {
      materials: this.prisma.studyMaterial,
      blogs: this.prisma.blog,
      feed: this.prisma.feedItem,
      quizzes: this.prisma.quiz,
      mocks: this.prisma.mockTest,
      courses: this.prisma.catalogCourse,
    };
    return map[kind] as unknown as ContentDelegate;
  }

  async list(kind: ContentKind, q: ContentListQueryDto, caller: Caller) {
    const def = CONTENT[kind];
    const { skip, take, page, limit } = paginate(q.page, q.limit);
    // Quizzes follow the order set in the panel unless a column is clicked.
    const sort = parseSort(
      q.sort,
      def.sortable,
      kind === 'quizzes'
        ? { field: 'sortOrder', dir: 'asc' }
        : { field: 'updatedAt', dir: 'desc' },
    );
    this.assertRead(kind, caller);
    const where: Record<string, unknown> = {
      deletedAt: null,
      ...def.baseWhere,
    };
    if (q.status) where.status = q.status;
    if (q.locale && def.hasLocale) where.locale = q.locale;
    if (q.examId && def.hasExam) where.examId = q.examId;
    if (q.topicId && kind === 'materials') where.topicId = q.topicId;
    if (q.type && def.typeField) where[def.typeField] = q.type;
    if (q.scheduled) where.scheduledAt = { not: null };
    const search = q.search?.trim();
    if (search) {
      // Titles are JSON in three languages: match the text of any of them.
      const like = `%${search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      const slugClause = def.hasSlug
        ? Prisma.sql`OR slug ILIKE ${like}`
        : Prisma.empty;
      const ids = await this.prisma.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM ${Prisma.raw(`"${def.table}"`)}
        WHERE deleted_at IS NULL AND (title::text ILIKE ${like} ${slugClause})
        LIMIT 2000`;
      where.id = { in: ids.map((r) => r.id) };
    }
    const d = this.delegate(kind);
    const orderBy =
      sort.field === 'updatedAt' ||
      sort.field === 'createdAt' ||
      sort.field === 'sortOrder' ||
      sort.field === 'slug'
        ? [{ [sort.field]: sort.dir }, { id: 'asc' }]
        : [{ [sort.field]: { sort: sort.dir, nulls: 'last' } }, { id: 'asc' }];
    const [rows, total] = await Promise.all([
      d.findMany({ where, skip, take, orderBy, select: LIST_SELECT[kind] }),
      d.count({ where }),
    ]);
    const has = (p: 'update' | 'publish') => can(caller, def.perms[p]);
    return {
      items: rows.map((r) => ({
        ...r,
        actions: availableActions(r.status, has, Boolean(r.scheduledAt)),
      })),
      meta: pageMeta(total, page, limit),
    };
  }

  /**
   * Saves a new order for quizzes. The same set of positions is handed out in
   * the new sequence, so a filtered or paged list reorders without disturbing
   * the quizzes that are not on screen.
   */
  async reorderQuizzes(ids: string[], caller: Caller) {
    if (!can(caller, CONTENT.quizzes.perms.update))
      throw new ForbiddenException(`You need ${CONTENT.quizzes.perms.update}`);
    const unique = [...new Set(ids)];
    const rows = await this.prisma.quiz.findMany({
      where: { id: { in: unique }, deletedAt: null, organizationId: null },
      select: { id: true, sortOrder: true },
    });
    if (rows.length !== unique.length)
      throw new NotFoundException('Some quizzes were not found');
    const slots = rows.map((r) => r.sortOrder).sort((a, b) => a - b);
    await this.prisma.$transaction(
      unique.map((id, i) =>
        this.prisma.quiz.update({
          where: { id },
          data: { sortOrder: slots[i] },
        }),
      ),
    );
    await this.audit.log({
      actorId: caller.id,
      action: 'QUIZ_REORDERED',
      entityType: 'Quiz',
      entityId: unique[0],
      after: { ids: unique },
    });
    return { ok: true };
  }

  /**
   * Removes an archived item for good. Archive is the first step, so nothing
   * live can vanish by a stray click; anything learners have used (attempts,
   * enrolments) is kept and the delete is refused.
   */
  async deletePermanently(kind: ContentKind, id: string, caller: Caller) {
    const def = CONTENT[kind];
    const needed = def.perms.publish;
    if (!can(caller, needed))
      throw new ForbiddenException(`You need ${needed} to delete permanently`);
    const before = await this.get(kind, id);
    if (before.status !== ContentStatus.ARCHIVED)
      throw new ConflictException('Archive it first, then delete it forever');
    try {
      await (
        this.delegate(kind) as unknown as {
          delete: (a: { where: { id: string } }) => Promise<unknown>;
        }
      ).delete({ where: { id } });
    } catch (e) {
      if ((e as { code?: string }).code === 'P2003')
        throw new ConflictException(
          'Learners or other content still use this item, so it cannot be deleted. It stays archived.',
        );
      throw e;
    }
    await this.audit.log({
      actorId: caller.id,
      action: `${def.auditPrefix}_DELETED_PERMANENTLY`,
      entityType: def.entityType,
      entityId: id,
      before,
      ipAddress: caller.ip,
    });
    return { deleted: true };
  }

  /** Who liked a blog, newest first (the likes are otherwise only a number in the app). */
  async blogLikes(id: string, caller: Caller) {
    this.assertRead('blogs', caller);
    const [total, rows] = await Promise.all([
      this.prisma.blogLike.count({ where: { blogId: id } }),
      this.prisma.blogLike.findMany({
        where: { blogId: id },
        orderBy: { createdAt: 'desc' },
        take: 200,
        select: {
          createdAt: true,
          user: { select: { id: true, displayName: true, email: true } },
        },
      }),
    ]);
    return {
      total,
      items: rows.map((r) => ({
        userId: r.user.id,
        name: r.user.displayName ?? r.user.email ?? 'Learner',
        likedAt: r.createdAt,
      })),
    };
  }

  /** 403 unless the caller may read this content type. */
  assertRead(kind: ContentKind, caller: Caller) {
    const p = CONTENT[kind].perms.read;
    if (!can(caller, p)) throw new ForbiddenException(`You need ${p}`);
  }

  async get(kind: ContentKind, id: string) {
    const row = await this.delegate(kind).findFirst({
      where: { id, deletedAt: null, ...CONTENT[kind].baseWhere },
    });
    if (!row) throw new NotFoundException('Not found');
    return row;
  }

  /** One item for the editor; materials include their current body and file. */
  async detail(kind: ContentKind, id: string, caller: Caller) {
    this.assertRead(kind, caller);
    const row = await this.get(kind, id);
    const extra =
      kind === 'materials'
        ? {
            latest: await this.prisma.materialVersion.findFirst({
              where: { materialId: id, version: row.currentVersion as number },
              select: {
                version: true,
                body: true,
                media: {
                  select: {
                    id: true,
                    mimeType: true,
                    url: true,
                    originalName: true,
                  },
                },
              },
            }),
          }
        : {};
    return {
      ...row,
      ...extra,
      actions: availableActions(
        row.status,
        (p) => can(caller, CONTENT[kind].perms[p]),
        Boolean(row.scheduledAt),
      ),
    };
  }

  /** Moves an item through the lifecycle; guards against concurrent changes. */
  async transition(
    kind: ContentKind,
    id: string,
    dto: TransitionDto,
    caller: Caller,
  ) {
    const def = CONTENT[kind];
    const step = WORKFLOW[dto.action];
    const needed = def.perms[step.permission];
    if (!can(caller, needed)) {
      throw new ForbiddenException(`You need ${needed} to ${dto.action}`);
    }
    const before = await this.get(kind, id);
    if (!canTransition(dto.action, before.status)) {
      throw new ConflictException(
        `Can't ${dto.action} an item that is ${before.status.toLowerCase()}`,
      );
    }
    const now = new Date();
    const data: Record<string, unknown> = { status: step.to };
    switch (dto.action) {
      case 'reject':
        if (!dto.note?.trim())
          throw new BadRequestException('Add a note saying what to fix');
        data.scheduledAt = null;
        break;
      case 'publish':
        data.publishedAt = before.publishedAt ?? now;
        data.scheduledAt = null;
        break;
      case 'schedule': {
        const at = dto.scheduledAt ? new Date(dto.scheduledAt) : null;
        if (!at || at.getTime() <= now.getTime() + 60_000) {
          throw new BadRequestException(
            'Pick a publish time at least a minute from now',
          );
        }
        data.scheduledAt = at;
        break;
      }
      case 'unschedule':
      case 'unpublish':
      case 'archive':
        data.scheduledAt = null;
        break;
    }
    const res = await this.delegate(kind).updateMany({
      where: { id, status: before.status, deletedAt: null },
      data,
    });
    if (res.count === 0)
      throw new ConflictException(
        'Someone else changed this item; reload and try again',
      );
    const after = await this.get(kind, id);
    await this.audit.log({
      actorId: caller.id,
      action: `${def.auditPrefix}_${PAST[dto.action]}`,
      entityType: def.entityType,
      entityId: id,
      before,
      after: dto.note ? { ...after, note: dto.note.trim() } : after,
      ipAddress: caller.ip,
    });
    return {
      ...after,
      actions: availableActions(
        after.status,
        (p) => can(caller, def.perms[p]),
        Boolean(after.scheduledAt),
      ),
    };
  }

  /** Saved states of an item, newest first (from the audit log's after-snapshots). */
  async versions(kind: ContentKind, id: string, caller: Caller) {
    const def = CONTENT[kind];
    this.assertRead(kind, caller);
    await this.get(kind, id);
    const rows = await this.prisma.auditLog.findMany({
      where: {
        entityType: def.entityType,
        entityId: id,
        action: {
          in: [
            `${def.auditPrefix}_CREATED`,
            `${def.auditPrefix}_UPDATED`,
            `${def.auditPrefix}_VERSION_RESTORED`,
          ],
        },
        after: { not: Prisma.AnyNull },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        action: true,
        createdAt: true,
        after: true,
        actor: { select: { id: true, displayName: true, email: true } },
      },
    });
    return rows.map((r) => {
      const snap = (r.after ?? {}) as Record<string, unknown>;
      const fields = Object.fromEntries(
        def.restorable.filter((k) => k in snap).map((k) => [k, snap[k]]),
      );
      return {
        id: r.id,
        action: r.action,
        createdAt: r.createdAt,
        actor: r.actor,
        snapshot:
          kind === 'materials'
            ? { ...fields, currentVersion: snap.currentVersion ?? null }
            : fields,
      };
    });
  }

  /** Copies a saved state back onto the item (as a new change, also audited). */
  async restoreVersion(
    kind: ContentKind,
    id: string,
    versionId: string,
    caller: Caller,
  ) {
    const def = CONTENT[kind];
    if (!can(caller, def.perms.update))
      throw new ForbiddenException(`You need ${def.perms.update}`);
    const before = await this.get(kind, id);
    if (
      before.status === ContentStatus.PUBLISHED &&
      !can(caller, def.perms.publish)
    ) {
      throw new ForbiddenException(
        `Changing live content needs ${def.perms.publish}`,
      );
    }
    const version = await this.prisma.auditLog.findFirst({
      where: { id: versionId, entityType: def.entityType, entityId: id },
      select: { after: true },
    });
    if (!version?.after) throw new NotFoundException('Version not found');
    const snap = version.after as Record<string, unknown>;
    const data = Object.fromEntries(
      def.restorable.filter((k) => k in snap).map((k) => [k, snap[k] ?? null]),
    );

    try {
      await this.prisma.$transaction(async (tx) => {
        if (kind === 'materials' && typeof snap.currentVersion === 'number') {
          // The body and file live in material_versions: copy the old one forward.
          const old = await tx.materialVersion.findFirst({
            where: { materialId: id, version: snap.currentVersion },
            select: { body: true, mediaId: true },
          });
          if (old) {
            const next = (before.currentVersion as number) + 1;
            await tx.materialVersion.create({
              data: {
                materialId: id,
                version: next,
                body: old.body ?? Prisma.JsonNull,
                mediaId: old.mediaId,
                changeNote: `Restored version ${snap.currentVersion}`,
              },
            });
            data.currentVersion = next;
          }
        }
        const delegate = {
          materials: tx.studyMaterial,
          blogs: tx.blog,
          feed: tx.feedItem,
          quizzes: tx.quiz,
          mocks: tx.mockTest,
          courses: tx.catalogCourse,
        }[kind] as unknown as ContentDelegate;
        await delegate.update({
          where: { id },
          data: data,
        });
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new ConflictException(
          'Another item now uses that slug; change it first',
        );
      }
      throw e;
    }
    const after = await this.get(kind, id);
    await this.audit.log({
      actorId: caller.id,
      action: `${def.auditPrefix}_VERSION_RESTORED`,
      entityType: def.entityType,
      entityId: id,
      before,
      after,
      ipAddress: caller.ip,
    });
    return after;
  }

  /** Publishes approved items whose time has come. Safe to run on several instances. */
  async publishDue(now = new Date()) {
    let published = 0;
    for (const kind of Object.keys(CONTENT) as ContentKind[]) {
      const def = CONTENT[kind];
      const d = this.delegate(kind);
      const due = await d.findMany({
        where: {
          deletedAt: null,
          status: 'APPROVED',
          scheduledAt: { lte: now },
        },
        take: 100,
      });
      for (const row of due) {
        const res = await d.updateMany({
          where: { id: row.id, status: 'APPROVED', scheduledAt: { lte: now } },
          data: {
            status: 'PUBLISHED',
            publishedAt: row.publishedAt ?? now,
            scheduledAt: null,
          },
        });
        if (!res.count) continue;
        published += 1;
        await this.audit.log({
          action: `${def.auditPrefix}_PUBLISHED`,
          entityType: def.entityType,
          entityId: row.id,
          before: row,
          after: {
            ...row,
            status: 'PUBLISHED',
            publishedAt: row.publishedAt ?? now,
            scheduledAt: null,
            scheduled: true,
          },
        });
      }
    }
    return { published };
  }
}
