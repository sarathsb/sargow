import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AssignmentStatus,
  OrganizationMemberRole,
  Prisma,
  QuestionStatus,
  SubmissionStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { recordStudyEvent } from '../progress/learner-tracking';
import { AuditService } from '../audit/audit.service';
import type { TenantContext } from '../organizations/tenant.service';
import { isOrgWide } from '../organizations/tenant-scope';
import {
  ASSIGNMENT_QUESTION_SELECT,
  assertAnswerLength,
  assertAttachable,
  attachableQuestionWhere,
  isMarked,
  markFromPoints,
  questionView,
} from './assignment-written';
import {
  CreateAssignmentDto,
  GradeSubmissionDto,
  LmsQueryDto,
  SubmitAssignmentDto,
  UpdateAssignmentDto,
  WrittenQuestionQueryDto,
} from './dto/lms.dto';
import { WRITTEN_TYPES } from '../written/written-spec';

@Injectable()
export class AssignmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private isStaffLike(role: OrganizationMemberRole) {
    const staffRoles: OrganizationMemberRole[] = [
      OrganizationMemberRole.OWNER,
      OrganizationMemberRole.ADMIN,
      OrganizationMemberRole.TEACHER,
      OrganizationMemberRole.STAFF,
    ];
    return staffRoles.includes(role);
  }

  /** Batches a teacher or branch staff member may see; empty for org-wide. */
  private staffScopeWhere(tenant: TenantContext): Prisma.AssignmentWhereInput {
    if (isOrgWide(tenant)) return {};
    if (tenant.scope.kind === 'BATCH') {
      return { batchId: { in: tenant.scope.batchIds } };
    }
    if (tenant.scope.kind === 'BRANCH') {
      return { batch: { branchId: { in: tenant.scope.branchIds } } };
    }
    return {};
  }

  private async ownStudentId(organizationId: string, userId: string) {
    const student = await this.prisma.studentProfile.findFirst({
      where: { organizationId, userId },
      select: { id: true },
    });
    return student?.id ?? null;
  }

  private async attachableQuestion(questionId: string) {
    const question = await this.prisma.question.findFirst({
      where: attachableQuestionWhere(questionId),
      select: { type: true, answerSpec: true },
    });
    assertAttachable(question);
  }

  async list(
    organizationId: string,
    tenant: TenantContext,
    query: LmsQueryDto = {},
  ) {
    const where: Prisma.AssignmentWhereInput = {
      organizationId,
      deletedAt: null,
      ...(query.batchId ? { batchId: query.batchId } : {}),
      ...(query.status ? { status: query.status as AssignmentStatus } : {}),
    };

    const staff = this.isStaffLike(tenant.role);
    let studentId: string | null = null;
    if (staff) {
      Object.assign(where, this.staffScopeWhere(tenant));
    } else {
      where.status = {
        in: [AssignmentStatus.PUBLISHED, AssignmentStatus.CLOSED],
      };
      const student = await this.prisma.studentProfile.findFirst({
        where: { organizationId, userId: tenant.userId },
        include: {
          enrollments: {
            where: { status: 'ACTIVE' },
            select: { batchId: true },
          },
        },
      });
      studentId = student?.id ?? null;
      const batchIds = student?.enrollments.map((e) => e.batchId) ?? [];
      where.batchId = query.batchId
        ? batchIds.includes(query.batchId)
          ? query.batchId
          : '00000000-0000-0000-0000-000000000000'
        : { in: batchIds };
    }

    return this.prisma.assignment.findMany({
      where,
      include: {
        batch: { select: { id: true, name: true, code: true } },
        mediaAsset: {
          select: { id: true, url: true, originalName: true, mimeType: true },
        },
        question: { select: { id: true, type: true } },
        _count: { select: { submissions: true } },
        ...(studentId
          ? {
              submissions: {
                where: { studentProfileId: studentId },
                select: {
                  id: true,
                  status: true,
                  marksAwarded: true,
                  submittedAt: true,
                },
              },
            }
          : {}),
      },
      orderBy: { dueAt: 'asc' },
    });
  }

  /** Published written questions a teacher can set as homework (max 50). */
  async writtenQuestions(query: WrittenQuestionQueryDto) {
    const search = query.search?.trim();
    const rows = await this.prisma.question.findMany({
      where: {
        deletedAt: null,
        status: QuestionStatus.PUBLISHED,
        type: { in: [...WRITTEN_TYPES] },
        ...(query.topicId ? { topicId: query.topicId } : {}),
        ...(search
          ? {
              OR: (['en', 'ml'] as const).map((l) => ({
                stem: { path: [l], string_contains: search },
              })),
            }
          : {}),
      },
      orderBy: { updatedAt: 'desc' },
      take: 50,
      select: {
        ...ASSIGNMENT_QUESTION_SELECT,
        topic: { select: { id: true, name: true } },
      },
    });
    return rows.map(({ topic, ...q }) => ({
      ...questionView(q, true),
      topic,
    }));
  }

  async get(
    organizationId: string,
    assignmentId: string,
    tenant: TenantContext,
  ) {
    const staff = this.isStaffLike(tenant.role);
    const assignment = await this.prisma.assignment.findFirst({
      where: {
        id: assignmentId,
        organizationId,
        deletedAt: null,
        ...(staff ? this.staffScopeWhere(tenant) : {}),
      },
      include: {
        batch: true,
        mediaAsset: true,
        question: { select: ASSIGNMENT_QUESTION_SELECT },
        submissions: staff
          ? {
              include: {
                studentProfile: {
                  include: {
                    user: {
                      select: {
                        id: true,
                        email: true,
                        displayName: true,
                      },
                    },
                  },
                },
              },
            }
          : undefined,
      },
    });
    if (!assignment) throw new NotFoundException('Assignment not found');

    if (!this.isStaffLike(tenant.role)) {
      if (
        assignment.status === AssignmentStatus.DRAFT ||
        !(await this.studentInBatch(
          organizationId,
          tenant.userId,
          assignment.batchId,
        ))
      ) {
        throw new ForbiddenException('Assignment not available');
      }
      const studentId = await this.ownStudentId(organizationId, tenant.userId);
      const mine = studentId
        ? await this.prisma.assignmentSubmission.findUnique({
            where: {
              assignmentId_studentProfileId: {
                assignmentId,
                studentProfileId: studentId,
              },
            },
          })
        : null;
      return {
        ...assignment,
        question: questionView(assignment.question, isMarked(mine?.status)),
        mySubmission: mine,
      };
    }
    return { ...assignment, question: questionView(assignment.question, true) };
  }

  async create(
    organizationId: string,
    dto: CreateAssignmentDto,
    actorId: string,
  ) {
    const batch = await this.prisma.batch.findFirst({
      where: { id: dto.batchId, organizationId, deletedAt: null },
    });
    if (!batch) throw new BadRequestException('Batch not in organization');

    if (dto.mediaAssetId) {
      const media = await this.prisma.mediaAsset.findFirst({
        where: { id: dto.mediaAssetId, organizationId },
      });
      if (!media)
        throw new BadRequestException('Media asset not in organization');
    }
    if (dto.questionId) await this.attachableQuestion(dto.questionId);

    const staff = await this.prisma.staffProfile.findFirst({
      where: { organizationId, userId: actorId },
    });

    const assignment = await this.prisma.assignment.create({
      data: {
        organizationId,
        batchId: dto.batchId,
        title: dto.title.trim(),
        description: dto.description,
        instructions: dto.instructions,
        dueAt: new Date(dto.dueAt),
        maxMarks: dto.maxMarks ?? 100,
        mediaAssetId: dto.mediaAssetId,
        questionId: dto.questionId,
        staffProfileId: staff?.id,
        createdByUserId: actorId,
        status: AssignmentStatus.DRAFT,
      },
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'ASSIGNMENT_CREATED',
      entityType: 'Assignment',
      entityId: assignment.id,
      after: assignment,
    });
    return assignment;
  }

  async update(
    organizationId: string,
    assignmentId: string,
    dto: UpdateAssignmentDto,
    actorId: string,
  ) {
    const existing = await this.prisma.assignment.findFirst({
      where: { id: assignmentId, organizationId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Assignment not found');
    if (dto.questionId && dto.questionId !== existing.questionId) {
      await this.attachableQuestion(dto.questionId);
    }
    if (
      dto.questionId !== undefined &&
      dto.questionId !== existing.questionId &&
      (await this.prisma.assignmentSubmission.count({
        where: { assignmentId, submittedAt: { not: null } },
      }))
    ) {
      throw new BadRequestException(
        'Students have already answered; the question cannot change',
      );
    }

    const nextStatus = dto.status as AssignmentStatus | undefined;
    const updated = await this.prisma.assignment.update({
      where: { id: assignmentId },
      data: {
        title: dto.title?.trim(),
        description: dto.description,
        instructions: dto.instructions,
        dueAt: dto.dueAt ? new Date(dto.dueAt) : undefined,
        maxMarks: dto.maxMarks,
        mediaAssetId:
          dto.mediaAssetId === undefined ? undefined : dto.mediaAssetId,
        questionId: dto.questionId === undefined ? undefined : dto.questionId,
        status: nextStatus,
        publishedAt:
          nextStatus === AssignmentStatus.PUBLISHED
            ? (existing.publishedAt ?? new Date())
            : undefined,
      },
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'ASSIGNMENT_UPDATED',
      entityType: 'Assignment',
      entityId: assignmentId,
      before: existing,
      after: updated,
    });
    return updated;
  }

  async submit(
    organizationId: string,
    assignmentId: string,
    dto: SubmitAssignmentDto,
    tenant: TenantContext,
  ) {
    const assignment = await this.prisma.assignment.findFirst({
      where: { id: assignmentId, organizationId, deletedAt: null },
      include: { question: { select: { type: true } } },
    });
    if (!assignment) throw new NotFoundException('Assignment not found');
    if (assignment.status !== AssignmentStatus.PUBLISHED) {
      throw new BadRequestException('Assignment is not open for submission');
    }

    const student = await this.prisma.studentProfile.findFirst({
      where: { organizationId, userId: tenant.userId },
    });
    if (!student) throw new ForbiddenException('Student profile required');
    if (
      !(await this.studentInBatch(
        organizationId,
        tenant.userId,
        assignment.batchId,
      ))
    ) {
      throw new ForbiddenException('Not enrolled in assignment batch');
    }
    if (!dto.textAnswer && !dto.mediaAssetId) {
      throw new BadRequestException('textAnswer or mediaAssetId is required');
    }
    assertAnswerLength(assignment.question, dto.textAnswer);
    const textAnswer = assignment.question
      ? dto.textAnswer?.trim()
      : dto.textAnswer;

    if (dto.mediaAssetId) {
      const media = await this.prisma.mediaAsset.findFirst({
        where: { id: dto.mediaAssetId, organizationId },
      });
      if (!media)
        throw new BadRequestException('Media asset not in organization');
    }

    const now = new Date();
    const late = now > assignment.dueAt;
    if (late && assignment.allowLateSubmissions === false) {
      throw new BadRequestException('Late submissions are not allowed');
    }

    const submissionKey = {
      assignmentId_studentProfileId: {
        assignmentId,
        studentProfileId: student.id,
      },
    };
    const existing = await this.prisma.assignmentSubmission.findUnique({
      where: submissionKey,
    });
    if (
      existing &&
      (existing.status === SubmissionStatus.GRADED ||
        existing.status === SubmissionStatus.RETURNED)
    ) {
      throw new BadRequestException(
        'Submission already graded; cannot resubmit',
      );
    }

    const submission = await this.prisma.$transaction(async (tx) => {
      // Serialise concurrent first submits so the daily log counts it once.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${assignmentId}:${student.id}`}))`;
      const current = await tx.assignmentSubmission.findUnique({
        where: submissionKey,
      });
      const saved = await tx.assignmentSubmission.upsert({
        where: submissionKey,
        update: {
          textAnswer,
          mediaAssetId: dto.mediaAssetId,
          submittedAt: now,
          status: late ? SubmissionStatus.LATE : SubmissionStatus.SUBMITTED,
          marksAwarded: null,
          pointsHit: [],
          remarks: null,
          gradedByUserId: null,
          gradedAt: null,
          returnedAt: null,
        },
        create: {
          organizationId,
          assignmentId,
          studentProfileId: student.id,
          textAnswer,
          mediaAssetId: dto.mediaAssetId,
          submittedAt: now,
          status: late ? SubmissionStatus.LATE : SubmissionStatus.SUBMITTED,
        },
      });
      // Only the first transition to submitted counts as study; an edit does not.
      const firstSubmit =
        !current || current.status === SubmissionStatus.NOT_STARTED;
      if (firstSubmit) {
        await recordStudyEvent(tx, {
          userId: tenant.userId,
          submittedAt: now,
          kind: 'HOMEWORK',
        });
      }
      return saved;
    });

    await this.audit.log({
      actorId: tenant.userId,
      organizationId,
      action: 'ASSIGNMENT_SUBMITTED',
      entityType: 'AssignmentSubmission',
      entityId: submission.id,
      after: submission,
    });
    return submission;
  }

  async grade(
    organizationId: string,
    assignmentId: string,
    submissionId: string,
    dto: GradeSubmissionDto,
    actorId: string,
    tenant?: TenantContext,
  ) {
    const submission = await this.prisma.assignmentSubmission.findFirst({
      where: { id: submissionId, assignmentId, organizationId },
      include: {
        assignment: {
          include: { question: { select: ASSIGNMENT_QUESTION_SELECT } },
        },
      },
    });
    if (!submission) throw new NotFoundException('Submission not found');
    if (tenant && !isOrgWide(tenant)) {
      if (tenant.scope.kind === 'BATCH') {
        if (!tenant.scope.batchIds.includes(submission.assignment.batchId)) {
          throw new ForbiddenException('Batch access denied');
        }
      } else if (tenant.scope.kind === 'BRANCH') {
        const batch = await this.prisma.batch.findFirst({
          where: { id: submission.assignment.batchId, organizationId },
          select: { branchId: true },
        });
        if (
          !batch?.branchId ||
          !tenant.scope.branchIds.includes(batch.branchId)
        ) {
          throw new ForbiddenException('Branch access denied');
        }
      }
    }
    if (!submission.submittedAt) {
      throw new BadRequestException('Nothing submitted yet');
    }
    const marked = markFromPoints({
      question: submission.assignment.question,
      pointsHit: dto.pointsHit,
      marksAwarded: dto.marksAwarded,
      maxMarks: submission.assignment.maxMarks,
    });

    const status = dto.status ?? SubmissionStatus.GRADED;
    const updated = await this.prisma.assignmentSubmission.update({
      where: { id: submissionId },
      data: {
        marksAwarded: marked.marksAwarded,
        ...(marked.pointsHit ? { pointsHit: marked.pointsHit } : {}),
        remarks: dto.remarks,
        status,
        gradedByUserId: actorId,
        gradedAt: new Date(),
        returnedAt:
          status === SubmissionStatus.RETURNED ? new Date() : undefined,
      },
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'ASSIGNMENT_GRADED',
      entityType: 'AssignmentSubmission',
      entityId: submissionId,
      before: submission,
      after: updated,
    });
    return updated;
  }

  async mySubmission(
    organizationId: string,
    assignmentId: string,
    tenant: TenantContext,
  ) {
    const student = await this.prisma.studentProfile.findFirst({
      where: { organizationId, userId: tenant.userId },
    });
    if (!student) throw new ForbiddenException('Student profile required');
    return this.prisma.assignmentSubmission.findUnique({
      where: {
        assignmentId_studentProfileId: {
          assignmentId,
          studentProfileId: student.id,
        },
      },
      include: {
        mediaAsset: {
          select: { id: true, url: true, originalName: true, mimeType: true },
        },
      },
    });
  }

  private async studentInBatch(
    organizationId: string,
    userId: string,
    batchId: string,
  ) {
    const student = await this.prisma.studentProfile.findFirst({
      where: { organizationId, userId },
    });
    if (!student) return false;
    const enrollment = await this.prisma.batchEnrollment.findFirst({
      where: {
        organizationId,
        batchId,
        studentProfileId: student.id,
        status: 'ACTIVE',
      },
    });
    return Boolean(enrollment);
  }
}
