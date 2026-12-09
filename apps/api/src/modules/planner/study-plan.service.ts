import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ContentStatus,
  PlannerItemStatus,
  Prisma,
  StudyPlanBreakKind,
  StudyPlanStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { isWeak } from '../progress/coach';
import { suggestConfidence } from './confidence';
import { buildPlanCalendar } from './plan-calendar';
import { completeFromActivity } from './plan-sync';
import { studyDay, studyDayBounds } from '../progress/learner-tracking';
import { CreateStudyPlanDto, UpdateStudyPlanDto } from './dto/study-plan.dto';
import {
  GenItem,
  GenResult,
  addDays,
  formatDay,
  generatePlan,
  parseDay,
} from './plan-generator';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
/** Items of a day are laid out from 06:00 IST, back to back, so they sort and stay inside that IST day. */
const FIRST_ITEM_HOUR = 6;
/** A calendar file past this many events is not useful and slow to import. */
const MAX_CALENDAR_ITEMS = 1500;
/** A plan this long is a mistake, not a plan. */
const MAX_PLAN_DAYS = 800;

type Localized = { en?: string; ml?: string } | null | undefined;

const textMl = (v: Localized): string => v?.ml?.trim() || '';

export const istToday = (now: Date): string =>
  formatDay(studyDay(now).getTime());

const text = (v: Localized): string => v?.en?.trim() || v?.ml?.trim() || '';

/** Turn generated items into PlannerItem rows: IST times laid out per day, English titles. */
export function toPlannerRows(
  userId: string,
  planId: string,
  items: GenItem[],
  names: {
    subject: Map<string, string>;
    topic: Map<string, string>;
    subjectMl?: Map<string, string>;
    topicMl?: Map<string, string>;
    /** Chapter id to its quiz id. */
    quiz?: Map<string, string>;
  },
): Prisma.PlannerItemCreateManyInput[] {
  const usedMin = new Map<string, number>();
  return items.map((it) => {
    const offset = usedMin.get(it.date) ?? 0;
    usedMin.set(it.date, offset + it.durationMin);
    const istMidnight = parseDay(it.date) - IST_OFFSET_MS;
    const subject = names.subject.get(it.subjectId) ?? '';
    const topic = names.topic.get(it.topicId) ?? '';
    const label = [subject, topic].filter(Boolean).join(' · ');
    const labelMl = [
      names.subjectMl?.get(it.subjectId) || subject,
      names.topicMl?.get(it.topicId) || topic,
    ]
      .filter(Boolean)
      .join(' · ');
    const quizId = it.quiz ? names.quiz?.get(it.topicId) : undefined;
    const kind = quizId
      ? ['Quiz', 'ക്വിസ്']
      : it.revision
        ? ['Revise', 'ആവർത്തനം']
        : ['Study', 'പഠനം'];
    return {
      userId,
      planId,
      titleMl: `${kind[1]}: ${labelMl}`.slice(0, 500),
      title: `${kind[0]}: ${label}`.slice(0, 500),
      scheduledAt: new Date(
        istMidnight + (FIRST_ITEM_HOUR * 60 + offset) * 60_000,
      ),
      durationMin: it.durationMin,
      revision: it.revision,
      relatedType: quizId ? 'QUIZ' : 'TOPIC',
      relatedId: quizId ?? it.topicId,
    };
  });
}

/** How long the "your plan was updated" note stays. */
const REPLAN_NOTE_MS = 3 * 86_400_000;

function recentReplan(at: Date | null | undefined, missed: number, now: Date) {
  if (!at || !missed || now.getTime() - at.getTime() > REPLAN_NOTE_MS)
    return null;
  return { at: at.toISOString(), missed };
}

@Injectable()
export class StudyPlanService {
  constructor(private readonly prisma: PrismaService) {}

  /** `sync` false is a pure read (a parent looking at a child's plan must not tick the child's items). */
  async get(userId: string, now = new Date(), sync = true) {
    const plan = await this.prisma.studyPlan.findUnique({
      where: { userId },
      include: {
        subjects: { include: { subject: { select: { name: true } } } },
        breaks: { orderBy: { fromDate: 'asc' } },
      },
    });
    if (!plan) return null;
    if (sync) await completeFromActivity(this.prisma, userId, now);
    const [total, done, suggestions] = await Promise.all([
      this.prisma.plannerItem.count({ where: { planId: plan.id } }),
      this.prisma.plannerItem.count({
        where: { planId: plan.id, status: PlannerItemStatus.DONE },
      }),
      this.confidenceSuggestions(userId, plan.subjects),
    ]);
    const today = istToday(now);
    const exams = plan.subjects
      .map((s) => (s.examDate ? formatDay(s.examDate.getTime()) : null))
      .filter((d): d is string => !!d && d >= today)
      .sort();
    const endsOn = formatDay(plan.endsOn.getTime());
    return {
      id: plan.id,
      examId: plan.examId,
      status: plan.status,
      weekdayHours: plan.weekdayHours,
      holidayHours: plan.holidayHours,
      saturdayHoliday: plan.saturdayHoliday,
      restDay: plan.restDay ?? null,
      autoReplan: recentReplan(plan.replannedAt, plan.replannedMissed, now),
      startsOn: formatDay(plan.startsOn.getTime()),
      endsOn,
      subjects: plan.subjects.map((s) => ({
        subjectId: s.subjectId,
        name: s.subject.name,
        confidence: s.confidence,
        examDate: s.examDate ? formatDay(s.examDate.getTime()) : null,
      })),
      breaks: plan.breaks.map((b) => ({
        kind: b.kind,
        fromDate: formatDay(b.fromDate.getTime()),
        toDate: formatDay(b.toDate.getTime()),
      })),
      progress: {
        total,
        done,
        percent: total === 0 ? 0 : Math.round((done / total) * 100),
      },
      daysLeft: Math.max(
        0,
        Math.round(
          (parseDay(exams[0] ?? endsOn) - parseDay(today)) / 86_400_000,
        ),
      ),
      nextExamDate: exams[0] ?? null,
      suggestions,
    };
  }

  async create(userId: string, dto: CreateStudyPlanDto, now = new Date()) {
    const existing = await this.prisma.studyPlan.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(
        'You already have a plan. Update it instead.',
      );
    }
    const today = istToday(now);
    const startsOn = dto.startsOn ?? today;
    const endsOn = this.resolveEndsOn(dto.endsOn, dto.subjects);
    this.checkWindow(startsOn, endsOn, dto.subjects, dto.breaks ?? []);
    await this.assertSubjects(
      dto.examId,
      dto.subjects.map((s) => s.subjectId),
    );

    const plan = await this.prisma.studyPlan.create({
      data: {
        userId,
        examId: dto.examId,
        weekdayHours: dto.weekdayHours,
        holidayHours: dto.holidayHours,
        saturdayHoliday: dto.saturdayHoliday ?? false,
        restDay: dto.restDay ?? null,
        startsOn: new Date(`${startsOn}T00:00:00.000Z`),
        endsOn: new Date(`${endsOn}T00:00:00.000Z`),
        subjects: {
          create: dto.subjects.map((s) => ({
            subjectId: s.subjectId,
            confidence: s.confidence,
            examDate: s.examDate
              ? new Date(`${s.examDate}T00:00:00.000Z`)
              : null,
          })),
        },
        breaks: {
          create: (dto.breaks ?? []).map((b) => ({
            kind: b.kind,
            fromDate: new Date(`${b.fromDate}T00:00:00.000Z`),
            toDate: new Date(`${b.toDate}T00:00:00.000Z`),
          })),
        },
      },
      select: { id: true },
    });
    const warnings = await this.regenerate(userId, plan.id, today);
    return { plan: await this.get(userId, now), warnings };
  }

  async update(userId: string, dto: UpdateStudyPlanDto, now = new Date()) {
    const plan = await this.findOwned(userId);
    const today = istToday(now);

    const subjects =
      dto.subjects ??
      plan.subjects.map((s) => ({
        subjectId: s.subjectId,
        confidence: s.confidence,
        examDate: s.examDate ? formatDay(s.examDate.getTime()) : undefined,
      }));
    const breaks =
      dto.breaks ??
      plan.breaks.map((b) => ({
        kind: b.kind,
        fromDate: formatDay(b.fromDate.getTime()),
        toDate: formatDay(b.toDate.getTime()),
      }));
    const startsOn = formatDay(plan.startsOn.getTime());
    const endsOn = dto.subjects
      ? this.resolveEndsOn(dto.endsOn, subjects)
      : (dto.endsOn ?? formatDay(plan.endsOn.getTime()));
    this.checkWindow(startsOn, endsOn, subjects, breaks);
    if (dto.subjects) {
      await this.assertSubjects(
        plan.examId,
        subjects.map((s) => s.subjectId),
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.studyPlan.update({
        where: { id: plan.id },
        data: {
          weekdayHours: dto.weekdayHours,
          holidayHours: dto.holidayHours,
          saturdayHoliday: dto.saturdayHoliday,
          restDay: dto.restDay,
          status:
            dto.paused === undefined
              ? undefined
              : dto.paused
                ? StudyPlanStatus.PAUSED
                : StudyPlanStatus.ACTIVE,
          replannedMissed: 0,
          endsOn: new Date(`${endsOn}T00:00:00.000Z`),
        },
      });
      if (dto.subjects) {
        await tx.studyPlanSubject.deleteMany({ where: { planId: plan.id } });
        await tx.studyPlanSubject.createMany({
          data: subjects.map((s) => ({
            planId: plan.id,
            subjectId: s.subjectId,
            confidence: s.confidence,
            examDate: s.examDate
              ? new Date(`${s.examDate}T00:00:00.000Z`)
              : null,
          })),
        });
      }
      if (dto.breaks) {
        await tx.studyPlanBreak.deleteMany({ where: { planId: plan.id } });
        await tx.studyPlanBreak.createMany({
          data: breaks.map((b) => ({
            planId: plan.id,
            kind: b.kind,
            fromDate: new Date(`${b.fromDate}T00:00:00.000Z`),
            toDate: new Date(`${b.toDate}T00:00:00.000Z`),
          })),
        });
      }
    });
    const paused = dto.paused ?? plan.status === StudyPlanStatus.PAUSED;
    let warnings = { subjectsWithoutTopics: 0, uncoveredTopics: 0 };
    if (paused) {
      // A paused plan keeps what was done and has nothing waiting.
      await this.prisma.plannerItem.deleteMany({
        where: { planId: plan.id, status: PlannerItemStatus.PENDING },
      });
    } else {
      const resumed = plan.status === StudyPlanStatus.PAUSED;
      warnings = await this.regenerate(userId, plan.id, today, resumed);
    }
    return { plan: await this.get(userId, now), warnings };
  }

  /**
   * What a linked parent sees: progress, exams and today's tasks. No hours, ratings or suggestions.
   * The caller has already checked the parent link.
   */
  async forParent(studentUserId: string, now = new Date()) {
    const view = await this.get(studentUserId, now, false);
    if (!view) return null;
    const { start, end } = studyDayBounds(now);
    const today = await this.prisma.plannerItem.findMany({
      where: {
        userId: studentUserId,
        planId: { not: null },
        scheduledAt: { gte: start, lt: end },
      },
      orderBy: { scheduledAt: 'asc' },
      select: { title: true, titleMl: true, status: true, durationMin: true },
    });
    return {
      status: view.status,
      progress: view.progress,
      daysLeft: view.daysLeft,
      nextExamDate: view.nextExamDate,
      subjects: view.subjects.map((s) => ({
        name: s.name,
        examDate: s.examDate,
      })),
      today: today.map((t) => ({
        title: t.title,
        titleMl: t.titleMl ?? null,
        done: t.status === PlannerItemStatus.DONE,
        durationMin: t.durationMin,
      })),
    };
  }

  /** The unfinished plan as an .ics file the learner can import into a calendar app. */
  async calendar(userId: string, now = new Date()) {
    const plan = await this.findOwned(userId);
    const items = await this.prisma.plannerItem.findMany({
      where: {
        planId: plan.id,
        status: PlannerItemStatus.PENDING,
        scheduledAt: { gte: studyDayBounds(now).start },
      },
      orderBy: { scheduledAt: 'asc' },
      take: MAX_CALENDAR_ITEMS,
      select: { id: true, title: true, scheduledAt: true, durationMin: true },
    });
    const subjects = await this.prisma.subject.findMany({
      where: { id: { in: plan.subjects.map((s) => s.subjectId) } },
      select: { id: true, name: true },
    });
    const names = new Map(
      subjects.map((s) => [s.id, text(s.name as Localized)]),
    );
    const ics = buildPlanCalendar(
      items.flatMap((i) =>
        i.scheduledAt
          ? [
              {
                id: i.id,
                title: i.title,
                start: i.scheduledAt,
                durationMin: i.durationMin ?? 30,
              },
            ]
          : [],
      ),
      plan.subjects.flatMap((s) =>
        s.examDate
          ? [
              {
                date: formatDay(s.examDate.getTime()),
                title: `Exam: ${names.get(s.subjectId) ?? ''}`.trim(),
              },
            ]
          : [],
      ),
      now,
    );
    return { filename: 'sargow-study-plan.ics', ics };
  }

  /** Tick from activity, then plan what is left from today. Missed days are planned again. */
  async replan(userId: string, now = new Date(), auto = false) {
    const plan = await this.findOwned(userId);
    if (plan.status === StudyPlanStatus.PAUSED) {
      throw new BadRequestException('Your plan is paused. Resume it first.');
    }
    await completeFromActivity(this.prisma, userId, now);
    // Counted before the rebuild removes them, so the learner can be told what moved.
    const missed = auto
      ? await this.prisma.plannerItem.count({
          where: {
            planId: plan.id,
            status: PlannerItemStatus.PENDING,
            scheduledAt: { lt: studyDayBounds(now).start },
          },
        })
      : 0;
    const warnings = await this.regenerate(
      userId,
      plan.id,
      istToday(now),
      true,
    );
    await this.prisma.studyPlan.update({
      where: { id: plan.id },
      data: { replannedAt: now, replannedMissed: missed },
    });
    return { plan: await this.get(userId, now), warnings };
  }

  /** The plan's tasks for today and the next six days, rest days included as empty days. */
  async week(userId: string, now = new Date()) {
    const plan = await this.findOwned(userId);
    await completeFromActivity(this.prisma, userId, now);
    const today = istToday(now);
    const { start } = studyDayBounds(now);
    const items = await this.prisma.plannerItem.findMany({
      where: {
        planId: plan.id,
        scheduledAt: {
          gte: start,
          lt: new Date(start.getTime() + 7 * 86_400_000),
        },
      },
      orderBy: { scheduledAt: 'asc' },
      select: {
        id: true,
        title: true,
        titleMl: true,
        status: true,
        durationMin: true,
        scheduledAt: true,
        relatedType: true,
        relatedId: true,
      },
    });
    const topics = await this.prisma.topic.findMany({
      where: {
        id: {
          in: items.flatMap((i) =>
            i.relatedType === 'TOPIC' && i.relatedId ? [i.relatedId] : [],
          ),
        },
        status: ContentStatus.PUBLISHED,
        deletedAt: null,
      },
      select: {
        id: true,
        subject: { select: { exam: { select: { slug: true } } } },
      },
    });
    const chapterRoute = new Map(
      topics.map((t) => [t.id, `/chapter/${t.subject.exam.slug}/${t.id}`]),
    );
    const route = (type: string | null, id: string | null) => {
      if (!id) return null;
      return type === 'QUIZ' ? `/quiz/${id}` : (chapterRoute.get(id) ?? null);
    };
    return Array.from({ length: 7 }, (_, n) => {
      const date = addDays(today, n);
      return {
        date,
        items: items
          .filter(
            (i) =>
              i.scheduledAt &&
              formatDay(studyDay(i.scheduledAt).getTime()) === date,
          )
          .map((i) => ({
            id: i.id,
            title: i.title,
            titleMl: i.titleMl ?? null,
            durationMin: i.durationMin,
            done: i.status === PlannerItemStatus.DONE,
            route: route(i.relatedType, i.relatedId),
          })),
      };
    });
  }

  /** Every chapter of the plan's subjects: studied, or the planned study item to tick. */
  async chapters(userId: string, now = new Date()) {
    const plan = await this.findOwned(userId);
    await completeFromActivity(this.prisma, userId, now);
    const [subjects, items] = await Promise.all([
      this.prisma.subject.findMany({
        where: {
          id: { in: plan.subjects.map((s) => s.subjectId) },
          deletedAt: null,
        },
        orderBy: { sortOrder: 'asc' },
        select: {
          id: true,
          name: true,
          topics: {
            where: { status: ContentStatus.PUBLISHED, deletedAt: null },
            orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
            select: { id: true, name: true },
          },
        },
      }),
      this.prisma.plannerItem.findMany({
        where: { planId: plan.id, revision: false, relatedType: 'TOPIC' },
        orderBy: { scheduledAt: 'asc' },
        select: { id: true, relatedId: true, status: true, scheduledAt: true },
      }),
    ]);
    const byTopic = new Map<string, typeof items>();
    for (const it of items) {
      if (!it.relatedId) continue;
      byTopic.set(it.relatedId, [...(byTopic.get(it.relatedId) ?? []), it]);
    }
    return subjects.map((s) => ({
      subjectId: s.id,
      name: s.name,
      topics: s.topics.map((t) => {
        const rows = byTopic.get(t.id) ?? [];
        const done = rows.some((r) => r.status === PlannerItemStatus.DONE);
        const next = rows.find((r) => r.status === PlannerItemStatus.PENDING);
        return {
          topicId: t.id,
          name: t.name,
          done,
          itemId: done ? null : (next?.id ?? null),
          plannedOn:
            done || !next?.scheduledAt
              ? null
              : formatDay(studyDay(next.scheduledAt).getTime()),
        };
      }),
    }));
  }

  /** Subjects where quiz accuracy disagrees with the learner's own rating. */
  private async confidenceSuggestions(
    userId: string,
    subjects: { subjectId: string; confidence: number }[],
  ) {
    const rows = await this.prisma.userTopicProgress.findMany({
      where: {
        userId,
        questionsAttempted: { gt: 0 },
        topic: { subjectId: { in: subjects.map((s) => s.subjectId) } },
      },
      select: {
        questionsAttempted: true,
        correctCount: true,
        topic: { select: { subjectId: true } },
      },
    });
    const results = new Map<string, { attempted: number; correct: number }>();
    for (const r of rows) {
      const cur = results.get(r.topic.subjectId) ?? {
        attempted: 0,
        correct: 0,
      };
      cur.attempted += r.questionsAttempted;
      cur.correct += r.correctCount;
      results.set(r.topic.subjectId, cur);
    }
    return suggestConfidence(subjects, results);
  }

  async remove(userId: string) {
    const plan = await this.findOwned(userId);
    await this.prisma.studyPlan.delete({ where: { id: plan.id } });
    return { deleted: true };
  }

  /**
   * Rebuild the plan's items from today on. Finished items and past days are kept; unfinished items
   * from today onward are replaced. Hand-made planner items (no planId) are never touched.
   */
  /** Weak by the coach's rule, or 3 or more mistakes still open. */
  private async weakTopicIds(userId: string, topicIds: string[]) {
    const [progress, cards] = await Promise.all([
      this.prisma.userTopicProgress.findMany({
        where: { userId, topicId: { in: topicIds } },
        select: {
          topicId: true,
          questionsAttempted: true,
          correctCount: true,
        },
      }),
      this.prisma.mistakeCard.findMany({
        where: {
          userId,
          resolvedAt: null,
          question: { topicId: { in: topicIds } },
        },
        select: { question: { select: { topicId: true } } },
      }),
    ]);
    const weak = new Set(
      progress
        .filter((p) => isWeak(p.correctCount, p.questionsAttempted))
        .map((p) => p.topicId),
    );
    const open = new Map<string, number>();
    for (const { question } of cards) {
      const id = question.topicId!;
      open.set(id, (open.get(id) ?? 0) + 1);
      if (open.get(id)! >= 3) weak.add(id);
    }
    return weak;
  }

  private async regenerate(
    userId: string,
    planId: string,
    today: string,
    dropMissed = false,
  ): Promise<{ subjectsWithoutTopics: number; uncoveredTopics: number }> {
    const plan = await this.prisma.studyPlan.findUniqueOrThrow({
      where: { id: planId },
      include: {
        subjects: { include: { subject: { select: { name: true } } } },
        breaks: true,
      },
    });
    const subjectIds = plan.subjects.map((s) => s.subjectId);
    const topics = await this.prisma.topic.findMany({
      where: {
        subjectId: { in: subjectIds },
        status: ContentStatus.PUBLISHED,
        deletedAt: null,
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, subjectId: true, name: true },
    });

    const doneRows = await this.prisma.plannerItem.findMany({
      where: {
        planId,
        status: PlannerItemStatus.DONE,
        revision: false,
        relatedType: 'TOPIC',
      },
      select: { relatedId: true },
    });
    const doneTopics = new Set(doneRows.map((r) => r.relatedId));

    const quizzes = await this.prisma.quiz.findMany({
      where: {
        topicId: { in: topics.map((t) => t.id) },
        // Free platform quizzes that are always open, so no learner meets a locked task.
        organizationId: null,
        quizType: { not: 'BATTLE' },
        isPremium: false,
        opensAt: null,
        closesAt: null,
        status: ContentStatus.PUBLISHED,
        deletedAt: null,
      },
      orderBy: { publishedAt: 'desc' },
      select: { id: true, topicId: true },
    });
    const weakTopics = await this.weakTopicIds(
      userId,
      topics.map((t) => t.id),
    );

    const quizByTopic = new Map<string, string>();
    for (const q of quizzes) {
      if (q.topicId && !quizByTopic.has(q.topicId))
        quizByTopic.set(q.topicId, q.id);
    }

    const result: GenResult = generatePlan({
      today,
      startsOn: formatDay(plan.startsOn.getTime()),
      endsOn: formatDay(plan.endsOn.getTime()),
      weekdayHours: plan.weekdayHours,
      holidayHours: plan.holidayHours,
      saturdayHoliday: plan.saturdayHoliday,
      restDay: plan.restDay,
      breaks: plan.breaks.map((b) => ({
        kind: b.kind,
        from: formatDay(b.fromDate.getTime()),
        to: formatDay(b.toDate.getTime()),
      })),
      subjects: plan.subjects.map((s) => ({
        subjectId: s.subjectId,
        confidence: s.confidence,
        examDate: s.examDate ? formatDay(s.examDate.getTime()) : null,
        topicIds: topics
          .filter((t) => t.subjectId === s.subjectId)
          .map((t) => t.id),
        doneTopicIds: topics
          .filter((t) => t.subjectId === s.subjectId && doneTopics.has(t.id))
          .map((t) => t.id),
        quizTopicIds: topics
          .filter((t) => t.subjectId === s.subjectId && quizByTopic.has(t.id))
          .map((t) => t.id),
        weakTopicIds: topics
          .filter((t) => t.subjectId === s.subjectId && weakTopics.has(t.id))
          .map((t) => t.id),
      })),
    });

    const rows = toPlannerRows(userId, planId, result.items, {
      subject: new Map(
        plan.subjects.map((s) => [
          s.subjectId,
          text(s.subject.name as Localized),
        ]),
      ),
      topic: new Map(topics.map((t) => [t.id, text(t.name as Localized)])),
      subjectMl: new Map(
        plan.subjects.map((s) => [
          s.subjectId,
          textMl(s.subject.name as Localized),
        ]),
      ),
      topicMl: new Map(topics.map((t) => [t.id, textMl(t.name as Localized)])),
      quiz: quizByTopic,
    });

    const from = studyDayBounds(new Date(`${today}T12:00:00.000Z`)).start;
    await this.prisma.$transaction(async (tx) => {
      // One rebuild of a plan at a time (a PATCH racing the nightly re-plan).
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`studyplan:${planId}`}))`;
      await tx.plannerItem.deleteMany({
        where: {
          planId,
          status: PlannerItemStatus.PENDING,
          // A re-plan also drops what was missed on earlier days: those hours are planned again.
          ...(dropMissed ? {} : { scheduledAt: { gte: from } }),
        },
      });
      await tx.plannerItem.createMany({ data: rows });
    });
    return {
      subjectsWithoutTopics: result.subjectsWithoutTopics.length,
      uncoveredTopics: result.uncoveredTopicIds.length,
    };
  }

  private resolveEndsOn(
    endsOn: string | undefined,
    subjects: { examDate?: string }[],
  ): string {
    const last = subjects
      .map((s) => s.examDate)
      .filter((d): d is string => !!d)
      .sort()
      .pop();
    const resolved = endsOn ?? (last ? addDays(last, -1) : undefined);
    if (!resolved) {
      throw new BadRequestException(
        'Give at least one subject exam date, or an end date for the plan.',
      );
    }
    return resolved;
  }

  private checkWindow(
    startsOn: string,
    endsOn: string,
    subjects: { examDate?: string }[],
    breaks: { kind: StudyPlanBreakKind; fromDate: string; toDate: string }[],
  ) {
    const valid = (d: string) => !Number.isNaN(parseDay(d));
    const dates = [
      startsOn,
      endsOn,
      ...subjects.flatMap((s) => (s.examDate ? [s.examDate] : [])),
      ...breaks.flatMap((b) => [b.fromDate, b.toDate]),
    ];
    if (!dates.every(valid)) throw new BadRequestException('Invalid date.');
    if (endsOn < startsOn) {
      throw new BadRequestException('The plan ends before it starts.');
    }
    const days = Math.round(
      (parseDay(endsOn) - parseDay(startsOn)) / 86_400_000,
    );
    if (days > MAX_PLAN_DAYS) {
      throw new BadRequestException(
        `A plan can be at most ${MAX_PLAN_DAYS} days.`,
      );
    }
    if (breaks.some((b) => b.toDate < b.fromDate)) {
      throw new BadRequestException('A break ends before it starts.');
    }
    if (
      subjects.length > 0 &&
      subjects.every((s) => s.examDate && s.examDate <= startsOn)
    ) {
      throw new BadRequestException('Every exam date is already past.');
    }
  }

  /** The subjects must be published and belong to the plan's track. */
  private async assertSubjects(examId: string, subjectIds: string[]) {
    const unique = [...new Set(subjectIds)];
    if (unique.length !== subjectIds.length) {
      throw new BadRequestException('A subject is listed twice.');
    }
    const exam = await this.prisma.exam.findFirst({
      where: { id: examId, status: ContentStatus.PUBLISHED, deletedAt: null },
      select: { id: true },
    });
    if (!exam) throw new NotFoundException('Class or exam not found');
    const found = await this.prisma.subject.count({
      where: {
        id: { in: unique },
        examId,
        status: ContentStatus.PUBLISHED,
        deletedAt: null,
      },
    });
    if (found !== unique.length) {
      throw new BadRequestException(
        'A subject does not belong to this class or exam.',
      );
    }
  }

  private async findOwned(userId: string) {
    const plan = await this.prisma.studyPlan.findUnique({
      where: { userId },
      include: { subjects: true, breaks: true },
    });
    if (!plan) throw new NotFoundException('No study plan yet');
    return plan;
  }
}
