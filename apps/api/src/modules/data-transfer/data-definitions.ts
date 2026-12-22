import {
  type Cell,
  type EntityDef,
  iso,
  loc,
  localized,
  paged,
  resolveTaxonomy,
  yes,
} from './data-entities';

const L = ['en', 'ml', 'hi'] as const;
const lang = (base: string) => L.map((l) => `${base}_${l}`);
const langCells = (v: unknown): Cell[] => L.map((l) => loc(v, l));
const num = (v: string | undefined) => {
  const t = (v ?? '').trim();
  if (!t) return undefined;
  const n = Number(t);
  if (!Number.isFinite(n)) throw new Error(`"${t}" is not a number`);
  return n;
};
const date = (v: string | undefined, name: string) => {
  const t = (v ?? '').trim();
  if (!t) return undefined;
  const d = new Date(t);
  if (Number.isNaN(d.getTime()))
    throw new Error(`${name} "${t}" is not a date (use 2026-12-31 or 2026-12-31 18:30)`);
  return d.toISOString();
};

const materials: EntityDef = {
  key: 'materials',
  label: 'Notes and study materials',
  help: 'Import adds new notes as drafts. Files (PDF, video) are uploaded in the panel; this sheet carries notes text only.',
  readPermission: 'content.read',
  importPermission: 'content.create',
  columns: [
    'slug', 'kind', 'status', 'locale', 'premium',
    ...lang('title'), ...lang('description'), ...lang('body'),
    'exam_slug', 'subject_slug', 'chapter_slug',
    'interactive_url', 'duration_sec', 'published_at', 'created_at', 'updated_at', 'id',
  ],
  sample: [
    'photosynthesis-class-10', 'NOTE', '', 'en', 'no',
    'Photosynthesis', 'ഫോട്ടോസിന്തസിസ്', '', 'How plants make food', '', '',
    '<p>Plants make food using sunlight.</p>', '<p>സസ്യങ്ങൾ സൂര്യപ്രകാശം ഉപയോഗിക്കുന്നു.</p>', '',
    'class-10', 'biology', 'photosynthesis', '', '', '', '', '', '',
  ],
  async *rows(prisma) {
    let cursor: string | undefined;
    for (;;) {
      const batch = await prisma.studyMaterial.findMany({
        where: { deletedAt: null },
        orderBy: { id: 'asc' },
        take: 200,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        include: {
          exam: { select: { slug: true } },
          subject: { select: { slug: true } },
          topic: { select: { slug: true } },
          versions: { orderBy: { version: 'desc' }, take: 1, select: { body: true } },
        },
      });
      for (const m of batch)
        yield [
          m.slug, m.kind, m.status, m.locale, m.isPremium ? 'yes' : 'no',
          ...langCells(m.title), ...langCells(m.description), ...langCells(m.versions[0]?.body),
          m.exam?.slug, m.subject?.slug, m.topic?.slug,
          m.interactiveUrl, m.durationSec, iso(m.publishedAt), iso(m.createdAt), iso(m.updatedAt), m.id,
        ];
      if (batch.length < 200) return;
      cursor = batch[batch.length - 1].id;
    }
  },
  async importRow(row, ctx) {
    const kind = (row.kind || 'NOTE').toUpperCase();
    if (kind !== 'NOTE') throw new Error('Only NOTE rows can be imported; upload files in the panel');
    const title = localized(row, 'title');
    const body = localized(row, 'body');
    if (!row.slug?.trim()) throw new Error('slug is required');
    if (!title?.en) throw new Error('title_en is required');
    if (!body?.en) throw new Error('body_en is required');
    await ctx.create.material(
      {
        slug: row.slug.trim(),
        kind: 'NOTE',
        title,
        description: localized(row, 'description'),
        body,
        locale: row.locale?.trim() || 'en',
        isPremium: yes(row.premium),
        ...(await resolveTaxonomy(ctx.prisma, row)),
      },
      ctx.actorId,
    );
  },
};

const blogs: EntityDef = {
  key: 'blogs',
  label: 'Blogs and articles',
  help: 'Import adds new articles as drafts.',
  readPermission: 'content.read',
  importPermission: 'content.create',
  columns: [
    'slug', 'status', 'locale', ...lang('title'), ...lang('excerpt'), ...lang('body'),
    'exam_slug', 'featured_image', 'seo_title', 'seo_description',
    'published_at', 'created_at', 'updated_at', 'id',
  ],
  sample: [
    'kerala-psc-tips', '', 'en', 'Kerala PSC tips', '', '', 'Short summary', '', '',
    '<p>Article text</p>', '', '', 'psc', '', '', '', '', '', '', '',
  ],
  async *rows(prisma) {
    for await (const b of paged((cursor, take) =>
      prisma.blog.findMany({
        where: { deletedAt: null },
        orderBy: { id: 'asc' },
        take,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        include: { exam: { select: { slug: true } } },
      }),
    ))
      yield [
        b.slug, b.status, b.locale, ...langCells(b.title), ...langCells(b.excerpt), ...langCells(b.body),
        b.exam?.slug, b.featuredImage, b.seoTitle, b.seoDescription,
        iso(b.publishedAt), iso(b.createdAt), iso(b.updatedAt), b.id,
      ];
  },
  async importRow(row, ctx) {
    const title = localized(row, 'title');
    const body = localized(row, 'body');
    if (!row.slug?.trim()) throw new Error('slug is required');
    if (!title?.en) throw new Error('title_en is required');
    if (!body?.en) throw new Error('body_en is required');
    const { examId } = await resolveTaxonomy(ctx.prisma, row);
    await ctx.create.blog(
      {
        slug: row.slug.trim(),
        title,
        body,
        excerpt: localized(row, 'excerpt'),
        locale: row.locale?.trim() || 'en',
        examId,
        featuredImage: row.featured_image?.trim() || undefined,
        seoTitle: row.seo_title?.trim() || undefined,
        seoDescription: row.seo_description?.trim() || undefined,
      },
      ctx.actorId,
    );
  },
};

const news: EntityDef = {
  key: 'news',
  label: 'News, current affairs and GK',
  help: 'kind is NEWS, CURRENT_AFFAIRS or GK. Import adds new items as drafts.',
  readPermission: 'content.read',
  importPermission: 'content.create',
  columns: [
    'kind', 'category', 'status', ...lang('title'), ...lang('summary'),
    'source_name', 'source_url', 'highlight', 'published_at', 'created_at', 'updated_at', 'id',
  ],
  sample: [
    'CURRENT_AFFAIRS', 'national', '', 'Headline', '', '', 'Two line summary', '', '',
    'The Hindu', 'https://example.com/story', 'no', '', '', '', '',
  ],
  async *rows(prisma) {
    for await (const f of paged((cursor, take) =>
      prisma.feedItem.findMany({
        where: { deletedAt: null },
        orderBy: { id: 'asc' },
        take,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      }),
    ))
      yield [
        f.kind, f.category, f.status, ...langCells(f.title), ...langCells(f.summary),
        f.sourceName, f.sourceUrl, f.isHighlight ? 'yes' : 'no',
        iso(f.publishedAt), iso(f.createdAt), iso(f.updatedAt), f.id,
      ];
  },
  async importRow(row, ctx) {
    const kind = (row.kind || '').trim().toUpperCase();
    if (!['NEWS', 'CURRENT_AFFAIRS', 'GK'].includes(kind))
      throw new Error('kind must be NEWS, CURRENT_AFFAIRS or GK');
    const title = localized(row, 'title');
    if (!title?.en) throw new Error('title_en is required');
    if (!row.category?.trim()) throw new Error('category is required');
    await ctx.create.feed(
      {
        kind,
        category: row.category.trim(),
        title,
        summary: localized(row, 'summary'),
        sourceName: row.source_name?.trim() || undefined,
        sourceUrl: row.source_url?.trim() || undefined,
        isHighlight: yes(row.highlight),
      },
      ctx.actorId,
    );
  },
};

const coupons: EntityDef = {
  key: 'coupons',
  label: 'Coupons',
  help: 'discount_type is PERCENT or FLAT (rupees). Dates look like 2026-12-31 or 2026-12-31 18:30.',
  readPermission: 'coupon.manage',
  importPermission: 'coupon.manage',
  columns: [
    'code', 'description', 'discount_type', 'discount_value', 'max_uses', 'used_count',
    'active', 'valid_from', 'valid_until', 'created_at',
  ],
  sample: ['NEWYEAR26', 'New year offer', 'PERCENT', '20', '500', '', 'yes', '2026-12-30', '2027-01-07 23:59', ''],
  async *rows(prisma) {
    for await (const c of paged((cursor, take) =>
      prisma.coupon.findMany({
        orderBy: { id: 'asc' },
        take,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      }),
    ))
      yield [
        c.code, c.description, c.discountType, c.discountValue.toString(), c.maxUses, c.usedCount,
        c.isActive ? 'yes' : 'no', iso(c.startsAt), iso(c.endsAt), iso(c.createdAt),
      ];
  },
  async importRow(row, ctx) {
    const type = (row.discount_type || '').trim().toUpperCase();
    if (!['PERCENT', 'FLAT'].includes(type))
      throw new Error('discount_type must be PERCENT or FLAT');
    const value = num(row.discount_value);
    if (value === undefined) throw new Error('discount_value is required');
    if (!/^[A-Za-z0-9]{3,20}$/.test(row.code?.trim() ?? ''))
      throw new Error('code must be 3 to 20 letters or digits');
    if (type === 'PERCENT' && (value < 1 || value > 100))
      throw new Error('A percent discount is 1 to 100');
    const startsAt = date(row.valid_from, 'valid_from');
    const endsAt = date(row.valid_until, 'valid_until');
    if (startsAt && endsAt && endsAt <= startsAt)
      throw new Error('valid_until must be after valid_from');
    await ctx.create.coupon(
      {
        code: row.code.trim().toUpperCase(),
        description: row.description?.trim() || undefined,
        discountType: type,
        discountValue: value,
        maxUses: num(row.max_uses),
        startsAt,
        endsAt,
      },
      ctx.actorId,
    );
  },
};

const quizzes: EntityDef = {
  key: 'quizzes',
  label: 'Quizzes',
  help: 'Export only. Build quizzes and their questions in the panel.',
  readPermission: 'question.read',
  columns: [
    'order', 'slug', 'type', 'status', ...lang('title'), 'exam_slug', 'questions', 'attempts',
    'total_marks', 'duration_sec', 'negative_mark', 'max_attempts', 'premium',
    'opens_at', 'closes_at', 'published_at', 'created_at', 'updated_at', 'id',
  ],
  sample: [],
  async *rows(prisma) {
    for await (const q of paged((cursor, take) =>
      prisma.quiz.findMany({
        where: { deletedAt: null, organizationId: null },
        orderBy: { id: 'asc' },
        take,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        include: { exam: { select: { slug: true } }, _count: { select: { questions: true, attempts: true } } },
      }),
    ))
      yield [
        q.sortOrder, q.slug, q.quizType, q.status, ...langCells(q.title), q.exam?.slug,
        q._count.questions, q._count.attempts, q.totalMarks, q.durationSec,
        q.negativeMark?.toString(), q.maxAttempts, q.isPremium ? 'yes' : 'no',
        iso(q.opensAt), iso(q.closesAt), iso(q.publishedAt), iso(q.createdAt), iso(q.updatedAt), q.id,
      ];
  },
};

const mocks: EntityDef = {
  key: 'mocks',
  label: 'Mock tests',
  help: 'Export only. Build mock tests and their questions in the panel.',
  readPermission: 'question.read',
  columns: [
    'slug', 'status', ...lang('title'), 'exam_slug', 'questions', 'attempts', 'total_marks',
    'duration_sec', 'negative_mark', 'max_attempts', 'premium',
    'opens_at', 'closes_at', 'published_at', 'created_at', 'updated_at', 'id',
  ],
  sample: [],
  async *rows(prisma) {
    for await (const m of paged((cursor, take) =>
      prisma.mockTest.findMany({
        where: { deletedAt: null },
        orderBy: { id: 'asc' },
        take,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        include: { exam: { select: { slug: true } }, _count: { select: { questions: true, attempts: true } } },
      }),
    ))
      yield [
        m.slug, m.status, ...langCells(m.title), m.exam?.slug, m._count.questions, m._count.attempts,
        m.totalMarks, m.durationSec, m.negativeMark?.toString(), m.maxAttempts, m.isPremium ? 'yes' : 'no',
        iso(m.opensAt), iso(m.closesAt), iso(m.publishedAt), iso(m.createdAt), iso(m.updatedAt), m.id,
      ];
  },
};

const subjects: EntityDef = {
  key: 'subjects',
  label: 'Subjects',
  help: 'Import adds new subjects to an existing class or exam as drafts.',
  readPermission: 'content.read',
  importPermission: 'content.create',
  columns: ['exam_slug', 'slug', 'status', ...lang('name'), 'sort_order', 'chapters', 'id'],
  sample: ['class-10', 'biology', '', 'Biology', 'ജീവശാസ്ത്രം', '', '1', '', ''],
  async *rows(prisma) {
    for await (const s of paged((cursor, take) =>
      prisma.subject.findMany({
        where: { deletedAt: null },
        orderBy: { id: 'asc' },
        take,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        include: { exam: { select: { slug: true } }, _count: { select: { topics: true } } },
      }),
    ))
      yield [s.exam.slug, s.slug, s.status, ...langCells(s.name), s.sortOrder, s._count.topics, s.id];
  },
  async importRow(row, ctx) {
    const name = localized(row, 'name');
    if (!name?.en) throw new Error('name_en is required');
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.slug?.trim() ?? ''))
      throw new Error('slug must be lowercase words joined by dashes');
    const { examId } = await resolveTaxonomy(ctx.prisma, { exam_slug: row.exam_slug });
    if (!examId) throw new Error('exam_slug is required');
    const clash = await ctx.prisma.subject.findFirst({ where: { examId, slug: row.slug.trim(), deletedAt: null }, select: { id: true } });
    if (clash) throw new Error('This subject already exists in that class or exam');
    await ctx.prisma.subject.create({
      data: { examId, slug: row.slug.trim(), name, sortOrder: num(row.sort_order) ?? 0 },
    });
  },
};

const chapters: EntityDef = {
  key: 'chapters',
  label: 'Chapters',
  help: 'Import adds new chapters to an existing subject as drafts.',
  readPermission: 'content.read',
  importPermission: 'content.create',
  columns: ['exam_slug', 'subject_slug', 'slug', 'status', ...lang('name'), 'sort_order', 'id'],
  sample: ['class-10', 'biology', 'photosynthesis', '', 'Photosynthesis', 'ഫോട്ടോസിന്തസിസ്', '', '1', ''],
  async *rows(prisma) {
    for await (const t of paged((cursor, take) =>
      prisma.topic.findMany({
        where: { deletedAt: null },
        orderBy: { id: 'asc' },
        take,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        include: { subject: { select: { slug: true, exam: { select: { slug: true } } } } },
      }),
    ))
      yield [t.subject.exam.slug, t.subject.slug, t.slug, t.status, ...langCells(t.name), t.sortOrder, t.id];
  },
  async importRow(row, ctx) {
    const name = localized(row, 'name');
    if (!name?.en) throw new Error('name_en is required');
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.slug?.trim() ?? ''))
      throw new Error('slug must be lowercase words joined by dashes');
    if (!row.subject_slug?.trim()) throw new Error('subject_slug is required');
    const { subjectId } = await resolveTaxonomy(ctx.prisma, { exam_slug: row.exam_slug, subject_slug: row.subject_slug });
    if (!subjectId) throw new Error('exam_slug and subject_slug are required');
    const clash = await ctx.prisma.topic.findFirst({ where: { subjectId, slug: row.slug.trim(), deletedAt: null }, select: { id: true } });
    if (clash) throw new Error('This chapter already exists in that subject');
    await ctx.prisma.topic.create({
      data: { subjectId, slug: row.slug.trim(), name, sortOrder: num(row.sort_order) ?? 0 },
    });
  },
};

const exams: EntityDef = {
  key: 'exams',
  label: 'Classes and exams',
  help: 'Export only. Add classes and exams in the panel.',
  readPermission: 'content.read',
  columns: ['slug', 'code', 'group', 'status', ...lang('name'), 'sort_order', 'id'],
  sample: [],
  async *rows(prisma) {
    for await (const e of paged((cursor, take) =>
      prisma.exam.findMany({
        where: { deletedAt: null },
        orderBy: { id: 'asc' },
        take,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      }),
    ))
      yield [e.slug, e.code, e.level, e.status, ...langCells(e.name), e.sortOrder, e.id];
  },
};

export const ENTITIES: EntityDef[] = [
  materials, blogs, news, coupons, quizzes, mocks, exams, subjects, chapters,
];
