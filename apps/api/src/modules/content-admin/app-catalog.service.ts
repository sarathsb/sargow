import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { APP_CATALOG, catalogClasses } from './app-catalog';
import { can, type Caller } from './content-admin.service';

/** The app's built-in class list, matched against the exams that exist. */
@Injectable()
export class AppCatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async status(caller: Caller) {
    if (!can(caller, 'question.read')) throw new ForbiddenException('You need question.read');
    const classes = catalogClasses();
    const exams = await this.prisma.exam.findMany({
      where: { slug: { in: classes.map((c) => c.slug) }, deletedAt: null },
      select: { id: true, slug: true, status: true, _count: { select: { subjects: true } } },
    });
    const bySlug = new Map(exams.map((e) => [e.slug, e]));
    return APP_CATALOG.map((lvl) => ({
      code: lvl.code,
      en: lvl.en,
      ml: lvl.ml,
      classes: classes
        .filter((c) => c.level === lvl.code)
        .map((c) => {
          const e = bySlug.get(c.slug);
          return {
            ...c,
            examId: e?.id ?? null,
            status: e?.status ?? null,
            subjects: e?._count.subjects ?? 0,
          };
        }),
    }));
  }

  /**
   * Creates the missing exams for these catalog slugs as drafts. They appear
   * in the app only after staff add subjects and chapters and publish them.
   */
  async create(slugs: string[], caller: Caller) {
    if (!can(caller, 'question.create')) throw new ForbiddenException('You need question.create');
    const known = new Map(catalogClasses().map((c) => [c.slug, c]));
    const unknown = slugs.filter((s) => !known.has(s));
    if (unknown.length) throw new BadRequestException(`Not app classes: ${unknown.join(', ')}`);
    const existing = await this.prisma.exam.findMany({ where: { slug: { in: slugs } }, select: { slug: true } });
    const have = new Set(existing.map((e) => e.slug));
    const todo = [...new Set(slugs)].filter((s) => !have.has(s)).map((s) => known.get(s)!);
    for (const [i, c] of todo.entries()) {
      await this.prisma.exam.create({
        data: {
          slug: c.slug,
          code: c.slug.toUpperCase().slice(0, 40),
          name: c.name,
          level: c.level,
          status: 'DRAFT',
          sortOrder: i,
        },
      });
    }
    if (todo.length) {
      await this.audit.log({
        actorId: caller.id,
        action: 'APP_CLASSES_CREATED',
        entityType: 'Exam',
        entityId: 'catalog',
        after: { slugs: todo.map((c) => c.slug) },
        ipAddress: caller.ip,
      });
    }
    return { created: todo.length, skipped: slugs.length - todo.length };
  }
}
