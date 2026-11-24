import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  AssignmentStatus,
  BatchAssignmentStatus,
  NotificationKind,
  ScheduledAssessmentStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import {
  type NotificationRows,
  NotificationsService,
} from '../notifications/notifications.service';
import { batchScopeWhere } from '../organizations/tenant-scope';
import type { TenantContext } from '../organizations/tenant.service';
import {
  type StudentTaskStatus,
  type TeacherTaskKind,
  isFinished,
  nudgeKey,
  parseTaskId,
  scorePct,
  teacherStatus,
} from './nudge';
import { isQuietHour } from './quiet-hours';
import {
  homeworkStatus,
  istDay,
  overdueWindowStart,
  testStatus,
} from './today-tasks';

type TaskDef = {
  taskId: string;
  kind: TeacherTaskKind;
  batchId: string;
  title: string;
  dueAt: Date;
  /** Homework only: the assignment's maximum marks. */
  maxMarks?: number;
};

type Student = { studentProfileId: string; userId: string; name: string };
type Cell = { status: StudentTaskStatus; scorePct: number | null };

const SUBMITTED = ['SUBMITTED', 'AUTO_SUBMITTED'];
const NUDGE_ENTITY = 'DailyNudge';
const TEST_STATUSES = [
  ScheduledAssessmentStatus.SCHEDULED,
  ScheduledAssessmentStatus.LIVE,
  ScheduledAssessmentStatus.COMPLETED,
];

@Injectable()
export class TeacherTodayService {
  private readonly logger = new Logger(TeacherTodayService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Today's tasks per batch in the caller's scope, with finished / not started / stuck counts. */
  async overview(
    organizationId: string,
    tenant: TenantContext,
    now: Date = new Date(),
  ) {
    const batches = await this.prisma.batch.findMany({
      where: {
        AND: [batchScopeWhere(tenant)],
        organizationId,
        deletedAt: null,
      },
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    });
    const batchIds = batches.map((b) => b.id);
    if (batchIds.length === 0) return { batches: [] };

    const [tasks, students] = await Promise.all([
      this.todaysTasks(organizationId, batchIds, now),
      this.studentsOf(organizationId, batchIds),
    ]);
    const grid = await this.evaluate(tasks, students, now);

    return {
      batches: batches.map((b) => {
        const mine = students.filter((s) => s.batchId === b.id);
        return {
          id: b.id,
          name: b.name,
          tasks: tasks
            .filter((t) => t.batchId === b.id)
            .map((t) => {
              const cells = mine.map(
                (s) => grid.get(s.studentProfileId)?.get(t.taskId) as Cell,
              );
              return {
                id: t.taskId,
                kind: t.kind,
                title: t.title,
                dueAt: t.dueAt.toISOString(),
                finished: cells.filter((c) => isFinished(c.status)).length,
                notStarted: cells.filter(
                  (c) => c.status === 'NOT_STARTED' || c.status === 'OVERDUE',
                ).length,
                stuck: cells.filter((c) => c.status === 'STUCK').length,
              };
            }),
        };
      }),
    };
  }

  /** Every student of one in-scope batch with their status on each of today's tasks. */
  async batchDetail(
    organizationId: string,
    batchId: string,
    tenant: TenantContext,
    now: Date = new Date(),
  ) {
    await this.scopedBatch(organizationId, batchId, tenant);
    const [tasks, students] = await Promise.all([
      this.todaysTasks(organizationId, [batchId], now),
      this.studentsOf(organizationId, [batchId]),
    ]);
    const grid = await this.evaluate(tasks, students, now);
    return {
      students: students.map((s) => ({
        studentProfileId: s.studentProfileId,
        name: s.name,
        tasks: tasks.map((t) => {
          const cell = grid.get(s.studentProfileId)?.get(t.taskId) as Cell;
          return {
            taskId: t.taskId,
            status: cell.status,
            scorePct: cell.scorePct,
          };
        }),
      })),
    };
  }

  /**
   * Reminds students who have not finished a task. One IN_APP row (plus push) per
   * student; its `data.nudgeKey` is the durable once-per-IST-day dedupe record.
   */
  async nudge(
    organizationId: string,
    dto: { taskId: string; studentProfileIds?: string[] },
    tenant: TenantContext,
    now: Date = new Date(),
  ) {
    const task = await this.scopedTask(organizationId, dto.taskId, tenant, now);

    if (isQuietHour(now)) {
      throw new ConflictException({
        code: 'QUIET_HOURS',
        message: 'Nudges are paused from 10 pm to 7 am IST',
      });
    }

    const students = await this.studentsOf(organizationId, [task.batchId]);
    const grid = await this.evaluate([task], students, now);
    const eligible = new Map(
      students
        .filter(
          (s) =>
            !isFinished(
              (grid.get(s.studentProfileId)?.get(task.taskId) as Cell).status,
            ),
        )
        .map((s) => [s.studentProfileId, s]),
    );

    const requested = dto.studentProfileIds
      ? [...new Set(dto.studentProfileIds)]
      : [...eligible.keys()];
    const targets = requested.filter((id) => eligible.has(id));
    let skipped = requested.length - targets.length;

    // The advisory lock serialises nudges of one task, so the dedupe check and the
    // row inserts are atomic; pushes go out after commit, never inside the lock.
    const keyOf = (id: string) => nudgeKey(task.taskId, id, now);
    const inserted: NotificationRows[] = [];
    const created = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${task.taskId}))`;
      const done = targets.length
        ? await tx.notification.findMany({
            where: {
              organizationId,
              relatedEntityType: NUDGE_ENTITY,
              relatedEntityId: task.taskId,
              createdAt: { gte: istDay(now).start },
              OR: targets.map((id) => ({
                data: { path: ['nudgeKey'], equals: keyOf(id) },
              })),
            },
            select: { data: true },
          })
        : [];
      const already = new Set(
        done.map((n) => (n.data as { nudgeKey?: string } | null)?.nudgeKey),
      );
      let fresh = 0;
      for (const id of targets) {
        if (already.has(keyOf(id))) continue;
        inserted.push(
          await this.notifications.createNotificationRows(tx, {
            organizationId,
            userIds: [(eligible.get(id) as Student).userId],
            kind:
              task.kind === 'TEST'
                ? NotificationKind.EXAM_REMINDER
                : NotificationKind.GENERAL,
            title: { en: task.title, ml: 'ഓർമ്മപ്പെടുത്തൽ' },
            body: {
              en:
                task.kind === 'TEST'
                  ? 'Your teacher is waiting for you to take this test.'
                  : 'Your teacher is waiting for your homework.',
              ml: `${task.title} പൂർത്തിയാക്കാൻ ടീച്ചർ ആവശ്യപ്പെടുന്നു`,
            },
            relatedEntityType: NUDGE_ENTITY,
            relatedEntityId: task.taskId,
            data: {
              type: 'nudge',
              taskId: task.taskId,
              nudgeKey: keyOf(id),
              route: '/home',
            },
          }),
        );
        fresh += 1;
      }
      return fresh;
    });
    const sent = created;
    skipped += targets.length - created;

    for (const rows of inserted) {
      try {
        await this.notifications.pushForRows(rows);
      } catch (err) {
        this.logger.warn(
          `Nudge push failed for ${task.taskId}: ${(err as Error).message}`,
        );
      }
    }
    return { sent, skipped };
  }

  /** Scope lives in the where: a batch outside the caller's scope is a 404. */
  private async scopedBatch(
    organizationId: string,
    batchId: string,
    tenant: TenantContext,
  ) {
    const batch = await this.prisma.batch.findFirst({
      where: {
        AND: [{ id: batchId }, batchScopeWhere(tenant)],
        organizationId,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!batch) throw new NotFoundException('Batch not found');
    return batch;
  }

  private async scopedTask(
    organizationId: string,
    taskId: string,
    tenant: TenantContext,
    now: Date,
  ): Promise<TaskDef> {
    const { start, end } = istDay(now);
    const parsed = parseTaskId(taskId);
    if (!parsed) throw new NotFoundException('Task not found');
    const batch = { AND: [batchScopeWhere(tenant)], deletedAt: null };

    if (parsed.kind === 'TEST') {
      const a = await this.prisma.scheduledAssessment.findFirst({
        where: {
          id: parsed.id,
          organizationId,
          deletedAt: null,
          status: { in: TEST_STATUSES },
          startsAt: { lt: end },
          endsAt: { gte: start },
          batch,
        },
        select: { batchId: true, title: true, endsAt: true },
      });
      if (!a) throw new NotFoundException('Task not found');
      return {
        taskId,
        kind: 'TEST',
        batchId: a.batchId,
        title: a.title,
        dueAt: a.endsAt,
      };
    }
    const h = await this.prisma.assignment.findFirst({
      where: {
        id: parsed.id,
        organizationId,
        deletedAt: null,
        status: AssignmentStatus.PUBLISHED,
        dueAt: { gte: overdueWindowStart(now), lt: end },
        batch,
      },
      select: { batchId: true, title: true, dueAt: true, maxMarks: true },
    });
    if (!h) throw new NotFoundException('Task not found');
    return {
      taskId,
      kind: 'HOMEWORK',
      batchId: h.batchId,
      title: h.title,
      dueAt: h.dueAt,
      maxMarks: h.maxMarks,
    };
  }

  /** Live / ending-today tests, then homework due today or overdue within the window. */
  private async todaysTasks(
    organizationId: string,
    batchIds: string[],
    now: Date,
  ): Promise<TaskDef[]> {
    const { start, end } = istDay(now);
    const [assessments, assignments] = await Promise.all([
      this.prisma.scheduledAssessment.findMany({
        where: {
          organizationId,
          batchId: { in: batchIds },
          deletedAt: null,
          status: { in: TEST_STATUSES },
          startsAt: { lt: end },
          endsAt: { gte: start },
        },
        orderBy: { startsAt: 'asc' },
        select: { id: true, batchId: true, title: true, endsAt: true },
      }),
      this.prisma.assignment.findMany({
        where: {
          organizationId,
          batchId: { in: batchIds },
          status: AssignmentStatus.PUBLISHED,
          deletedAt: null,
          dueAt: { gte: overdueWindowStart(now), lt: end },
        },
        orderBy: { dueAt: 'asc' },
        select: {
          id: true,
          batchId: true,
          title: true,
          dueAt: true,
          maxMarks: true,
        },
      }),
    ]);
    return [
      ...assessments.map((a) => ({
        taskId: `TEST:${a.id}`,
        kind: 'TEST' as const,
        batchId: a.batchId,
        title: a.title,
        dueAt: a.endsAt,
      })),
      ...assignments.map((h) => ({
        taskId: `HOMEWORK:${h.id}`,
        kind: 'HOMEWORK' as const,
        batchId: h.batchId,
        title: h.title,
        dueAt: h.dueAt,
        maxMarks: h.maxMarks,
      })),
    ];
  }

  private async studentsOf(organizationId: string, batchIds: string[]) {
    const rows = await this.prisma.batchEnrollment.findMany({
      where: {
        organizationId,
        batchId: { in: batchIds },
        status: BatchAssignmentStatus.ACTIVE,
      },
      orderBy: { student: { user: { displayName: 'asc' } } },
      select: {
        batchId: true,
        studentProfileId: true,
        student: {
          select: { userId: true, user: { select: { displayName: true } } },
        },
      },
    });
    return rows.map((r) => ({
      batchId: r.batchId,
      studentProfileId: r.studentProfileId,
      userId: r.student.userId,
      name: r.student.user?.displayName ?? '',
    }));
  }

  /** studentProfileId -> taskId -> status, for each student's own batch tasks. */
  private async evaluate(
    tasks: TaskDef[],
    students: Array<Student & { batchId: string }>,
    now: Date,
  ) {
    const grid = new Map<string, Map<string, Cell>>();
    for (const s of students) grid.set(s.studentProfileId, new Map());
    if (tasks.length === 0 || students.length === 0) return grid;

    const tests = tasks.filter((t) => t.kind === 'TEST');
    const homework = tasks.filter((t) => t.kind === 'HOMEWORK');
    const refId = (t: TaskDef) => t.taskId.split(':')[1];

    const [attempts, submissions] = await Promise.all([
      tests.length
        ? this.prisma.attempt.findMany({
            where: {
              scheduledAssessmentId: { in: tests.map(refId) },
              userId: { in: students.map((s) => s.userId) },
              status: { in: [...SUBMITTED, 'IN_PROGRESS'] as never[] },
            },
            select: {
              userId: true,
              scheduledAssessmentId: true,
              status: true,
              score: true,
              maxScore: true,
              submittedAt: true,
            },
          })
        : [],
      homework.length
        ? this.prisma.assignmentSubmission.findMany({
            where: {
              assignmentId: { in: homework.map(refId) },
              studentProfileId: { in: students.map((s) => s.studentProfileId) },
            },
            select: {
              assignmentId: true,
              studentProfileId: true,
              status: true,
              marksAwarded: true,
            },
          })
        : [],
    ]);

    for (const s of students) {
      const row = grid.get(s.studentProfileId) as Map<string, Cell>;
      for (const t of tasks.filter((x) => x.batchId === s.batchId)) {
        row.set(
          t.taskId,
          t.kind === 'TEST'
            ? this.testCell(t, refId(t), s, attempts, now)
            : this.homeworkCell(t, refId(t), s, submissions, now),
        );
      }
    }
    return grid;
  }

  private testCell(
    task: TaskDef,
    assessmentId: string,
    student: Student,
    attempts: Array<{
      userId: string;
      scheduledAssessmentId: string | null;
      status: string;
      score: unknown;
      maxScore: unknown;
      submittedAt: Date | null;
    }>,
    now: Date,
  ): Cell {
    const mine = attempts.filter(
      (a) =>
        a.userId === student.userId && a.scheduledAssessmentId === assessmentId,
    );
    const base = testStatus(
      mine.map((a) => a.status),
      task.dueAt,
      now,
    );
    const latest = mine
      .filter((a) => SUBMITTED.includes(a.status))
      .sort(
        (a, b) =>
          (b.submittedAt?.getTime() ?? 0) - (a.submittedAt?.getTime() ?? 0),
      )[0];
    const pct = latest ? scorePct(latest.score, latest.maxScore) : null;
    return {
      status: teacherStatus(base, pct, 'TEST'),
      scorePct: latest ? pct : null,
    };
  }

  private homeworkCell(
    task: TaskDef,
    assignmentId: string,
    student: Student,
    submissions: Array<{
      assignmentId: string;
      studentProfileId: string;
      status: string;
      marksAwarded: number | null;
    }>,
    now: Date,
  ): Cell {
    const mine = submissions.filter(
      (s) =>
        s.assignmentId === assignmentId &&
        s.studentProfileId === student.studentProfileId,
    );
    const base = homeworkStatus(
      mine.map((s) => s.status),
      task.dueAt,
      now,
    );
    const graded = mine.find((s) => s.marksAwarded !== null);
    return {
      status: teacherStatus(base, null, 'HOMEWORK'),
      scorePct:
        base === 'DONE' && graded
          ? scorePct(graded.marksAwarded, task.maxMarks)
          : null,
    };
  }
}
