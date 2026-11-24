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
  SubmissionStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { recordStudyEvent } from '../progress/learner-tracking';
import { AuditService } from '../audit/audit.service';
import type { TenantContext } from '../organizations/tenant.service';
import { isOrgWide } from '../organizations/tenant-scope';
import {
  CreateAssignmentDto,
  GradeSubmissionDto,
  LmsQueryDto,
  SubmitAssignmentDto,
  UpdateAssignmentDto,
} from './dto/lms.dto';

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

    if (!this.isStaffLike(tenant.role)) {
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
        _count: { select: { submissions: true } },
      },
      orderBy: { dueAt: 'asc' },
    });
  }

  async get(
    organizationId: string,
    assignmentId: string,
    tenant: TenantContext,
  ) {
    const assignment = await this.prisma.assignment.findFirst({
      where: { id: assignmentId, organizationId, deletedAt: null },
      include: {
        batch: true,
        mediaAsset: true,
        submissions: this.isStaffLike(tenant.role)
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
    }
    return assignment;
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
          textAnswer: dto.textAnswer,
          mediaAssetId: dto.mediaAssetId,
          submittedAt: now,
          status: late ? SubmissionStatus.LATE : SubmissionStatus.SUBMITTED,
          marksAwarded: null,
          remarks: null,
          gradedByUserId: null,
          gradedAt: null,
          returnedAt: null,
        },
        create: {
          organizationId,
          assignmentId,
          studentProfileId: student.id,
          textAnswer: dto.textAnswer,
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
      include: { assignment: true },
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
    if (dto.marksAwarded > submission.assignment.maxMarks) {
      throw new BadRequestException('marksAwarded exceeds maxMarks');
    }

    const status = dto.status ?? SubmissionStatus.GRADED;
    const updated = await this.prisma.assignmentSubmission.update({
      where: { id: submissionId },
      data: {
        marksAwarded: dto.marksAwarded,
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
