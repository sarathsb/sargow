import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, QuestionStatus } from '@prisma/client';
import { pageMeta, paginate } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { can, type Caller } from '../content-admin/content-admin.service';
import { CONTENT } from '../content-admin/content-registry';
import { availableActions } from '../content-admin/content-workflow';
import type {
  AssessmentKind,
  GenerateDto,
  QuestionPickerQueryDto,
  SaveAssessmentDto,
  SaveItemsDto,
} from './dto';
import { isWrittenType, QUIZZABLE } from '../written/written-spec';

const PREFIX = { quizzes: 'QUIZ', mocks: 'MOCK_TEST' } as const;
const ENTITY = { quizzes: 'Quiz', mocks: 'MockTest' } as const;

const questionSelect = {
  id: true,
  stem: true,
  type: true,
  difficulty: true,
  status: true,
  year: true,
  source: true,
  topic: { select: { id: true, name: true } },
  subject: { select: { id: true, name: true } },
} satisfies Prisma.QuestionSelect;

/** Quiz and mock-test builder: settings, sections, question picking and rules. */
@Injectable()
export class AssessmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private need(caller: Caller, permission: string) {
    if (!can(caller, permission))
      throw new ForbiddenException(`You need ${permission}`);
  }

  private async load(kind: AssessmentKind, id: string) {
    const row =
      kind === 'quizzes'
        ? await this.prisma.quiz.findFirst({
            where: { id, deletedAt: null, organizationId: null },
          })
        : await this.prisma.mockTest.findFirst({
            where: { id, deletedAt: null },
          });
    if (!row) throw new NotFoundException('Not found');
    return row;
  }

  private settings(kind: AssessmentKind, dto: SaveAssessmentDto) {
    const date = (v: string | null | undefined) =>
      v === undefined ? undefined : v === null ? null : new Date(v);
    if (
      dto.opensAt &&
      dto.closesAt &&
      new Date(dto.opensAt) >= new Date(dto.closesAt)
    ) {
      throw new BadRequestException('The window must open before it closes');
    }
    const data: Record<string, unknown> = {
      title: dto.title,
      description: dto.description === null ? Prisma.JsonNull : dto.description,
      slug: dto.slug,
      examId: dto.examId,
      isPremium: dto.isPremium,
      durationSec: dto.durationSec,
      negativeMark: dto.negativeMark,
      maxAttempts: dto.maxAttempts,
      opensAt: date(dto.opensAt),
      closesAt: date(dto.closesAt),
      buildRules: dto.buildRules,
    };
    if (kind === 'quizzes') {
      // The app shows a daily quiz only on its date, so a daily quiz without one is never seen.
      if (dto.isDaily === true && !dto.dailyDate)
        throw new BadRequestException('A daily quiz needs its date');
      if (dto.isDaily === false && dto.dailyDate === undefined)
        dto.dailyDate = null;
      if (dto.quizType === 'CURRENT_AFFAIRS' && !dto.dailyDate)
        throw new BadRequestException('A current affairs quiz needs its date');
      if (dto.paperType || dto.paperYear)
        throw new BadRequestException('Paper type is for mock tests');
      Object.assign(data, {
        subjectId: dto.subjectId,
        topicId: dto.topicId,
        quizType: dto.quizType,
        isDaily: dto.isDaily,
        dailyDate: date(dto.dailyDate),
      });
    } else if (
      dto.subjectId ||
      dto.topicId ||
      dto.quizType ||
      dto.isDaily !== undefined
    ) {
      throw new BadRequestException(
        'Mock tests cover a whole exam; subject, chapter and quiz type are for quizzes',
      );
    } else {
      Object.assign(data, {
        paperType: dto.paperType,
        paperYear: dto.paperYear,
      });
    }
    return Object.fromEntries(
      Object.entries(data).filter(([, v]) => v !== undefined),
    );
  }

  async create(kind: AssessmentKind, dto: SaveAssessmentDto, caller: Caller) {
    this.need(caller, 'quiz.create');
    if (!dto.title || !dto.slug)
      throw new BadRequestException('Title and slug are required');
    if (kind === 'mocks' && (!dto.examId || !dto.durationSec)) {
      throw new BadRequestException(
        'A mock test needs an exam and a time limit',
      );
    }
    const data = this.settings(kind, dto);
    // A new quiz goes to the end of the admin-chosen order.
    const last =
      kind === 'quizzes'
        ? await this.prisma.quiz.aggregate({ _max: { sortOrder: true } })
        : null;
    try {
      const row =
        kind === 'quizzes'
          ? await this.prisma.quiz.create({
              data: {
                ...(data as Prisma.QuizUncheckedCreateInput),
                sortOrder: (last?._max.sortOrder ?? 0) + 1,
              },
            })
          : await this.prisma.mockTest.create({
              data: data as Prisma.MockTestUncheckedCreateInput,
            });
      await this.log(kind, 'CREATED', row.id, undefined, row, caller);
      return row;
    } catch (e) {
      throw this.slugConflict(e);
    }
  }

  async update(
    kind: AssessmentKind,
    id: string,
    dto: SaveAssessmentDto,
    caller: Caller,
  ) {
    this.need(caller, 'quiz.create');
    const before = await this.load(kind, id);
    if (before.status === 'PUBLISHED' && !can(caller, 'quiz.publish')) {
      throw new ForbiddenException('Changing a live test needs quiz.publish');
    }
    const data = this.settings(kind, dto);
    try {
      const after =
        kind === 'quizzes'
          ? await this.prisma.quiz.update({ where: { id }, data })
          : await this.prisma.mockTest.update({ where: { id }, data });
      await this.log(kind, 'UPDATED', id, before, after, caller);
      return after;
    } catch (e) {
      throw this.slugConflict(e);
    }
  }

  /** Settings, sections and questions, for the builder. */
  async detail(kind: AssessmentKind, id: string, caller: Caller) {
    this.need(caller, 'question.read');
    const row = await this.load(kind, id);
    const [sections, items, attempts] = await Promise.all([
      this.prisma.assessmentSection.findMany({
        where: kind === 'quizzes' ? { quizId: id } : { mockTestId: id },
        orderBy: { sortOrder: 'asc' },
      }),
      kind === 'quizzes'
        ? this.prisma.quizQuestion.findMany({
            where: { quizId: id },
            orderBy: { sortOrder: 'asc' },
            include: { question: { select: questionSelect } },
          })
        : this.prisma.mockTestQuestion.findMany({
            where: { mockTestId: id },
            orderBy: { sortOrder: 'asc' },
            include: { question: { select: questionSelect } },
          }),
      this.prisma.attempt.count({
        where: kind === 'quizzes' ? { quizId: id } : { mockTestId: id },
      }),
    ]);
    const perms = CONTENT[kind].perms;
    return {
      ...row,
      attempts,
      actions: availableActions(
        row.status,
        (p) => can(caller, perms[p]),
        Boolean(row.scheduledAt),
      ),
      sections: sections.map((s) => ({
        ...s,
        questions: items
          .filter((i) => i.sectionId === s.id)
          .map((i) => ({ marks: i.marks, question: i.question })),
      })),
      // Questions saved before sections existed.
      unsectioned: items
        .filter((i) => !i.sectionId)
        .map((i) => ({ marks: i.marks, question: i.question })),
    };
  }

  /** Replaces sections and questions. Locked once live or attempted, so results stay comparable. */
  async saveItems(
    kind: AssessmentKind,
    id: string,
    dto: SaveItemsDto,
    caller: Caller,
  ) {
    this.need(caller, 'quiz.create');
    const row = await this.load(kind, id);
    if (row.status === 'PUBLISHED')
      throw new ConflictException('Unpublish it before changing questions');
    const attempts = await this.prisma.attempt.count({
      where: kind === 'quizzes' ? { quizId: id } : { mockTestId: id },
    });
    if (attempts)
      throw new ConflictException(
        'Learners have attempted it; duplicate it to make changes',
      );

    const ids = dto.sections.flatMap((s) =>
      s.questions.map((q) => q.questionId),
    );
    if (new Set(ids).size !== ids.length)
      throw new BadRequestException('A question is added twice');
    if (!ids.length) throw new BadRequestException('Add at least one question');
    const found = await this.prisma.question.findMany({
      where: { id: { in: ids }, deletedAt: null },
      select: { id: true, status: true, examId: true, type: true },
    });
    const byId = new Map(found.map((q) => [q.id, q]));
    const problems = ids.flatMap((qid) => {
      const q = byId.get(qid);
      if (!q) return [`${qid} not found`];
      if (q.status !== QuestionStatus.PUBLISHED)
        return [`${qid} is not published`];
      if (isWrittenType(q.type))
        return [`${qid} is a written question; those are practised, not tested`];
      if (row.examId && q.examId !== row.examId)
        return [`${qid} belongs to another exam`];
      return [];
    });
    if (problems.length)
      throw new BadRequestException(
        `Fix these questions: ${problems.slice(0, 5).join('; ')}`,
      );

    const totalMarks = dto.sections.reduce(
      (t, s) => t + s.questions.reduce((a, q) => a + q.marks, 0),
      0,
    );
    const owner = kind === 'quizzes' ? { quizId: id } : { mockTestId: id };
    await this.prisma.$transaction(async (tx) => {
      if (kind === 'quizzes')
        await tx.quizQuestion.deleteMany({ where: { quizId: id } });
      else await tx.mockTestQuestion.deleteMany({ where: { mockTestId: id } });
      await tx.assessmentSection.deleteMany({ where: owner });
      let order = 0;
      for (const [si, s] of dto.sections.entries()) {
        const section = await tx.assessmentSection.create({
          data: {
            ...owner,
            title: s.title,
            sortOrder: si,
            durationSec: s.durationSec ?? null,
          },
        });
        const rows = s.questions.map((q) => ({
          questionId: q.questionId,
          marks: q.marks,
          sortOrder: order++,
          sectionId: section.id,
        }));
        if (kind === 'quizzes')
          await tx.quizQuestion.createMany({
            data: rows.map((r) => ({ ...r, quizId: id })),
          });
        else
          await tx.mockTestQuestion.createMany({
            data: rows.map((r) => ({ ...r, mockTestId: id })),
          });
      }
      if (kind === 'quizzes')
        await tx.quiz.update({ where: { id }, data: { totalMarks } });
      else await tx.mockTest.update({ where: { id }, data: { totalMarks } });
    });
    await this.log(
      kind,
      'QUESTIONS_SET',
      id,
      undefined,
      { sections: dto.sections.length, questions: ids.length, totalMarks },
      caller,
    );
    return this.detail(kind, id, caller);
  }

  /** Published questions for the picker, filtered to the assessment's exam. */
  async pickerQuestions(
    kind: AssessmentKind,
    id: string,
    q: QuestionPickerQueryDto,
    caller: Caller,
  ) {
    this.need(caller, 'question.read');
    const row = await this.load(kind, id);
    const { skip, take, page, limit } = paginate(q.page, q.limit);
    const search = q.search?.trim();
    const where: Prisma.QuestionWhereInput = {
      deletedAt: null,
      status: QuestionStatus.PUBLISHED,
      ...QUIZZABLE,
      ...(row.examId ? { examId: row.examId } : {}),
      ...(q.subjectId ? { subjectId: q.subjectId } : {}),
      ...(q.topicId ? { topicId: q.topicId } : {}),
      ...(q.difficulty ? { difficulty: q.difficulty } : {}),
      ...(search
        ? {
            OR: (['en', 'ml', 'hi'] as const).map((l) => ({
              stem: { path: [l], string_contains: search },
            })),
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.question.findMany({
        where,
        skip,
        take,
        orderBy: { updatedAt: 'desc' },
        select: questionSelect,
      }),
      this.prisma.question.count({ where }),
    ]);
    return { items, meta: pageMeta(total, page, limit) };
  }

  /**
   * Picks published questions by rules (chapter/subject and difficulty mix).
   * Returns a proposal only; nothing is saved until the builder saves.
   */
  async generate(
    kind: AssessmentKind,
    id: string,
    dto: GenerateDto,
    caller: Caller,
    random = Math.random,
  ) {
    this.need(caller, 'quiz.create');
    const row = await this.load(kind, id);
    const taken = new Set(dto.excludeIds ?? []);
    const out: Array<{
      rule: number;
      requested: number;
      questions: Array<
        Prisma.QuestionGetPayload<{ select: typeof questionSelect }>
      >;
    }> = [];
    for (const [i, rule] of dto.rules.entries()) {
      const pool = await this.prisma.question.findMany({
        where: {
          deletedAt: null,
          status: QuestionStatus.PUBLISHED,
          ...QUIZZABLE,
          ...(row.examId ? { examId: row.examId } : {}),
          ...(rule.subjectId ? { subjectId: rule.subjectId } : {}),
          ...(rule.topicId ? { topicId: rule.topicId } : {}),
          ...(rule.difficulty ? { difficulty: rule.difficulty } : {}),
          ...(rule.paperCode ? { paperCode: rule.paperCode } : {}),
          id: { notIn: [...taken] },
        },
        orderBy: rule.paperCode
          ? [{ paperQuestionNo: 'asc' }, { createdAt: 'asc' }]
          : undefined,
        select: { id: true },
        take: 3000,
      });
      // Fisher–Yates on the candidate ids, then take what the rule asks for.
      const ids = pool.map((p) => p.id);
      for (let k = ids.length - 1; !rule.paperCode && k > 0; k--) {
        const j = Math.floor(random() * (k + 1));
        [ids[k], ids[j]] = [ids[j], ids[k]];
      }
      const picked = ids.slice(0, rule.count);
      picked.forEach((p) => taken.add(p));
      const questions = picked.length
        ? await this.prisma.question.findMany({
            where: { id: { in: picked } },
            select: questionSelect,
          })
        : [];
      if (rule.paperCode) {
        questions.sort((a, b) => picked.indexOf(a.id) - picked.indexOf(b.id));
      }
      out.push({ rule: i, requested: rule.count, questions });
    }
    return {
      groups: out,
      shortfall: out.reduce(
        (t, g) => t + Math.max(0, g.requested - g.questions.length),
        0,
      ),
    };
  }

  /** Copies settings, sections and questions into a new draft. */
  async duplicate(kind: AssessmentKind, id: string, caller: Caller) {
    this.need(caller, 'quiz.create');
    const d = await this.detail(kind, id, caller);
    const suffix = Math.random().toString(36).slice(2, 6);
    const {
      id: _id,
      status: _s,
      publishedAt: _p,
      scheduledAt: _sc,
      createdAt: _c,
      updatedAt: _u,
      deletedAt: _d,
      attempts: _a,
      actions: _ac,
      sections,
      unsectioned,
      totalMarks: _t,
      ...rest
    } = d as Record<string, unknown> & {
      sections: typeof d.sections;
      unsectioned: typeof d.unsectioned;
    };
    void [_id, _s, _p, _sc, _c, _u, _d, _a, _ac, _t];
    const base = {
      ...rest,
      slug: `${String(rest.slug).slice(0, 110)}-copy-${suffix}`,
      description: rest.description ?? Prisma.JsonNull,
      buildRules: rest.buildRules ?? Prisma.JsonNull,
    };
    if (kind === 'quizzes')
      delete (base as Record<string, unknown>).organizationId;
    const created =
      kind === 'quizzes'
        ? await this.prisma.quiz.create({
            data: base as Prisma.QuizUncheckedCreateInput,
          })
        : await this.prisma.mockTest.create({
            data: base as Prisma.MockTestUncheckedCreateInput,
          });
    await this.log(kind, 'CREATED', created.id, undefined, created, caller);
    const all = [
      ...sections,
      ...(unsectioned.length
        ? [
            {
              title: { en: 'Questions' },
              durationSec: null,
              questions: unsectioned,
            },
          ]
        : []),
    ];
    if (all.some((s) => s.questions.length)) {
      await this.saveItems(
        kind,
        created.id,
        {
          sections: all
            .filter((s) => s.questions.length)
            .map((s) => ({
              title: s.title as Record<string, string>,
              durationSec: s.durationSec,
              questions: s.questions.map((q) => ({
                questionId: q.question.id,
                marks: q.marks,
              })),
            })),
        },
        caller,
      );
    }
    return created;
  }

  private slugConflict(e: unknown) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === 'P2002'
    ) {
      return new ConflictException('That slug is already used');
    }
    return e;
  }

  private log(
    kind: AssessmentKind,
    verb: string,
    id: string,
    before: unknown,
    after: unknown,
    caller: Caller,
  ) {
    return this.audit.log({
      actorId: caller.id,
      action: `${PREFIX[kind]}_${verb}`,
      entityType: ENTITY[kind],
      entityId: id,
      before,
      after,
      ipAddress: caller.ip,
    });
  }
}
