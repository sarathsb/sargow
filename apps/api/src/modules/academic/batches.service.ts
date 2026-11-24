import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BatchAssignmentStatus, BatchStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import type { TenantContext } from '../organizations/tenant.service';
import {
  assertBatchAccess,
  batchScopeWhere,
  isOrgWide,
} from '../organizations/tenant-scope';
import {
  AcademicQueryDto,
  AssignTeacherDto,
  CreateBatchDto,
  EnrollStudentDto,
  UpdateBatchDto,
} from './dto/academic.dto';

@Injectable()
export class BatchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list(
    organizationId: string,
    query: AcademicQueryDto = {},
    tenant?: TenantContext,
  ) {
    const where: Prisma.BatchWhereInput = {
      organizationId,
      deletedAt: null,
      ...(query.status ? { status: query.status as BatchStatus } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { code: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(tenant ? batchScopeWhere(tenant) : {}),
    };
    return this.prisma.batch.findMany({
      where,
      include: {
        course: { select: { id: true, name: true, code: true } },
        branch: { select: { id: true, name: true, code: true } },
        academicYear: { select: { id: true, name: true, isCurrent: true } },
        _count: { select: { teachers: true, enrollments: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  async get(organizationId: string, batchId: string, tenant?: TenantContext) {
    const batch = await this.prisma.batch.findFirst({
      where: { id: batchId, organizationId, deletedAt: null },
      include: {
        course: true,
        branch: true,
        academicYear: true,
        teachers: {
          where: { status: BatchAssignmentStatus.ACTIVE },
          include: {
            staff: {
              include: {
                user: {
                  select: { id: true, email: true, displayName: true },
                },
              },
            },
          },
        },
        enrollments: {
          where: { status: BatchAssignmentStatus.ACTIVE },
          include: {
            student: {
              include: {
                user: {
                  select: { id: true, email: true, displayName: true },
                },
              },
            },
          },
        },
      },
    });
    if (!batch) throw new NotFoundException('Batch not found');
    if (tenant && !isOrgWide(tenant)) {
      if (tenant.scope.kind === 'BATCH') {
        assertBatchAccess(tenant, batch.id);
      } else if (tenant.scope.kind === 'BRANCH') {
        if (
          !batch.branchId ||
          !tenant.scope.branchIds.includes(batch.branchId)
        ) {
          throw new ForbiddenException('Batch access denied');
        }
      } else {
        throw new ForbiddenException('Batch access denied');
      }
    }
    return batch;
  }

  /** Subjects and chapters of the batch's course syllabus (PUBLISHED only). */
  async syllabus(
    organizationId: string,
    batchId: string,
    tenant: TenantContext,
  ) {
    const batch = await this.prisma.batch.findFirst({
      where: {
        AND: [{ id: batchId }, batchScopeWhere(tenant)],
        organizationId,
        deletedAt: null,
        status: { not: BatchStatus.ARCHIVED },
      },
      select: { course: { select: { examId: true } } },
    });
    if (!batch) throw new NotFoundException('Batch not found');
    const examId = batch.course.examId;
    if (!examId) return { examId: null, subjects: [] };

    const subjects = await this.prisma.subject.findMany({
      where: { examId, status: 'PUBLISHED', deletedAt: null },
      orderBy: { sortOrder: 'asc' },
      include: {
        topics: {
          where: { status: 'PUBLISHED', deletedAt: null },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
    const label = (name: unknown) => {
      const n = name as { en?: string; ml?: string } | null;
      return n?.en ?? n?.ml ?? '';
    };
    return {
      examId,
      subjects: subjects.map((s) => ({
        id: s.id,
        name: label(s.name),
        topics: s.topics.map((t) => ({ id: t.id, name: label(t.name) })),
      })),
    };
  }

  private async assertRefs(
    organizationId: string,
    refs: { branchId: string; academicYearId: string; courseId: string },
  ) {
    const [branch, year, course] = await Promise.all([
      this.prisma.branch.findFirst({
        where: { id: refs.branchId, organizationId, deletedAt: null },
      }),
      this.prisma.academicYear.findFirst({
        where: { id: refs.academicYearId, organizationId },
      }),
      this.prisma.course.findFirst({
        where: { id: refs.courseId, organizationId, deletedAt: null },
      }),
    ]);
    if (!branch)
      throw new BadRequestException('Branch not found in organization');
    if (!year) {
      throw new BadRequestException('Academic year not found in organization');
    }
    if (!course)
      throw new BadRequestException('Course not found in organization');
  }

  async create(organizationId: string, dto: CreateBatchDto, actorId: string) {
    await this.assertRefs(organizationId, dto);
    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.batch.findUnique({
      where: { organizationId_code: { organizationId, code } },
    });
    if (existing) throw new BadRequestException('Batch code already exists');

    if (
      dto.startDate &&
      dto.endDate &&
      new Date(dto.endDate) < new Date(dto.startDate)
    ) {
      throw new BadRequestException('endDate must be on/after startDate');
    }

    const batch = await this.prisma.batch.create({
      data: {
        organizationId,
        branchId: dto.branchId,
        academicYearId: dto.academicYearId,
        courseId: dto.courseId,
        name: dto.name.trim(),
        code,
        startDate: dto.startDate ? new Date(dto.startDate) : undefined,
        endDate: dto.endDate ? new Date(dto.endDate) : undefined,
        capacity: dto.capacity,
        status: (dto.status as BatchStatus) ?? BatchStatus.ACTIVE,
      },
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'BATCH_CREATED',
      entityType: 'Batch',
      entityId: batch.id,
      after: batch,
    });
    return batch;
  }

  async update(
    organizationId: string,
    batchId: string,
    dto: UpdateBatchDto,
    actorId: string,
  ) {
    const existing = await this.prisma.batch.findFirst({
      where: { id: batchId, organizationId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Batch not found');

    const branchId = dto.branchId ?? existing.branchId;
    const academicYearId = dto.academicYearId ?? existing.academicYearId;
    const courseId = dto.courseId ?? existing.courseId;
    await this.assertRefs(organizationId, {
      branchId,
      academicYearId,
      courseId,
    });

    const startDate = dto.startDate
      ? new Date(dto.startDate)
      : existing.startDate;
    const endDate = dto.endDate ? new Date(dto.endDate) : existing.endDate;
    if (startDate && endDate && endDate < startDate) {
      throw new BadRequestException('endDate must be on/after startDate');
    }

    const updated = await this.prisma.batch.update({
      where: { id: batchId },
      data: {
        name: dto.name?.trim(),
        branchId,
        academicYearId,
        courseId,
        startDate: dto.startDate ? startDate : undefined,
        endDate: dto.endDate ? endDate : undefined,
        capacity: dto.capacity,
        status: dto.status as BatchStatus | undefined,
      },
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'BATCH_UPDATED',
      entityType: 'Batch',
      entityId: batchId,
      before: existing,
      after: updated,
    });
    return updated;
  }

  async assignTeacher(
    organizationId: string,
    batchId: string,
    dto: AssignTeacherDto,
    actorId: string,
  ) {
    const batch = await this.prisma.batch.findFirst({
      where: { id: batchId, organizationId, deletedAt: null },
    });
    if (!batch) throw new NotFoundException('Batch not found');

    const staff = await this.prisma.staffProfile.findFirst({
      where: { id: dto.staffProfileId, organizationId },
    });
    if (!staff) throw new NotFoundException('Staff profile not found');

    const assignment = await this.prisma.batchTeacher.upsert({
      where: {
        batchId_staffProfileId: {
          batchId,
          staffProfileId: dto.staffProfileId,
        },
      },
      update: { status: BatchAssignmentStatus.ACTIVE, assignedAt: new Date() },
      create: {
        organizationId,
        batchId,
        staffProfileId: dto.staffProfileId,
        status: BatchAssignmentStatus.ACTIVE,
      },
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'BATCH_TEACHER_ASSIGNED',
      entityType: 'BatchTeacher',
      entityId: assignment.id,
      after: assignment,
    });
    return assignment;
  }

  async enrollStudent(
    organizationId: string,
    batchId: string,
    dto: EnrollStudentDto,
    actorId: string,
  ) {
    const batch = await this.prisma.batch.findFirst({
      where: { id: batchId, organizationId, deletedAt: null },
    });
    if (!batch) throw new NotFoundException('Batch not found');

    const student = await this.prisma.studentProfile.findFirst({
      where: { id: dto.studentProfileId, organizationId },
    });
    if (!student) throw new NotFoundException('Student profile not found');

    if (batch.capacity != null) {
      const activeCount = await this.prisma.batchEnrollment.count({
        where: {
          batchId,
          organizationId,
          status: BatchAssignmentStatus.ACTIVE,
        },
      });
      if (activeCount >= batch.capacity) {
        throw new BadRequestException('Batch capacity reached');
      }
    }

    const enrollment = await this.prisma.batchEnrollment.upsert({
      where: {
        batchId_studentProfileId: {
          batchId,
          studentProfileId: dto.studentProfileId,
        },
      },
      update: { status: BatchAssignmentStatus.ACTIVE, enrolledAt: new Date() },
      create: {
        organizationId,
        batchId,
        studentProfileId: dto.studentProfileId,
        status: BatchAssignmentStatus.ACTIVE,
      },
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'BATCH_STUDENT_ENROLLED',
      entityType: 'BatchEnrollment',
      entityId: enrollment.id,
      after: enrollment,
    });
    return enrollment;
  }
}
