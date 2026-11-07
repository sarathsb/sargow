import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BatchAssignmentStatus,
  OrganizationMemberRole,
  Prisma,
  StudentStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import type { TenantContext } from '../organizations/tenant.service';
import {
  assertCanAccessStudentProfile,
  studentProfileScopeWhere,
} from '../organizations/tenant-scope';
import {
  CreateStudentDto,
  PeopleQueryDto,
  UpdateStudentDto,
} from './dto/people.dto';
import { ensureMembership, ensureUser } from './membership.util';

const userSelect = {
  id: true,
  email: true,
  phone: true,
  displayName: true,
} as const;

@Injectable()
export class StudentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(
    organizationId: string,
    tenant: TenantContext,
    query: PeopleQueryDto = {},
  ) {
    const where: Prisma.StudentProfileWhereInput = {
      organizationId,
      ...(query.status ? { status: query.status as StudentStatus } : {}),
      ...(query.search
        ? {
            OR: [
              { studentCode: { contains: query.search, mode: 'insensitive' } },
              {
                admissionNumber: {
                  contains: query.search,
                  mode: 'insensitive',
                },
              },
              {
                user: {
                  OR: [
                    {
                      email: { contains: query.search, mode: 'insensitive' },
                    },
                    {
                      displayName: {
                        contains: query.search,
                        mode: 'insensitive',
                      },
                    },
                  ],
                },
              },
            ],
          }
        : {}),
    };

    if (tenant.role === OrganizationMemberRole.PARENT) {
      const links = await this.prisma.parentStudentLink.findMany({
        where: {
          organizationId,
          parentUserId: tenant.userId,
          status: 'ACTIVE',
        },
        select: { studentProfileId: true },
      });
      where.id = { in: links.map((l) => l.studentProfileId) };
    } else {
      Object.assign(where, studentProfileScopeWhere(tenant));
    }

    return this.prisma.studentProfile.findMany({
      where,
      include: {
        user: { select: userSelect },
        course: { select: { id: true, name: true, code: true } },
        branch: { select: { id: true, name: true, code: true } },
        academicYear: { select: { id: true, name: true } },
        enrollments: {
          where: { status: BatchAssignmentStatus.ACTIVE },
          include: {
            batch: { select: { id: true, name: true, code: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async get(organizationId: string, studentId: string, tenant: TenantContext) {
    const student = await this.prisma.studentProfile.findFirst({
      where: { id: studentId, organizationId },
      include: {
        user: { select: userSelect },
        course: true,
        branch: true,
        academicYear: true,
        enrollments: {
          include: {
            batch: { select: { id: true, name: true, code: true } },
          },
        },
        parentLinks: {
          where: { status: 'ACTIVE' },
          include: {
            parentUser: { select: userSelect },
          },
        },
      },
    });
    if (!student) throw new NotFoundException('Student not found');

    assertCanAccessStudentProfile(tenant, {
      userId: student.userId,
      branchId: student.branchId,
      enrollmentBatchIds: student.enrollments.map((e) => e.batchId),
      linkedParentUserIds: student.parentLinks.map((l) => l.parentUserId),
    });

    return student;
  }

  async me(organizationId: string, tenant: TenantContext) {
    if (tenant.role === OrganizationMemberRole.STUDENT) {
      const mine = await this.prisma.studentProfile.findFirst({
        where: { organizationId, userId: tenant.userId },
      });
      if (!mine) throw new NotFoundException('Student profile not found');
      return this.get(organizationId, mine.id, tenant);
    }

    if (tenant.role === OrganizationMemberRole.PARENT) {
      const links = await this.prisma.parentStudentLink.findMany({
        where: {
          organizationId,
          parentUserId: tenant.userId,
          status: 'ACTIVE',
        },
        select: { studentProfileId: true },
        take: 1,
      });
      if (!links[0]) throw new NotFoundException('No linked student found');
      return this.get(organizationId, links[0].studentProfileId, tenant);
    }

    throw new ForbiddenException(
      'Only students/parents have a student profile',
    );
  }

  async create(
    organizationId: string,
    dto: CreateStudentDto,
    actorId: string,
    tenant?: TenantContext,
  ) {
    if (!dto.userId && !dto.email) {
      throw new BadRequestException('userId or email is required');
    }

    if (tenant?.scope.kind === 'BRANCH') {
      if (!dto.branchId || !tenant.scope.branchIds.includes(dto.branchId)) {
        throw new ForbiddenException(
          'Cannot create student outside branch scope',
        );
      }
    }

    const student = await this.prisma.$transaction(async (tx) => {
      const user = await ensureUser(tx, {
        userId: dto.userId,
        email: dto.email,
        displayName: dto.displayName,
        phone: dto.phone,
      });
      if (!user) throw new NotFoundException('User not found');

      if (dto.branchId) {
        const branch = await tx.branch.findFirst({
          where: { id: dto.branchId, organizationId, deletedAt: null },
        });
        if (!branch)
          throw new BadRequestException('Branch not in organization');
      }
      if (dto.courseId) {
        const course = await tx.course.findFirst({
          where: { id: dto.courseId, organizationId, deletedAt: null },
        });
        if (!course)
          throw new BadRequestException('Course not in organization');
      }
      if (dto.academicYearId) {
        const year = await tx.academicYear.findFirst({
          where: { id: dto.academicYearId, organizationId },
        });
        if (!year) {
          throw new BadRequestException('Academic year not in organization');
        }
      }

      const membership = await ensureMembership(tx, {
        organizationId,
        userId: user.id,
        role: OrganizationMemberRole.STUDENT,
      });

      const profile = await tx.studentProfile.upsert({
        where: {
          organizationId_userId: { organizationId, userId: user.id },
        },
        update: {
          membershipId: membership.id,
          studentCode: dto.studentCode?.trim(),
          admissionNumber: dto.admissionNumber?.trim(),
          branchId: dto.branchId,
          courseId: dto.courseId,
          academicYearId: dto.academicYearId,
          dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
          phone: dto.phone,
          address: dto.address,
          admissionDate: dto.admissionDate
            ? new Date(dto.admissionDate)
            : undefined,
          status: (dto.status as StudentStatus) ?? StudentStatus.ACTIVE,
        },
        create: {
          organizationId,
          userId: user.id,
          membershipId: membership.id,
          studentCode: dto.studentCode?.trim(),
          admissionNumber: dto.admissionNumber?.trim(),
          branchId: dto.branchId,
          courseId: dto.courseId,
          academicYearId: dto.academicYearId,
          dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
          phone: dto.phone,
          address: dto.address,
          admissionDate: dto.admissionDate
            ? new Date(dto.admissionDate)
            : undefined,
          status: (dto.status as StudentStatus) ?? StudentStatus.ACTIVE,
        },
        include: { user: { select: userSelect } },
      });

      if (dto.batchId) {
        const batch = await tx.batch.findFirst({
          where: { id: dto.batchId, organizationId, deletedAt: null },
        });
        if (!batch) throw new BadRequestException('Batch not in organization');
        await tx.batchEnrollment.upsert({
          where: {
            batchId_studentProfileId: {
              batchId: dto.batchId,
              studentProfileId: profile.id,
            },
          },
          update: { status: BatchAssignmentStatus.ACTIVE },
          create: {
            organizationId,
            batchId: dto.batchId,
            studentProfileId: profile.id,
            status: BatchAssignmentStatus.ACTIVE,
          },
        });
      }

      return profile;
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'STUDENT_CREATED',
      entityType: 'StudentProfile',
      entityId: student.id,
      after: student,
    });
    return student;
  }

  async update(
    organizationId: string,
    studentId: string,
    dto: UpdateStudentDto,
    actorId: string,
  ) {
    const existing = await this.prisma.studentProfile.findFirst({
      where: { id: studentId, organizationId },
    });
    if (!existing) throw new NotFoundException('Student not found');

    const updated = await this.prisma.studentProfile.update({
      where: { id: studentId },
      data: {
        studentCode: dto.studentCode?.trim(),
        admissionNumber: dto.admissionNumber?.trim(),
        branchId: dto.branchId === undefined ? undefined : dto.branchId,
        courseId: dto.courseId === undefined ? undefined : dto.courseId,
        academicYearId:
          dto.academicYearId === undefined ? undefined : dto.academicYearId,
        dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
        phone: dto.phone,
        address: dto.address,
        photoUrl: dto.photoUrl,
        admissionDate: dto.admissionDate
          ? new Date(dto.admissionDate)
          : undefined,
        status: dto.status as StudentStatus | undefined,
      },
      include: { user: { select: userSelect } },
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'STUDENT_UPDATED',
      entityType: 'StudentProfile',
      entityId: studentId,
      before: existing,
      after: updated,
    });
    return updated;
  }
}
