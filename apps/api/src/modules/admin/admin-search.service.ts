import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { jsonLabel } from './admin-users.service';

export type SearchHit = {
  kind: 'user' | 'question' | 'material';
  id: string;
  title: string;
  subtitle: string | null;
};

const LIMIT = 6;

function hasAll(perms: string[], isSuper: boolean, ...needed: string[]) {
  return isSuper || needed.every((p) => perms.includes(p));
}

/** Escapes LIKE wildcards so a search for "50%" means the text "50%". */
function likeTerm(q: string) {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

/** Global admin search: only searches what the caller may read. */
@Injectable()
export class AdminSearchService {
  constructor(private readonly prisma: PrismaService) {}

  async search(
    raw: string,
    caller: { roles?: string[]; permissions?: string[] },
  ): Promise<SearchHit[]> {
    const q = raw.trim();
    if (q.length < 2) return [];
    const perms = caller.permissions ?? [];
    const isSuper = Boolean(caller.roles?.includes('SUPER_ADMIN'));
    const like = likeTerm(q);
    const tasks: Array<Promise<SearchHit[]>> = [];

    if (hasAll(perms, isSuper, 'user.read')) {
      tasks.push(
        this.prisma.user
          .findMany({
            where: {
              deletedAt: null,
              OR: [
                { email: { contains: q, mode: 'insensitive' } },
                { displayName: { contains: q, mode: 'insensitive' } },
                { phone: { contains: q } },
                ...(/^[0-9a-f-]{36}$/i.test(q) ? [{ id: q }] : []),
              ],
            },
            take: LIMIT,
            orderBy: { createdAt: 'desc' },
            select: { id: true, displayName: true, email: true, phone: true },
          })
          .then((rows) =>
            rows.map((u) => ({
              kind: 'user' as const,
              id: u.id,
              title: u.displayName || u.email || u.phone || 'User',
              subtitle: u.email ?? u.phone,
            })),
          ),
      );
    }
    if (hasAll(perms, isSuper, 'question.read')) {
      tasks.push(
        this.prisma.$queryRaw<
          Array<{ id: string; stem: Prisma.JsonValue; status: string }>
        >`
          SELECT id, stem, status::text AS status FROM questions
          WHERE deleted_at IS NULL AND stem::text ILIKE ${like}
          ORDER BY updated_at DESC LIMIT ${LIMIT}`.then((rows) =>
          rows.map((r) => ({
            kind: 'question' as const,
            id: r.id,
            title: (jsonLabel(r.stem) ?? 'Question')
              .replace(/<[^>]+>/g, '')
              .slice(0, 120),
            subtitle: r.status,
          })),
        ),
      );
    }
    if (hasAll(perms, isSuper, 'content.read')) {
      tasks.push(
        this.prisma.$queryRaw<
          Array<{ id: string; title: Prisma.JsonValue; status: string }>
        >`
          SELECT id, title, status::text AS status FROM study_materials
          WHERE deleted_at IS NULL AND (title::text ILIKE ${like} OR slug ILIKE ${like})
          ORDER BY updated_at DESC LIMIT ${LIMIT}`.then((rows) =>
          rows.map((r) => ({
            kind: 'material' as const,
            id: r.id,
            title: jsonLabel(r.title) ?? 'Material',
            subtitle: r.status,
          })),
        ),
      );
    }
    return (await Promise.all(tasks)).flat();
  }
}
