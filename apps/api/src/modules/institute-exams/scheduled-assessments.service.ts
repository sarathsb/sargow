import { createAttemptOnce } from '../quizzes/create-attempt-once';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  OrganizationMemberRole,
  Prisma,
  QuestionStatus,
  ScheduledAssessmentStatus,
} from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { RemindersService } from '../notifications/reminders.service';
import type { TenantContext } from '../organizations/tenant.service';
import {
  assertBatchAccess,
  assertBranchAccess,
  isOrgWide,
} from '../organizations/tenant-scope';
import { QuizzesService } from '../quizzes/quizzes.service';
import {
  AssessmentQueryDto,
  CreateScheduledAssessmentDto,
  SubmitAssessmentDto,
  UpdateScheduledAssessmentDto,
} from './dto/institute-exam.dto';
import {
  maxScoreFor,
  servableRows,
  servedSet,
  toPlayable,
} from '../quizzes/served-questions';
import { QUIZZABLE } from '../written/written-spec';

@Injectable()
export class ScheduledAssessmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly quizzes: QuizzesService,
    private readonly reminders: RemindersService,
  ) {}

  private isStaffLike(role: OrganizationMemberRole) {
    const roles: OrganizationMemberRole[] = [
      OrganizationMemberRole.OWNER,
      OrganizationMemberRole.ADMIN,
      OrganizationMemberRole.TEACHER,
      OrganizationMemberRole.STAFF,
    ];
    return roles.includes(role);
  }

  private async staffVisibleBatchIds(
    organizationId: string,
    tenant: TenantContext,
  ) {
    if (tenant.scope.kind === 'BATCH') return tenant.scope.batchIds;
    if (tenant.scope.kind === 'BRANCH') {
      const batches = await this.prisma.batch.findMany({
        where: {
          organizationId,
          deletedAt: null,
          branchId: { in: tenant.scope.branchIds },
        },
        select: { id: true },
      });
      return batches.map((b) => b.id);
    }
    return null; // org-wide
  }

  private effectiveStatus(
    status: ScheduledAssessmentStatus,
    startsAt: Date,
    endsAt: Date,
  ): ScheduledAssessmentStatus {
    if (
      status === ScheduledAssessmentStatus.DRAFT ||
      status === ScheduledAssessmentStatus.ARCHIVED ||
      status === ScheduledAssessmentStatus.COMPLETED
    ) {
      return status;
    }
    const now = Date.now();
    if (now < startsAt.getTime()) return ScheduledAssessmentStatus.SCHEDULED;
    if (now > endsAt.getTime()) return ScheduledAssessmentStatus.COMPLETED;
    return ScheduledAssessmentStatus.LIVE;
  }

  async list(
    organizationId: string,
    tenant: TenantContext,
    query: AssessmentQueryDto = {},
  ) {
    const where: Prisma.ScheduledAssessmentWhereInput = {
      organizationId,
      deletedAt: null,
      ...(query.batchId ? { batchId: query.batchId } : {}),
      ...(query.status
        ? { status: query.status as ScheduledAssessmentStatus }
        : {}),
    };

    if (!this.isStaffLike(tenant.role)) {
      where.status = { not: ScheduledAssessmentStatus.DRAFT };
      const batchIds = await this.enrolledBatchIds(
        organizationId,
        tenant.userId,
      );
      where.batchId = query.batchId
        ? batchIds.includes(query.batchId)
          ? query.batchId
          : '00000000-0000-0000-0000-000000000000'
        : { in: batchIds };
    } else {
      const scoped = await this.staffVisibleBatchIds(organizationId, tenant);
      if (scoped) {
        where.batchId = query.batchId
          ? scoped.includes(query.batchId)
            ? query.batchId
            : '00000000-0000-0000-0000-000000000000'
          : { in: scoped };
      }
    }

    const items = await this.prisma.scheduledAssessment.findMany({
      where,
      include: {
        batch: { select: { id: true, name: true, code: true } },
        course: { select: { id: true, name: true, code: true } },
        quiz: {
          select: {
            id: true,
            totalMarks: true,
            negativeMark: true,
            durationSec: true,
            _count: { select: { questions: true } },
          },
        },
        _count: { select: { attempts: true } },
      },
      orderBy: { startsAt: 'desc' },
    });

    return items.map((item) => ({
      ...item,
      effectiveStatus: this.effectiveStatus(
        item.status,
        item.startsAt,
        item.endsAt,
      ),
    }));
  }

  async get(organizationId: string, id: string, tenant: TenantContext) {
    const item = await this.prisma.scheduledAssessment.findFirst({
      where: { id, organizationId, deletedAt: null },
      include: {
        batch: true,
        course: true,
        quiz: {
          include: {
            _count: { select: { questions: true } },
          },
        },
      },
    });
    if (!item) throw new NotFoundException('Scheduled assessment not found');

    if (!this.isStaffLike(tenant.role)) {
      if (item.status === ScheduledAssessmentStatus.DRAFT) {
        throw new ForbiddenException('Assessment not available');
      }
      if (
        !(await this.studentInBatch(
          organizationId,
          tenant.userId,
          item.batchId,
        ))
      ) {
        throw new ForbiddenException('Not eligible for this assessment');
      }
    }

    return {
      ...item,
      effectiveStatus: this.effectiveStatus(
        item.status,
        item.startsAt,
        item.endsAt,
      ),
      serverNow: new Date().toISOString(),
    };
  }

  async create(
    organizationId: string,
    dto: CreateScheduledAssessmentDto,
    actorId: string,
  ) {
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    if (endsAt <= startsAt) {
      throw new BadRequestException('endsAt must be after startsAt');
    }

    const batch = await this.prisma.batch.findFirst({
      where: { id: dto.batchId, organizationId, deletedAt: null },
    });
    if (!batch) throw new BadRequestException('Batch not in organization');

    if (dto.courseId) {
      const course = await this.prisma.course.findFirst({
        where: { id: dto.courseId, organizationId, deletedAt: null },
      });
      if (!course) throw new BadRequestException('Course not in organization');
    }

    const questionIds = dto.questions.map((q) => q.questionId);
    const questions = await this.prisma.question.findMany({
      where: {
        id: { in: questionIds },
        status: QuestionStatus.PUBLISHED,
        deletedAt: null,
        ...QUIZZABLE,
      },
    });
    if (questions.length !== questionIds.length) {
      throw new BadRequestException(
        'All questions must exist, be PUBLISHED and not written questions',
      );
    }

    const totalMarks = dto.questions.reduce(
      (sum, q) => sum + (q.marks ?? 1),
      0,
    );
    const staff = await this.prisma.staffProfile.findFirst({
      where: { organizationId, userId: actorId },
    });

    const created = await this.prisma.$transaction(async (tx) => {
      const quiz = await tx.quiz.create({
        data: {
          organizationId,
          slug: `inst-${organizationId.slice(0, 8)}-${randomUUID().slice(0, 8)}`,
          title: { en: dto.title.trim() },
          description: dto.description ? { en: dto.description } : undefined,
          quizType: 'INSTITUTE',
          status: 'PUBLISHED',
          isPremium: false,
          durationSec: dto.durationSec,
          totalMarks,
          negativeMark:
            dto.negativeMark != null
              ? new Prisma.Decimal(dto.negativeMark)
              : undefined,
          publishedAt: new Date(),
          questions: {
            create: dto.questions.map((q, index) => ({
              questionId: q.questionId,
              marks: q.marks ?? 1,
              sortOrder: index + 1,
            })),
          },
        },
      });

      return tx.scheduledAssessment.create({
        data: {
          organizationId,
          batchId: dto.batchId,
          courseId: dto.courseId,
          quizId: quiz.id,
          title: dto.title.trim(),
          description: dto.description,
          instructions: dto.instructions,
          startsAt,
          endsAt,
          durationSec: dto.durationSec,
          maxAttempts: dto.maxAttempts ?? 1,
          status: ScheduledAssessmentStatus.DRAFT,
          staffProfileId: staff?.id,
          createdByUserId: actorId,
        },
        include: {
          quiz: { include: { _count: { select: { questions: true } } } },
          batch: { select: { id: true, name: true, code: true } },
        },
      });
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'SCHEDULED_ASSESSMENT_CREATED',
      entityType: 'ScheduledAssessment',
      entityId: created.id,
      after: created,
    });
    return created;
  }

  async update(
    organizationId: string,
    id: string,
    dto: UpdateScheduledAssessmentDto,
    actorId: string,
  ) {
    const existing = await this.prisma.scheduledAssessment.findFirst({
      where: { id, organizationId, deletedAt: null },
    });
    if (!existing)
      throw new NotFoundException('Scheduled assessment not found');

    const startsAt = dto.startsAt ? new Date(dto.startsAt) : existing.startsAt;
    const endsAt = dto.endsAt ? new Date(dto.endsAt) : existing.endsAt;
    if (endsAt <= startsAt) {
      throw new BadRequestException('endsAt must be after startsAt');
    }

    const nextStatus = dto.status as ScheduledAssessmentStatus | undefined;
    const updated = await this.prisma.scheduledAssessment.update({
      where: { id },
      data: {
        title: dto.title?.trim(),
        description: dto.description,
        instructions: dto.instructions,
        startsAt: dto.startsAt ? startsAt : undefined,
        endsAt: dto.endsAt ? endsAt : undefined,
        durationSec: dto.durationSec,
        status: nextStatus,
        publishedAt:
          nextStatus === ScheduledAssessmentStatus.SCHEDULED ||
          nextStatus === ScheduledAssessmentStatus.LIVE
            ? (existing.publishedAt ?? new Date())
            : undefined,
      },
    });

    if (dto.durationSec) {
      await this.prisma.quiz.update({
        where: { id: existing.quizId },
        data: { durationSec: dto.durationSec },
      });
    }

    await this.audit.log({
      actorId,
      organizationId,
      action: 'SCHEDULED_ASSESSMENT_UPDATED',
      entityType: 'ScheduledAssessment',
      entityId: id,
      before: existing,
      after: updated,
    });
    return updated;
  }

  async start(organizationId: string, id: string, tenant: TenantContext) {
    const assessment = await this.requirePlayable(organizationId, id, tenant);
    const effective = this.effectiveStatus(
      assessment.status,
      assessment.startsAt,
      assessment.endsAt,
    );
    const inProgress = await this.prisma.attempt.findFirst({
      where: {
        userId: tenant.userId,
        scheduledAssessmentId: id,
        status: 'IN_PROGRESS',
      },
    });
    const deadline = (startedAt: Date, durationSec = assessment.durationSec) =>
      new Date(
        Math.min(
          assessment.endsAt.getTime(),
          startedAt.getTime() + durationSec * 1000,
        ),
      );
    if (
      inProgress &&
      Date.now() >=
        deadline(
          inProgress.startedAt,
          inProgress.durationSec ?? undefined,
        ).getTime()
    ) {
      return this.quizzes.submitAttempt(tenant.userId, inProgress.id, [], {
        forceAuto: true,
        expectedQuizId: assessment.quizId,
      });
    }
    if (effective !== ScheduledAssessmentStatus.LIVE) {
      throw new ForbiddenException(
        `Assessment is not LIVE (current: ${effective})`,
      );
    }

    const priorCount = await this.prisma.attempt.count({
      where: {
        userId: tenant.userId,
        scheduledAssessmentId: id,
        status: { in: ['SUBMITTED', 'AUTO_SUBMITTED'] },
      },
    });
    if (priorCount >= assessment.maxAttempts) {
      throw new ForbiddenException('Maximum attempts reached');
    }

    const questions = await this.prisma.quizQuestion.findMany({
      where: { quizId: assessment.quizId },
      orderBy: { sortOrder: 'asc' },
      include: {
        question: {
          include: {
            options: {
              select: {
                id: true,
                key: true,
                text: true,
                sortOrder: true,
              },
              orderBy: { sortOrder: 'asc' },
            },
          },
        },
      },
    });
    if (inProgress) {
      const savedAnswers = await this.prisma.attemptAnswer.findMany({
        where: { attemptId: inProgress.id },
        select: { questionId: true, selectedKeys: true, markedForReview: true },
      });
      return {
        attempt: inProgress,
        questions: toPlayable(servedSet(questions, inProgress.metadata)),
        savedAnswers,
        endsAt: deadline(
          inProgress.startedAt,
          inProgress.durationSec ?? undefined,
        ).toISOString(),
        resumed: true,
        serverNow: new Date().toISOString(),
        scheduledAssessmentId: id,
        assessmentWindow: {
          startsAt: assessment.startsAt,
          endsAt: assessment.endsAt,
        },
      };
    }

    const served = servableRows(questions);

    const { attempt, created } = await createAttemptOnce(
      this.prisma,
      `attempt:${tenant.userId}:sa:${id}`,
      {
        userId: tenant.userId,
        scheduledAssessmentId: id,
        status: 'IN_PROGRESS',
      },
      {
        userId: tenant.userId,
        quizId: assessment.quizId,
        scheduledAssessmentId: id,
        type: 'QUIZ',
        status: 'IN_PROGRESS',
        maxScore: maxScoreFor(questions, served, assessment.quiz.totalMarks),
        durationSec: assessment.durationSec,
        metadata: {
          organizationId,
          scheduledAssessmentId: id,
          questionIds: served.map((q) => q.questionId),
        },
      },
    );

    return {
      attempt,
      questions: toPlayable(servedSet(questions, attempt.metadata)),
      savedAnswers: [],
      endsAt: deadline(attempt.startedAt).toISOString(),
      // False when a parallel start created it a moment earlier.
      resumed: !created,
      serverNow: new Date().toISOString(),
      scheduledAssessmentId: id,
      assessmentWindow: {
        startsAt: assessment.startsAt,
        endsAt: assessment.endsAt,
      },
    };
  }

  async submit(
    organizationId: string,
    id: string,
    dto: SubmitAssessmentDto,
    tenant: TenantContext,
  ) {
    const assessment = await this.requirePlayable(organizationId, id, tenant);
    const attempt = await this.prisma.attempt.findFirst({
      where: {
        id: dto.attemptId,
        userId: tenant.userId,
        scheduledAssessmentId: id,
        status: { in: ['IN_PROGRESS', 'SUBMITTED', 'AUTO_SUBMITTED'] },
      },
      orderBy: { startedAt: 'desc' },
    });
    if (!attempt) throw new NotFoundException('Assessment attempt not found');
    const closed = Date.now() >= assessment.endsAt.getTime();
    return this.quizzes.submitAttempt(
      tenant.userId,
      attempt.id,
      closed ? [] : dto.answers,
      {
        expectedQuizId: assessment.quizId,
        forceAuto: closed,
      },
    );
  }

  async review(
    organizationId: string,
    id: string,
    attemptId: string,
    tenant: TenantContext,
  ) {
    const assessment = await this.prisma.scheduledAssessment.findFirst({
      where: { id, organizationId, deletedAt: null },
    });
    if (!assessment)
      throw new NotFoundException('Scheduled assessment not found');

    const attempt = await this.prisma.attempt.findFirst({
      where: {
        id: attemptId,
        scheduledAssessmentId: id,
        ...(this.isStaffLike(tenant.role) ? {} : { userId: tenant.userId }),
      },
    });
    if (!attempt) throw new NotFoundException('Attempt not found');

    return this.quizzes.getAttemptReview(
      attempt.userId,
      assessment.quizId,
      attemptId,
    );
  }

  async results(organizationId: string, id: string, tenant: TenantContext) {
    const assessment = await this.prisma.scheduledAssessment.findFirst({
      where: { id, organizationId, deletedAt: null },
      include: {
        quiz: { select: { totalMarks: true, title: true } },
        batch: { select: { id: true, branchId: true } },
      },
    });
    if (!assessment)
      throw new NotFoundException('Scheduled assessment not found');

    if (!isOrgWide(tenant)) {
      assertBatchAccess(tenant, assessment.batchId);
      assertBranchAccess(tenant, assessment.batch.branchId);
    }

    const attempts = await this.prisma.attempt.findMany({
      where: {
        scheduledAssessmentId: id,
        status: { in: ['SUBMITTED', 'AUTO_SUBMITTED'] },
      },
      include: {
        user: {
          select: { id: true, email: true, displayName: true },
        },
      },
      orderBy: [{ score: 'desc' }, { submittedAt: 'asc' }],
    });

    const ranked = attempts.map((a, index) => {
      const score = Number(a.score ?? 0);
      const max = Number(a.maxScore ?? assessment.quiz.totalMarks ?? 0);
      return {
        rank: index + 1,
        attemptId: a.id,
        user: a.user,
        score,
        maxScore: max,
        percentage: max > 0 ? Number(((score / max) * 100).toFixed(2)) : 0,
        correctCount: a.correctCount,
        wrongCount: a.wrongCount,
        skippedCount: a.skippedCount,
        submittedAt: a.submittedAt,
        status: a.status,
      };
    });

    return {
      assessment: {
        id: assessment.id,
        title: assessment.title,
        totalMarks: assessment.quiz.totalMarks,
      },
      results: ranked,
      serverNow: new Date().toISOString(),
    };
  }

  async notifyResults(
    organizationId: string,
    id: string,
    tenant: TenantContext,
  ) {
    const payload = await this.results(organizationId, id, tenant);
    const studentUserIds = payload.results.map((r) => r.user.id);
    const delivery = await this.reminders.notifyAssessmentResults({
      organizationId,
      assessmentId: id,
      title: payload.assessment.title,
      studentUserIds,
    });
    return { ...delivery, notifiedUsers: studentUserIds.length };
  }

  private async requirePlayable(
    organizationId: string,
    id: string,
    tenant: TenantContext,
  ) {
    const assessment = await this.prisma.scheduledAssessment.findFirst({
      where: { id, organizationId, deletedAt: null },
      include: { quiz: true },
    });
    if (!assessment)
      throw new NotFoundException('Scheduled assessment not found');
    if (assessment.status === ScheduledAssessmentStatus.DRAFT) {
      throw new ForbiddenException('Assessment is still draft');
    }
    if (
      !this.isStaffLike(tenant.role) &&
      !(await this.studentInBatch(
        organizationId,
        tenant.userId,
        assessment.batchId,
      ))
    ) {
      throw new ForbiddenException('Not eligible for this assessment');
    }
    return assessment;
  }

  private async enrolledBatchIds(organizationId: string, userId: string) {
    const student = await this.prisma.studentProfile.findFirst({
      where: { organizationId, userId },
      include: {
        enrollments: {
          where: { status: 'ACTIVE' },
          select: { batchId: true },
        },
      },
    });
    return student?.enrollments.map((e) => e.batchId) ?? [];
  }

  private async studentInBatch(
    organizationId: string,
    userId: string,
    batchId: string,
  ) {
    const ids = await this.enrolledBatchIds(organizationId, userId);
    return ids.includes(batchId);
  }
}
