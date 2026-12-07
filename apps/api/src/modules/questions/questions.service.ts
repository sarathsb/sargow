import {
  BadRequestException,
  HttpException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { mostAsked } from './most-asked';
import {
  Prisma,
  QuestionDifficulty,
  QuestionStatus,
  QuestionType,
} from '@prisma/client';
import {
  checkTyped,
  correctAnswerOf,
  typedAnswerOf,
  typedOf,
  isTypedType,
} from '../quizzes/typed-answers';
import { isWrittenType } from '../written/written-spec';
import { pageMeta, paginate } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { EntitlementsService } from '../subscriptions/entitlements.service';
import type { ReportReason } from '@prisma/client';
import { OPEN_REPORT } from './open-reports';
import type { ProvenanceDto } from './dto/question.dto';
import {
  CreateQuestionDto,
  ImportQuestionsDto,
  QuestionQueryDto,
  UpdateQuestionDto,
} from './dto/question.dto';
import {
  normalizeName,
  validateImportRows,
  type TaxonomyIndex,
} from './questions.import';
import {
  NEAR_DUPLICATE_THRESHOLD,
  normalizeStem,
  questionTextHash,
  similarity,
} from './question-duplicates';
import {
  assertPublishable,
  normalizeDifficulty,
  normalizeType,
  QuestionOptionInput,
  requireLocalizedText,
  storedAnswerSpec,
  validateAnswerShape,
  validateMcqOptions,
} from './questions.validation';

/** Only the fields the request sent; null clears one. */
function provenanceData(dto: ProvenanceDto) {
  return {
    paperCode: dto.paperCode,
    paperQuestionNo: dto.paperQuestionNo,
    examDate: dto.examDate
      ? new Date(`${dto.examDate}T00:00:00.000Z`)
      : dto.examDate,
    keyStatus: dto.keyStatus,
    paperUrl: dto.paperUrl,
    keyUrl: dto.keyUrl,
  } as const;
}

const questionInclude = {
  options: { orderBy: { sortOrder: 'asc' as const } },
  tags: { include: { tag: true } },
  exam: { select: { id: true, slug: true, code: true, name: true } },
  subject: { select: { id: true, slug: true, name: true } },
  topic: { select: { id: true, slug: true, name: true } },
  createdBy: { select: { id: true, displayName: true, email: true } },
  reviewedBy: { select: { id: true, displayName: true, email: true } },
};
import { studyDay } from '../progress/learner-tracking';
import { recordMistakes, sameKeys } from '../quizzes/mistakes';

@Injectable()
export class QuestionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly entitlements: EntitlementsService,
  ) {}

  async list(query: QuestionQueryDto) {
    const { skip, take, page, limit } = paginate(query.page, query.limit);
    const where: Prisma.QuestionWhereInput = {
      deletedAt: null,
      ...(query.examId ? { examId: query.examId } : {}),
      ...(query.subjectId ? { subjectId: query.subjectId } : {}),
      ...(query.topicId ? { topicId: query.topicId } : {}),
      ...(query.difficulty
        ? { difficulty: query.difficulty as QuestionDifficulty }
        : {}),
      ...(query.status ? { status: query.status as QuestionStatus } : {}),
      ...(query.type ? { type: query.type as QuestionType } : {}),
      ...(query.locale ? { locale: query.locale } : {}),
      ...(query.search
        ? {
            OR: [
              { source: { contains: query.search, mode: 'insensitive' } },
              ...(['en', 'ml', 'hi'] as const).map((l) => ({
                stem: { path: [l], string_contains: query.search },
              })),
            ],
          }
        : {}),
    };

    if (query.reported === 'true')
      return this.listReported(
        where,
        page,
        limit,
        skip,
        take,
        query.reportReason,
      );

    const orderBy = this.resolveSort(query.sort);

    const [items, total] = await this.prisma.$transaction([
      this.prisma.question.findMany({
        where,
        skip,
        take,
        orderBy,
        include: questionInclude,
      }),
      this.prisma.question.count({ where }),
    ]);

    const counts = await this.openReportCounts({
      questionId: { in: items.map((q) => q.id) },
    });
    const byId = new Map(
      counts.map((c) => [c.questionId, c._count.questionId]),
    );
    return {
      items: items.map((q) => ({ ...q, openReportCount: byId.get(q.id) ?? 0 })),
      meta: pageMeta(total, page, limit),
    };
  }

  /** Most reported first. Prisma cannot order by a filtered relation count, so group the reports. */
  private async listReported(
    where: Prisma.QuestionWhereInput,
    page: number,
    limit: number,
    skip: number,
    take: number,
    reason?: ReportReason,
  ) {
    const counts = await this.openReportCounts({
      question: where,
      ...(reason ? { reason } : {}),
    });
    const slice = counts.slice(skip, skip + take);
    const rows = await this.prisma.question.findMany({
      where: { id: { in: slice.map((c) => c.questionId as string) } },
      include: questionInclude,
    });
    const byId = new Map(rows.map((q) => [q.id, q]));
    const items = slice.flatMap((c) => {
      const question = byId.get(c.questionId as string);
      return question
        ? [{ ...question, openReportCount: c._count.questionId }]
        : [];
    });
    return { items, meta: pageMeta(counts.length, page, limit) };
  }

  private openReportCounts(where: Prisma.ReportWhereInput) {
    return this.prisma.report.groupBy({
      by: ['questionId'],
      where: { ...where, status: OPEN_REPORT },
      _count: { questionId: true },
      orderBy: [{ _count: { questionId: 'desc' } }, { questionId: 'asc' }],
    });
  }

  async getById(id: string) {
    const question = await this.prisma.question.findFirst({
      where: { id, deletedAt: null },
      include: questionInclude,
    });
    if (!question) throw new NotFoundException('Question not found');
    return question;
  }

  /**
   * Published questions tagged with an exam year. Never returns which option
   * is correct, because the same question can sit in a live quiz. The written
   * answer (explanation) is held back on premium questions without access.
   */
  /** Published chapters of a track, most asked in past papers first. */
  async mostAsked(trackSlug: string) {
    const rows = await this.prisma.question.findMany({
      where: {
        year: { not: null },
        status: QuestionStatus.PUBLISHED,
        deletedAt: null,
        exam: { slug: trackSlug },
        topic: { status: 'PUBLISHED', deletedAt: null },
      },
      select: {
        year: true,
        topicId: true,
        topic: {
          select: { name: true, subject: { select: { name: true } } },
        },
      },
    });
    return mostAsked(
      rows.map((r) => ({
        topicId: r.topicId!,
        topicName: r.topic!.name,
        subjectName: r.topic!.subject.name,
        year: r.year!,
      })),
    );
  }

  /** Past questions to practise: no answers until each one is checked. */
  async pastPractice(
    filter: { trackSlug: string; topicId?: string; year?: number },
    userId: string,
  ) {
    const premium = await this.entitlements.hasPremiumAccess(userId);
    const all = {
      status: QuestionStatus.PUBLISHED,
      deletedAt: null,
      exam: { slug: filter.trackSlug },
      ...(premium ? {} : { isPremium: false }),
      options: { some: {} },
    };
    const where = filter.topicId ? { ...all, topicId: filter.topicId } : all;
    const [chapters, years, questions] = await Promise.all([
      this.prisma.topic.findMany({
        where: {
          deletedAt: null,
          questions: { some: { ...all, year: { not: null } } },
        },
        orderBy: [{ subject: { sortOrder: 'asc' } }, { sortOrder: 'asc' }],
        select: { id: true, name: true },
      }),
      this.prisma.question.groupBy({
        by: ['year'],
        where: { ...where, year: { not: null } },
        _count: { _all: true },
        orderBy: { year: 'desc' },
      }),
      this.prisma.question.findMany({
        where: { ...where, year: filter.year ?? { not: null } },
        orderBy: [
          { year: 'desc' },
          { paperCode: 'asc' },
          { paperQuestionNo: 'asc' },
          { id: 'asc' },
        ],
        take: 100,
        select: {
          id: true,
          stem: true,
          year: true,
          paperCode: true,
          options: {
            orderBy: { sortOrder: 'asc' },
            select: { key: true, text: true },
          },
        },
      }),
    ]);
    return {
      chapters,
      years: years.map((y) => ({ year: y.year, count: y._count._all })),
      questions,
    };
  }

  async checkPast(id: string, selectedKeys: string[], userId: string) {
    const question = await this.prisma.question.findFirst({
      where: {
        id,
        year: { not: null },
        status: QuestionStatus.PUBLISHED,
        deletedAt: null,
      },
      select: {
        isPremium: true,
        type: true,
        answerSpec: true,
        explanation: true,
        options: { select: { key: true, isCorrect: true } },
      },
    });
    if (!question) throw new NotFoundException('Question not found');
    if (
      question.isPremium &&
      !(await this.entitlements.hasPremiumAccess(userId))
    ) {
      throw new ForbiddenException('Premium subscription required');
    }
    const correctKeys = question.options
      .filter((o) => o.isCorrect)
      .map((o) => o.key);
    const typed = typedOf(question);
    const correct = typed
      ? typed.spec != null &&
        checkTyped(typed.spec, typedAnswerOf(selectedKeys))
      : sameKeys(selectedKeys, correctKeys);
    // A wrong past question goes into the mistake book, like a wrong quiz one.
    if (!correct) {
      await recordMistakes(this.prisma, userId, [id], studyDay(new Date()));
    }
    return {
      correct,
      correctKeys,
      ...correctAnswerOf(question),
      explanation: question.explanation,
    };
  }

  async listPyq(topicId: string, userId: string) {
    const rows = await this.prisma.question.findMany({
      where: {
        topicId,
        year: { not: null },
        status: QuestionStatus.PUBLISHED,
        deletedAt: null,
      },
      orderBy: [{ year: 'desc' }, { createdAt: 'desc' }],
      take: 100,
      select: {
        id: true,
        stem: true,
        explanation: true,
        year: true,
        source: true,
        paperCode: true,
        paperQuestionNo: true,
        examDate: true,
        keyStatus: true,
        paperUrl: true,
        keyUrl: true,
        isPremium: true,
      },
    });
    const anyPremium = rows.some((q) => q.isPremium);
    const premium =
      anyPremium && (await this.entitlements.hasPremiumAccess(userId));
    return rows.map((q) => ({
      ...q,
      explanation: q.isPremium && !premium ? null : q.explanation,
      locked: q.isPremium && !premium,
    }));
  }

  async create(dto: CreateQuestionDto, actorId: string) {
    const type = normalizeType(dto.type);
    const difficulty = normalizeDifficulty(dto.difficulty);
    const stem = requireLocalizedText(dto.stem, 'stem');
    const options = this.normalizeOptions(dto.options);

    validateAnswerShape(type, options, dto.answerSpec);
    const answerSpec = storedAnswerSpec(type, dto.answerSpec);
    await this.assertTaxonomy(dto.examId, dto.subjectId, dto.topicId);

    const created = await this.prisma.$transaction(async (tx) => {
      const question = await tx.question.create({
        data: {
          examId: dto.examId,
          subjectId: dto.subjectId,
          topicId: dto.topicId,
          type,
          difficulty,
          locale: dto.locale ?? 'en',
          stem,
          textHash: questionTextHash(stem),
          explanation: dto.explanation
            ? requireLocalizedText(dto.explanation, 'explanation')
            : undefined,
          year: dto.year,
          source: dto.source,
          ...provenanceData(dto),
          isPremium: dto.isPremium ?? false,
          ...(answerSpec ? { answerSpec } : {}),
          status: QuestionStatus.DRAFT,
          createdById: actorId,
          options: {
            create: options.map((o, i) => ({
              key: o.key,
              text: o.text,
              isCorrect: o.isCorrect,
              sortOrder: o.sortOrder ?? i + 1,
            })),
          },
        },
      });

      if (dto.tags?.length) {
        await this.syncTags(tx, question.id, dto.tags);
      }

      return tx.question.findUniqueOrThrow({
        where: { id: question.id },
        include: questionInclude,
      });
    });

    await this.audit.log({
      actorId,
      action: 'QUESTION_CREATED',
      entityType: 'Question',
      entityId: created.id,
      after: this.snapshot(created),
    });

    return created;
  }

  /**
   * CSV import. Dry run (default) only checks. A real run saves nothing unless
   * every row is valid, then creates all rows as DRAFT in one transaction.
   * A refused import returns the report with created: 0 (the error filter
   * only passes `message` through, so the per-row report travels in data).
   */
  async importQuestions(dto: ImportQuestionsDto, actorId: string) {
    const exam = await this.prisma.exam.findFirst({
      where: { id: dto.examId, deletedAt: null },
      select: {
        id: true,
        subjects: {
          where: { deletedAt: null },
          select: {
            id: true,
            name: true,
            topics: {
              where: { deletedAt: null },
              select: { id: true, name: true },
            },
          },
        },
      },
    });
    if (!exam) throw new NotFoundException('Exam not found');

    const label = (name: unknown) =>
      typeof name === 'string'
        ? name
        : ((name as Record<string, string> | null)?.en ?? '');
    const taxonomy: TaxonomyIndex = {
      subjects: new Map(
        exam.subjects.map((s) => [
          normalizeName(label(s.name)),
          {
            id: s.id,
            name: label(s.name),
            topics: new Map(
              s.topics.map((t) => [normalizeName(label(t.name)), t.id]),
            ),
          },
        ]),
      ),
    };

    const results = validateImportRows(dto.rows, taxonomy);
    const valid = results.flatMap((r) => (r.ok ? [r.value] : []));
    const errors = results.flatMap((r) =>
      r.ok ? [] : [{ row: r.row, errors: r.errors }],
    );
    const duplicates = await this.importDuplicates(exam.id, results);
    const skipRows = new Set(
      dto.skipDuplicates === false
        ? []
        : duplicates.filter((d) => d.kind !== 'near').map((d) => d.row),
    );
    const toCreate = results.flatMap((r) =>
      r.ok && !skipRows.has(r.row) ? [r.value] : [],
    );
    const report = {
      total: results.length,
      valid: valid.length,
      created: 0,
      skipped: valid.length - toCreate.length,
      errors,
      duplicates,
    };
    if (dto.dryRun !== false || errors.length || !toCreate.length)
      return report;

    await this.prisma.$transaction(
      async (tx) => {
        for (const row of toCreate) {
          const question = await tx.question.create({
            data: {
              examId: exam.id,
              subjectId: row.subjectId,
              topicId: row.topicId,
              type: row.type,
              difficulty: row.difficulty,
              locale: 'en',
              stem: row.stem,
              textHash: questionTextHash(row.stem),
              explanation: row.explanation,
              year: row.year,
              source: row.source,
              paperCode: row.paperCode,
              paperQuestionNo: row.paperQuestionNo,
              examDate: row.examDate,
              keyStatus: row.keyStatus,
              paperUrl: row.paperUrl,
              keyUrl: row.keyUrl,
              isPremium: row.isPremium,
              ...(row.answerSpec ? { answerSpec: row.answerSpec } : {}),
              status: QuestionStatus.DRAFT,
              createdById: actorId,
              options: {
                create: row.options.map((o, i) => ({
                  key: o.key,
                  text: o.text,
                  isCorrect: o.isCorrect,
                  sortOrder: o.sortOrder ?? i + 1,
                })),
              },
            },
          });
          if (row.tags.length) await this.syncTags(tx, question.id, row.tags);
        }
      },
      { maxWait: 10000, timeout: 60000 },
    );

    await this.audit.log({
      actorId,
      action: 'QUESTIONS_IMPORTED',
      entityType: 'Exam',
      entityId: exam.id,
      after: { count: toCreate.length, skippedDuplicates: report.skipped },
    });

    return { ...report, created: toCreate.length };
  }

  /**
   * Exact duplicates (same normalised English stem anywhere) and near
   * duplicates (similar wording in the same exam) of one question.
   */
  async findDuplicates(id: string) {
    const q = await this.prisma.question.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, examId: true, stem: true, textHash: true },
    });
    if (!q) throw new NotFoundException('Question not found');
    const hash = q.textHash ?? questionTextHash(q.stem);
    const words = normalizeStem(q.stem);
    const pool = await this.prisma.question.findMany({
      where: {
        deletedAt: null,
        id: { not: id },
        OR: [{ examId: q.examId }, ...(hash ? [{ textHash: hash }] : [])],
      },
      orderBy: { updatedAt: 'desc' },
      take: 5000,
      select: {
        id: true,
        stem: true,
        status: true,
        textHash: true,
        examId: true,
      },
    });
    return pool
      .map((p) => {
        const exact =
          Boolean(hash) && (p.textHash ?? questionTextHash(p.stem)) === hash;
        const score = exact ? 1 : similarity(words, normalizeStem(p.stem));
        return {
          id: p.id,
          status: p.status,
          stem: p.stem,
          kind: exact ? 'exact' : 'near',
          similarity: Math.round(score * 100) / 100,
        };
      })
      .filter(
        (d) => d.kind === 'exact' || d.similarity >= NEAR_DUPLICATE_THRESHOLD,
      )
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, 20);
  }

  /** Duplicate check for import rows: against the bank and within the file itself. */
  private async importDuplicates(
    examId: string,
    results: ReturnType<typeof validateImportRows>,
  ) {
    const rows = results.flatMap((r) =>
      r.ok
        ? [
            {
              row: r.row,
              words: normalizeStem(r.value.stem),
              hash: questionTextHash(r.value.stem),
            },
          ]
        : [],
    );
    if (!rows.length) return [];
    const hashes = rows.flatMap((r) => (r.hash ? [r.hash] : []));
    const [exact, sameExam] = await Promise.all([
      this.prisma.question.findMany({
        where: { deletedAt: null, textHash: { in: hashes } },
        select: { id: true, textHash: true },
      }),
      this.prisma.question.findMany({
        where: { deletedAt: null, examId },
        orderBy: { updatedAt: 'desc' },
        take: 5000,
        select: { id: true, stem: true },
      }),
    ]);
    const byHash = new Map(exact.map((e) => [e.textHash, e.id]));
    const bank = sameExam.map((q) => ({
      id: q.id,
      words: normalizeStem(q.stem),
    }));
    const seen = new Map<string, number>();
    const out: Array<{
      row: number;
      kind: 'exact' | 'near' | 'in-file';
      questionId?: string;
      otherRow?: number;
      similarity: number;
    }> = [];
    for (const r of rows) {
      if (r.hash && seen.has(r.hash)) {
        out.push({
          row: r.row,
          kind: 'in-file',
          otherRow: seen.get(r.hash),
          similarity: 1,
        });
        continue;
      }
      if (r.hash) seen.set(r.hash, r.row);
      const hit = r.hash ? byHash.get(r.hash) : undefined;
      if (hit) {
        out.push({ row: r.row, kind: 'exact', questionId: hit, similarity: 1 });
        continue;
      }
      let best = { id: '', score: 0 };
      for (const b of bank) {
        const score = similarity(r.words, b.words);
        if (score > best.score) best = { id: b.id, score };
      }
      if (best.score >= NEAR_DUPLICATE_THRESHOLD) {
        out.push({
          row: r.row,
          kind: 'near',
          questionId: best.id,
          similarity: Math.round(best.score * 100) / 100,
        });
      }
    }
    return out;
  }

  async update(id: string, dto: UpdateQuestionDto, actorId: string) {
    const existing = await this.getById(id);
    if (
      existing.status === QuestionStatus.PUBLISHED ||
      existing.status === QuestionStatus.RETIRED
    ) {
      throw new BadRequestException(
        'Unpublish or restore to draft/review before editing published/retired questions',
      );
    }

    const type = dto.type ? normalizeType(dto.type) : existing.type;
    const difficulty = dto.difficulty
      ? normalizeDifficulty(dto.difficulty)
      : existing.difficulty;
    const examId = dto.examId ?? existing.examId;
    const subjectId =
      dto.subjectId === undefined ? existing.subjectId : dto.subjectId;
    const topicId = dto.topicId === undefined ? existing.topicId : dto.topicId;
    await this.assertTaxonomy(
      examId,
      subjectId ?? undefined,
      topicId ?? undefined,
    );

    const stem = dto.stem
      ? requireLocalizedText(dto.stem, 'stem')
      : (existing.stem as Record<string, string>);
    // Switching to a typed type drops the old options.
    const replaceOptions =
      dto.options !== undefined ||
      ((isTypedType(type) || isWrittenType(type)) &&
        existing.options.length > 0);
    const options = dto.options
      ? this.normalizeOptions(dto.options)
      : replaceOptions
        ? []
        : existing.options.map((o) => ({
            key: o.key,
            text: o.text as Record<string, string>,
            isCorrect: o.isCorrect,
            sortOrder: o.sortOrder,
          }));
    const rawSpec =
      dto.answerSpec === undefined ? existing.answerSpec : dto.answerSpec;

    validateAnswerShape(type, options, rawSpec);
    const answerSpec = storedAnswerSpec(type, rawSpec);

    const nextStatus =
      existing.status === QuestionStatus.APPROVED
        ? QuestionStatus.REVIEW
        : existing.status;

    const updated = await this.prisma.$transaction(async (tx) => {
      if (replaceOptions) {
        await tx.questionOption.deleteMany({ where: { questionId: id } });
      }

      await tx.question.update({
        where: { id },
        data: {
          examId,
          subjectId,
          topicId,
          type,
          difficulty,
          locale: dto.locale ?? existing.locale,
          stem,
          textHash: questionTextHash(stem),
          explanation:
            dto.explanation === undefined
              ? undefined
              : dto.explanation
                ? requireLocalizedText(dto.explanation, 'explanation')
                : Prisma.DbNull,
          year: dto.year === undefined ? undefined : dto.year,
          source: dto.source === undefined ? undefined : dto.source,
          ...provenanceData(dto),
          isPremium: dto.isPremium ?? existing.isPremium,
          answerSpec: answerSpec ?? Prisma.DbNull,
          status: nextStatus,
          ...(options.length && replaceOptions
            ? {
                options: {
                  create: options.map((o, i) => ({
                    key: o.key,
                    text: o.text,
                    isCorrect: o.isCorrect,
                    sortOrder: o.sortOrder ?? i + 1,
                  })),
                },
              }
            : {}),
        },
      });

      if (dto.tags) {
        await this.syncTags(tx, id, dto.tags);
      }

      return tx.question.findUniqueOrThrow({
        where: { id },
        include: questionInclude,
      });
    });

    await this.audit.log({
      actorId,
      action: 'QUESTION_UPDATED',
      entityType: 'Question',
      entityId: id,
      before: this.snapshot(existing),
      after: this.snapshot(updated),
    });

    return updated;
  }

  async softDelete(id: string, actorId: string) {
    const existing = await this.getById(id);
    const deleted = await this.prisma.question.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        deletedBy: actorId,
        status:
          existing.status === QuestionStatus.PUBLISHED
            ? QuestionStatus.RETIRED
            : existing.status,
      },
      include: questionInclude,
    });

    await this.audit.log({
      actorId,
      action: 'QUESTION_DELETED',
      entityType: 'Question',
      entityId: id,
      before: this.snapshot(existing),
      after: this.snapshot(deleted),
    });

    return { deleted: true, id };
  }

  async submitForReview(id: string, actorId: string) {
    return this.transition(id, actorId, {
      from: [QuestionStatus.DRAFT],
      to: QuestionStatus.REVIEW,
      action: 'QUESTION_SUBMITTED_FOR_REVIEW',
      validateDraft: true,
    });
  }

  async approve(id: string, actorId: string) {
    return this.transition(id, actorId, {
      from: [QuestionStatus.REVIEW],
      to: QuestionStatus.APPROVED,
      action: 'QUESTION_APPROVED',
      validateDraft: true,
      setReviewedBy: true,
    });
  }

  async publish(id: string, actorId: string) {
    const existing = await this.getById(id);
    if (existing.status !== QuestionStatus.APPROVED) {
      throw new BadRequestException('Only approved questions can be published');
    }

    const options = existing.options.map((o) => ({
      key: o.key,
      text: o.text as Record<string, string>,
      isCorrect: o.isCorrect,
      sortOrder: o.sortOrder,
    }));
    assertPublishable({
      type: existing.type,
      stem: existing.stem,
      explanation: existing.explanation,
      examId: existing.examId,
      options,
      answerSpec: existing.answerSpec,
    });

    const published = await this.prisma.question.update({
      where: { id },
      data: {
        status: QuestionStatus.PUBLISHED,
        publishedAt: existing.publishedAt ?? new Date(),
        reviewedById: existing.reviewedById ?? actorId,
      },
      include: questionInclude,
    });

    await this.audit.log({
      actorId,
      action: 'QUESTION_PUBLISHED',
      entityType: 'Question',
      entityId: id,
      before: this.snapshot(existing),
      after: this.snapshot(published),
    });

    return published;
  }

  /**
   * Publishes many questions, walking each through the same steps as the
   * single actions. A question that can't be published keeps its status.
   */
  async bulkPublish(ids: string[], actorId: string) {
    let published = 0;
    const failed: Array<{ id: string; message: string }> = [];
    // One at a time: a batch of 100 must not exhaust the database pool.
    for (const id of new Set(ids)) {
      try {
        await this.publishFromAnyStage(id, actorId);
        published += 1;
      } catch (error) {
        // Anything that isn't a rule about this question is a real fault.
        if (!(error instanceof HttpException)) throw error;
        failed.push({ id, message: error.message });
      }
    }
    return { published, failed };
  }

  private async publishFromAnyStage(id: string, actorId: string) {
    const existing = await this.getById(id);
    if (existing.status === QuestionStatus.PUBLISHED) {
      throw new BadRequestException('Already published');
    }
    if (existing.status === QuestionStatus.RETIRED) {
      throw new BadRequestException('Retired questions cannot be published');
    }
    // Check before the first transition, so a refused question doesn't move.
    assertPublishable({
      type: existing.type,
      stem: existing.stem,
      explanation: existing.explanation,
      examId: existing.examId,
      answerSpec: existing.answerSpec,
      options: existing.options.map((o) => ({
        key: o.key,
        text: o.text as Record<string, string>,
        isCorrect: o.isCorrect,
        sortOrder: o.sortOrder,
      })),
    });
    if (existing.status === QuestionStatus.DRAFT) {
      await this.submitForReview(id, actorId);
    }
    if (existing.status !== QuestionStatus.APPROVED) {
      await this.approve(id, actorId);
    }
    await this.publish(id, actorId);
  }

  async unpublish(id: string, actorId: string) {
    return this.transition(id, actorId, {
      from: [QuestionStatus.PUBLISHED],
      to: QuestionStatus.APPROVED,
      action: 'QUESTION_UNPUBLISHED',
      clearPublishedAt: false,
    });
  }

  async archive(id: string, actorId: string) {
    return this.transition(id, actorId, {
      from: [
        QuestionStatus.DRAFT,
        QuestionStatus.REVIEW,
        QuestionStatus.APPROVED,
        QuestionStatus.PUBLISHED,
      ],
      to: QuestionStatus.RETIRED,
      action: 'QUESTION_ARCHIVED',
    });
  }

  private async transition(
    id: string,
    actorId: string,
    opts: {
      from: QuestionStatus[];
      to: QuestionStatus;
      action: string;
      validateDraft?: boolean;
      setReviewedBy?: boolean;
      clearPublishedAt?: boolean;
    },
  ) {
    const existing = await this.getById(id);
    if (!opts.from.includes(existing.status)) {
      throw new BadRequestException(
        `Cannot move question from ${existing.status} to ${opts.to}`,
      );
    }

    if (opts.validateDraft) {
      const options = existing.options.map((o) => ({
        key: o.key,
        text: o.text as Record<string, string>,
        isCorrect: o.isCorrect,
        sortOrder: o.sortOrder,
      }));
      validateAnswerShape(existing.type, options, existing.answerSpec);
      requireLocalizedText(existing.stem, 'stem');
    }

    const updated = await this.prisma.question.update({
      where: { id },
      data: {
        status: opts.to,
        ...(opts.setReviewedBy ? { reviewedById: actorId } : {}),
        ...(opts.clearPublishedAt ? { publishedAt: null } : {}),
      },
      include: questionInclude,
    });

    await this.audit.log({
      actorId,
      action: opts.action,
      entityType: 'Question',
      entityId: id,
      before: this.snapshot(existing),
      after: this.snapshot(updated),
    });

    return updated;
  }

  private normalizeOptions(
    options: Array<{
      key: string;
      text: unknown;
      isCorrect: boolean;
      sortOrder?: number;
    }>,
  ): QuestionOptionInput[] {
    return options.map((o, i) => ({
      key: o.key.trim().toUpperCase(),
      text: requireLocalizedText(o.text, `options[${i}].text`),
      isCorrect: Boolean(o.isCorrect),
      sortOrder: o.sortOrder ?? i + 1,
    }));
  }

  private async assertTaxonomy(
    examId: string,
    subjectId?: string,
    topicId?: string,
  ) {
    const exam = await this.prisma.exam.findFirst({
      where: { id: examId, deletedAt: null },
    });
    if (!exam) throw new BadRequestException('Invalid examId');

    if (subjectId) {
      const subject = await this.prisma.subject.findFirst({
        where: { id: subjectId, examId, deletedAt: null },
      });
      if (!subject) {
        throw new BadRequestException('Invalid subjectId for exam');
      }
    }

    if (topicId) {
      if (!subjectId) {
        throw new BadRequestException('topicId requires subjectId');
      }
      const topic = await this.prisma.topic.findFirst({
        where: { id: topicId, subjectId, deletedAt: null },
      });
      if (!topic) {
        throw new BadRequestException('Invalid topicId for subject');
      }
    }
  }

  private async syncTags(
    tx: Prisma.TransactionClient,
    questionId: string,
    tags: string[],
  ) {
    const slugs = [
      ...new Set(
        tags
          .map((t) =>
            t
              .trim()
              .toLowerCase()
              .replace(/[^a-z0-9-]+/g, '-')
              .replace(/^-|-$/g, ''),
          )
          .filter(Boolean),
      ),
    ];

    await tx.questionTag.deleteMany({ where: { questionId } });
    for (const slug of slugs) {
      const tag = await tx.tag.upsert({
        where: { slug },
        update: {},
        create: {
          slug,
          name: { en: slug },
        },
      });
      await tx.questionTag.create({
        data: { questionId, tagId: tag.id },
      });
    }
  }

  private resolveSort(sort?: string): Prisma.QuestionOrderByWithRelationInput {
    // Accepts field_dir (old admin) and field:dir (admin list contract).
    switch (sort?.replace(':', '_')) {
      case 'createdAt_asc':
        return { createdAt: 'asc' };
      case 'difficulty_asc':
        return { difficulty: 'asc' };
      case 'difficulty_desc':
        return { difficulty: 'desc' };
      case 'status_asc':
        return { status: 'asc' };
      case 'updatedAt_asc':
        return { updatedAt: 'asc' };
      case 'updatedAt_desc':
        return { updatedAt: 'desc' };
      default:
        return { updatedAt: 'desc' };
    }
  }

  private snapshot(question: {
    id: string;
    status: QuestionStatus;
    type: QuestionType;
    difficulty: QuestionDifficulty;
    examId: string;
    subjectId: string | null;
    topicId: string | null;
    stem: unknown;
    options?: Array<{ key: string; isCorrect: boolean }>;
  }) {
    return {
      id: question.id,
      status: question.status,
      type: question.type,
      difficulty: question.difficulty,
      examId: question.examId,
      subjectId: question.subjectId,
      topicId: question.topicId,
      stem: question.stem,
      correctKeys: (question.options ?? [])
        .filter((o) => o.isCorrect)
        .map((o) => o.key),
    };
  }
}
