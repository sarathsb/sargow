import { Injectable } from '@nestjs/common';
import {
  AssignmentStatus,
  AttemptStatus,
  SubmissionStatus,
  BatchAssignmentStatus,
  ContentStatus,
  PlannerItemStatus,
  ScheduledAssessmentStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { completeFromActivity } from '../planner/plan-sync';
import { displayStreak } from '../progress/learner-tracking';
import { setTasksDue } from './study-log';
import {
  type DailyLogView,
  type TodayTask,
  homeworkStatus,
  istDay,
  lastSevenDays,
  overdueWindowStart,
  testStatus,
  toLogView,
} from './today-tasks';

type Localized = { en?: string; ml?: string } | null;
const SUGGESTED_QUESTIONS = 10;
const MAX_OVERDUE_HOMEWORK = 20;

const pickName = (name: unknown): string => {
  const n = name as Localized;
  return n?.en ?? n?.ml ?? '';
};

type Enrollment = {
  organizationId: string;
  batchId: string;
  batch: { course: { examId: string | null } | null };
};

type Built = { tasks: TodayTask[]; dueCount: number };

@Injectable()
export class TodayService {
  constructor(private readonly prisma: PrismaService) {}

  /** The student's own Today; also stores today's `tasksDue` on the day's log. */
  async forStudent(userId: string, now: Date = new Date()) {
    const built = await this.build(userId, now);
    await setTasksDue(this.prisma, userId, now, built.dueCount);
    return this.respond(userId, now, built);
  }

  /**
   * What was due and what got done on the IST day of `at`, from ONE task list
   * (so done never exceeds due). Due: tests live that day, homework due that day,
   * overdue-window homework not submitted before the day began, planner items.
   * Done: those same tasks completed within the day (an attempt needs at least
   * one answered question). No suggested filler task. Read-only.
   */
  async taskCountsFor(
    userId: string,
    at: Date,
  ): Promise<{ due: number; done: number }> {
    const { start, end } = istDay(at);
    const batchIds = (
      await this.prisma.batchEnrollment.findMany({
        where: {
          status: BatchAssignmentStatus.ACTIVE,
          student: { userId },
          batch: { deletedAt: null },
        },
        select: { batchId: true },
      })
    ).map((e) => e.batchId);

    const [tests, homework, planner] = await Promise.all([
      this.testCounts(userId, batchIds, start, end),
      this.homeworkCounts(userId, batchIds, start, end),
      this.plannerCounts(userId, start, end),
    ]);
    return {
      due: tests.due + homework.due + planner.due,
      done: tests.done + homework.done + planner.done,
    };
  }

  private async testCounts(
    userId: string,
    batchIds: string[],
    start: Date,
    end: Date,
  ) {
    if (batchIds.length === 0) return { due: 0, done: 0 };
    const assessments = await this.prisma.scheduledAssessment.findMany({
      where: {
        batchId: { in: batchIds },
        deletedAt: null,
        status: {
          in: [
            ScheduledAssessmentStatus.SCHEDULED,
            ScheduledAssessmentStatus.LIVE,
            ScheduledAssessmentStatus.COMPLETED,
          ],
        },
        startsAt: { lt: end },
        endsAt: { gte: start },
      },
      select: { id: true },
    });
    if (assessments.length === 0) return { due: 0, done: 0 };
    const submitted = await this.prisma.attempt.findMany({
      where: {
        userId,
        scheduledAssessmentId: { in: assessments.map((a) => a.id) },
        status: {
          in: [AttemptStatus.SUBMITTED, AttemptStatus.AUTO_SUBMITTED],
        },
        submittedAt: { gte: start, lt: end },
        // An attempt that timed out untouched is not study activity.
        answers: { some: { isCorrect: { not: null } } },
      },
      select: { scheduledAssessmentId: true },
    });
    return {
      due: assessments.length,
      done: new Set(submitted.map((a) => a.scheduledAssessmentId)).size,
    };
  }

  private async homeworkCounts(
    userId: string,
    batchIds: string[],
    start: Date,
    end: Date,
  ) {
    if (batchIds.length === 0) return { due: 0, done: 0 };
    const mine = { studentProfile: { userId } };
    const base = {
      batchId: { in: batchIds },
      status: AssignmentStatus.PUBLISHED,
      deletedAt: null,
    };
    const select = {
      id: true,
      submissions: {
        where: mine,
        select: { status: true, submittedAt: true },
      },
    } as const;
    const [dueToday, overdue] = await Promise.all([
      this.prisma.assignment.findMany({
        where: { ...base, dueAt: { gte: start, lt: end } },
        select,
      }),
      this.prisma.assignment.findMany({
        where: {
          ...base,
          dueAt: { gte: overdueWindowStart(start), lt: start },
          // Submitted during the day still counts as due-and-done for it.
          submissions: {
            none: {
              ...mine,
              status: { not: SubmissionStatus.NOT_STARTED },
              submittedAt: { lt: start },
            },
          },
        },
        orderBy: { dueAt: 'desc' },
        take: MAX_OVERDUE_HOMEWORK,
        select,
      }),
    ]);
    const all = [...overdue, ...dueToday];
    const done = all.filter((a) =>
      a.submissions.some(
        (s) =>
          s.status !== SubmissionStatus.NOT_STARTED &&
          s.submittedAt !== null &&
          s.submittedAt >= start &&
          s.submittedAt < end,
      ),
    );
    return { due: all.length, done: done.length };
  }

  private async plannerCounts(userId: string, start: Date, end: Date) {
    const items = await this.prisma.plannerItem.findMany({
      where: { userId, scheduledAt: { gte: start, lt: end } },
      select: { status: true },
    });
    return {
      due: items.length,
      done: items.filter((p) => p.status === PlannerItemStatus.DONE).length,
    };
  }

  /** The same view for a parent. Read-only: never writes the child's log. */
  async forChild(studentUserId: string, now: Date = new Date()) {
    const built = await this.build(studentUserId, now);
    const base = await this.respond(studentUserId, now, built);
    const student = await this.prisma.user.findUnique({
      where: { id: studentUserId },
      select: { displayName: true },
    });
    const weak = base.log.weakTopicIds.length
      ? await this.prisma.topic.findMany({
          where: {
            id: { in: base.log.weakTopicIds },
            status: ContentStatus.PUBLISHED,
            deletedAt: null,
          },
          select: { id: true, name: true },
        })
      : [];
    return {
      child: { studentUserId, displayName: student?.displayName ?? null },
      ...base,
      pendingHomework: base.tasks
        .filter((t) => t.kind === 'HOMEWORK' && t.status !== 'DONE')
        .map((t) => ({
          id: t.id,
          title: t.title,
          dueAt: t.dueAt,
          orgId: t.orgId as string,
        })),
      weakTopics: weak.map((t) => ({ id: t.id, name: pickName(t.name) })),
    };
  }

  /** 7 IST days ending today, oldest first; days without a log are zeros. */
  async weekFor(
    userId: string,
    now: Date = new Date(),
  ): Promise<DailyLogView[]> {
    const days = lastSevenDays(now);
    const rows = await this.prisma.dailyStudyLog.findMany({
      where: {
        userId,
        date: {
          gte: new Date(`${days[0]}T00:00:00.000Z`),
          lte: new Date(`${days[6]}T00:00:00.000Z`),
        },
      },
    });
    const byDate = new Map(
      rows.map((r) => [r.date.toISOString().slice(0, 10), r]),
    );
    return days.map((d) => toLogView(d, byDate.get(d)));
  }

  private async respond(userId: string, now: Date, built: Built) {
    const { date, day } = istDay(now);
    const [row, streak] = await Promise.all([
      this.prisma.dailyStudyLog.findUnique({
        where: { userId_date: { userId, date: day } },
      }),
      this.prisma.userStreak.findUnique({ where: { userId } }),
    ]);
    // The stored tasksDue is only a copy; today's truth is what was computed.
    const log = { ...toLogView(date, row), tasksDue: built.dueCount };
    return {
      date,
      tasks: built.tasks,
      log,
      streak: displayStreak(streak, now),
    };
  }

  private async build(
    userId: string,
    now: Date,
    withSuggestion = true,
  ): Promise<Built> {
    const { start, end } = istDay(now);
    const enrollments: Enrollment[] =
      await this.prisma.batchEnrollment.findMany({
        where: {
          status: BatchAssignmentStatus.ACTIVE,
          student: { userId },
          batch: { deletedAt: null },
        },
        select: {
          organizationId: true,
          batchId: true,
          batch: { select: { course: { select: { examId: true } } } },
        },
      });
    const batchIds = enrollments.map((e) => e.batchId);

    const [tests, homework, planner] = await Promise.all([
      this.testTasks(userId, batchIds, start, end, now),
      this.homeworkTasks(userId, batchIds, start, end, now),
      this.plannerTasks(userId, start, end, now),
    ]);
    const tasks = [...tests, ...homework, ...planner];
    const dueCount = tasks.length;
    if (withSuggestion && tasks.length === 0) {
      const suggested = await this.suggestedTask(userId, enrollments);
      if (suggested) tasks.push(suggested);
    }
    return { tasks, dueCount };
  }

  private async testTasks(
    userId: string,
    batchIds: string[],
    start: Date,
    end: Date,
    now: Date,
  ): Promise<TodayTask[]> {
    if (batchIds.length === 0) return [];
    const assessments = await this.prisma.scheduledAssessment.findMany({
      where: {
        batchId: { in: batchIds },
        deletedAt: null,
        status: {
          in: [
            ScheduledAssessmentStatus.SCHEDULED,
            ScheduledAssessmentStatus.LIVE,
            ScheduledAssessmentStatus.COMPLETED,
          ],
        },
        startsAt: { lt: end },
        endsAt: { gte: start },
      },
      orderBy: { startsAt: 'asc' },
      select: { id: true, organizationId: true, title: true, endsAt: true },
    });
    if (assessments.length === 0) return [];
    const attempts = await this.prisma.attempt.findMany({
      where: {
        userId,
        scheduledAssessmentId: { in: assessments.map((a) => a.id) },
      },
      select: { scheduledAssessmentId: true, status: true },
    });
    return assessments.map((a) => ({
      id: a.id,
      kind: 'TEST' as const,
      title: a.title,
      dueAt: a.endsAt.toISOString(),
      status: testStatus(
        attempts
          .filter((t) => t.scheduledAssessmentId === a.id)
          .map((t) => t.status),
        a.endsAt,
        now,
      ),
      route: '/institute/exams',
      orgId: a.organizationId,
    }));
  }

  private async homeworkTasks(
    userId: string,
    batchIds: string[],
    start: Date,
    end: Date,
    now: Date,
  ): Promise<TodayTask[]> {
    if (batchIds.length === 0) return [];
    const mine = { studentProfile: { userId } };
    const base = {
      batchId: { in: batchIds },
      status: AssignmentStatus.PUBLISHED,
      deletedAt: null,
    };
    const select = {
      id: true,
      organizationId: true,
      title: true,
      dueAt: true,
      submissions: { where: mine, select: { status: true } },
    } as const;
    // Today's homework is queried on its own so old overdue items can never crowd it out.
    const overdueStart = overdueWindowStart(now);
    const [dueToday, overdue] = await Promise.all([
      this.prisma.assignment.findMany({
        where: { ...base, dueAt: { gte: start, lt: end } },
        orderBy: { dueAt: 'asc' },
        select,
      }),
      this.prisma.assignment.findMany({
        where: {
          ...base,
          dueAt: { gte: overdueStart, lt: start },
          submissions: { none: { ...mine, status: { not: 'NOT_STARTED' } } },
        },
        orderBy: { dueAt: 'desc' },
        take: MAX_OVERDUE_HOMEWORK,
        select,
      }),
    ]);
    const assignments = [...overdue.reverse(), ...dueToday];
    return assignments.map((a) => ({
      id: a.id,
      kind: 'HOMEWORK' as const,
      title: a.title,
      dueAt: a.dueAt.toISOString(),
      status: homeworkStatus(
        a.submissions.map((s) => s.status),
        a.dueAt,
        now,
      ),
      route: '/institute',
      orgId: a.organizationId,
    }));
  }

  private async plannerTasks(
    userId: string,
    start: Date,
    end: Date,
    now: Date,
  ): Promise<TodayTask[]> {
    // Chapters touched today tick their plan items first, so the list is already up to date.
    await completeFromActivity(this.prisma, userId, now);
    const items = await this.prisma.plannerItem.findMany({
      where: { userId, scheduledAt: { gte: start, lt: end } },
      orderBy: { scheduledAt: 'asc' },
      select: {
        id: true,
        title: true,
        titleMl: true,
        scheduledAt: true,
        status: true,
        relatedType: true,
        relatedId: true,
      },
    });
    const routes = await this.chapterRoutes(
      items.flatMap((p) =>
        p.relatedType === 'TOPIC' && p.relatedId ? [p.relatedId] : [],
      ),
    );
    return items.map((p) => ({
      id: p.id,
      kind: 'PLANNER' as const,
      title: p.title,
      ...(p.titleMl ? { titleMl: p.titleMl } : {}),
      dueAt: p.scheduledAt ? p.scheduledAt.toISOString() : null,
      status:
        p.status === PlannerItemStatus.DONE
          ? ('DONE' as const)
          : ('TODO' as const),
      route:
        p.relatedType === 'QUIZ' && p.relatedId
          ? `/quiz/${p.relatedId}`
          : (p.relatedId && routes.get(p.relatedId)) || '/planner',
    }));
  }

  /** Topic id to its chapter screen; topics that are gone or unpublished are left out. */
  private async chapterRoutes(
    topicIds: string[],
  ): Promise<Map<string, string>> {
    if (topicIds.length === 0) return new Map();
    const topics = await this.prisma.topic.findMany({
      where: {
        id: { in: topicIds },
        status: ContentStatus.PUBLISHED,
        deletedAt: null,
      },
      select: {
        id: true,
        subject: { select: { exam: { select: { slug: true } } } },
      },
    });
    return new Map(
      topics.map((t) => [t.id, `/chapter/${t.subject.exam.slug}/${t.id}`]),
    );
  }

  /** 10 questions from the last touched chapter, else the enrolled or own track's first. */
  private async suggestedTask(
    userId: string,
    enrollments: Enrollment[],
  ): Promise<TodayTask | null> {
    const topic = await this.pickTopic(userId, enrollments);
    if (!topic) return null;
    const quiz = await this.prisma.quiz.findFirst({
      where: {
        topicId: topic.id,
        organizationId: null,
        quizType: { not: 'BATTLE' },
        status: ContentStatus.PUBLISHED,
        deletedAt: null,
      },
      orderBy: { publishedAt: 'desc' },
      select: { id: true },
    });
    return {
      id: `suggested-${topic.id}`,
      kind: 'SUGGESTED',
      title: `${SUGGESTED_QUESTIONS} questions: ${pickName(topic.name)}`,
      dueAt: null,
      status: 'TODO',
      route: quiz
        ? `/quiz/${quiz.id}`
        : `/chapter/${topic.subject.exam.slug}/${topic.id}`,
    };
  }

  private async pickTopic(userId: string, enrollments: Enrollment[]) {
    const select = {
      id: true,
      name: true,
      subject: { select: { exam: { select: { slug: true } } } },
    } as const;
    const published = { status: ContentStatus.PUBLISHED, deletedAt: null };

    const recent = await this.prisma.dailyStudyLog.findMany({
      where: { userId, topicIds: { isEmpty: false } },
      orderBy: { date: 'desc' },
      take: 1,
      select: { topicIds: true },
    });
    const lastIds = recent[0]?.topicIds ?? [];
    if (lastIds.length) {
      const t = await this.prisma.topic.findFirst({
        where: { id: { in: lastIds }, ...published },
        select,
      });
      if (t) return t;
    }

    const prefs = await this.prisma.userPreference.findUnique({
      where: { userId },
      select: { preferredExamIds: true },
    });
    const examIds = [
      ...enrollments
        .map((e) => e.batch.course?.examId)
        .filter((id): id is string => !!id),
      ...(prefs?.preferredExamIds?.[0] ? [prefs.preferredExamIds[0]] : []),
    ];
    for (const examId of examIds) {
      const t = await this.prisma.topic.findFirst({
        where: { ...published, subject: { examId, ...published } },
        orderBy: [{ subject: { sortOrder: 'asc' } }, { sortOrder: 'asc' }],
        select,
      });
      if (t) return t;
    }
    return null;
  }
}
