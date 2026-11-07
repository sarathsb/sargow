import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AttendanceMark,
  AttendanceSessionStatus,
  OrganizationMemberRole,
  ParentLinkStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import type { TenantContext } from '../organizations/tenant.service';
import { isOrgWide } from '../organizations/tenant-scope';
import {
  AttendanceQueryDto,
  CreateAttendanceSessionDto,
  UpsertAttendanceRecordsDto,
} from './dto/attendance.dto';

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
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

  async createSession(
    organizationId: string,
    dto: CreateAttendanceSessionDto,
    actorId: string,
    tenant?: TenantContext,
  ) {
    const batch = await this.prisma.batch.findFirst({
      where: { id: dto.batchId, organizationId, deletedAt: null },
    });
    if (!batch) throw new BadRequestException('Batch not in organization');
    if (tenant && !isOrgWide(tenant)) {
      const allowed = await this.visibleBatchIds(organizationId, tenant);
      if (!allowed.includes(dto.batchId)) {
        throw new ForbiddenException('Batch access denied');
      }
    }

    const sessionDate = new Date(dto.sessionDate);
    const title = dto.title?.trim() || 'Regular';

    const session = await this.prisma.attendanceSession.upsert({
      where: {
        organizationId_batchId_sessionDate_title: {
          organizationId,
          batchId: dto.batchId,
          sessionDate,
          title,
        },
      },
      update: {},
      create: {
        organizationId,
        batchId: dto.batchId,
        sessionDate,
        title,
        status: AttendanceSessionStatus.OPEN,
        takenByUserId: actorId,
        takenAt: new Date(),
      },
      include: {
        batch: { select: { id: true, name: true, code: true } },
        _count: { select: { records: true } },
      },
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'ATTENDANCE_SESSION_CREATED',
      entityType: 'AttendanceSession',
      entityId: session.id,
      after: session,
    });
    return session;
  }

  async listSessions(
    organizationId: string,
    tenant: TenantContext,
    query: AttendanceQueryDto = {},
  ) {
    const where: Prisma.AttendanceSessionWhereInput = {
      organizationId,
      ...(query.batchId ? { batchId: query.batchId } : {}),
    };
    if (query.from || query.to) {
      where.sessionDate = {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lte: new Date(query.to) } : {}),
      };
    }

    if (!isOrgWide(tenant)) {
      const batchIds = await this.visibleBatchIds(organizationId, tenant);
      where.batchId = query.batchId
        ? batchIds.includes(query.batchId)
          ? query.batchId
          : '00000000-0000-0000-0000-000000000000'
        : { in: batchIds };
    }

    return this.prisma.attendanceSession.findMany({
      where,
      include: {
        batch: { select: { id: true, name: true, code: true } },
        _count: { select: { records: true } },
      },
      orderBy: [{ sessionDate: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async getSession(
    organizationId: string,
    sessionId: string,
    tenant: TenantContext,
  ) {
    const session = await this.prisma.attendanceSession.findFirst({
      where: { id: sessionId, organizationId },
      include: {
        batch: true,
        records: {
          include: {
            studentProfile: {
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
    if (!session) throw new NotFoundException('Attendance session not found');

    let records = session.records;
    if (!isOrgWide(tenant)) {
      const allowed = await this.visibleBatchIds(organizationId, tenant);
      if (!allowed.includes(session.batchId)) {
        throw new ForbiddenException('Not allowed to view this session');
      }
      if (tenant.role === OrganizationMemberRole.STUDENT) {
        const student = await this.prisma.studentProfile.findFirst({
          where: { organizationId, userId: tenant.userId },
        });
        records = records.filter((r) => r.studentProfileId === student?.id);
      } else if (tenant.role === OrganizationMemberRole.PARENT) {
        const linked = await this.linkedStudentIds(organizationId, tenant.userId);
        records = records.filter((r) => linked.includes(r.studentProfileId));
      }
    }

    return { ...session, records };
  }

  async upsertRecords(
    organizationId: string,
    sessionId: string,
    dto: UpsertAttendanceRecordsDto,
    actorId: string,
  ) {
    const session = await this.prisma.attendanceSession.findFirst({
      where: { id: sessionId, organizationId },
    });
    if (!session) throw new NotFoundException('Attendance session not found');
    if (session.status === AttendanceSessionStatus.CLOSED) {
      throw new BadRequestException('Session is closed');
    }
    // Re-check inside transaction below before writes.

    const enrolled = await this.prisma.batchEnrollment.findMany({
      where: {
        organizationId,
        batchId: session.batchId,
        status: 'ACTIVE',
      },
      select: { studentProfileId: true },
    });
    const enrolledSet = new Set(enrolled.map((e) => e.studentProfileId));

    for (const row of dto.records) {
      if (!enrolledSet.has(row.studentProfileId)) {
        throw new BadRequestException(
          `Student ${row.studentProfileId} is not enrolled in batch`,
        );
      }
    }

    const results = await this.prisma.$transaction(async (tx) => {
      const live = await tx.attendanceSession.findFirst({
        where: { id: sessionId, organizationId },
      });
      if (!live) throw new NotFoundException('Attendance session not found');
      if (live.status === AttendanceSessionStatus.CLOSED) {
        throw new BadRequestException('Session is closed');
      }

      const rows = [];
      for (const row of dto.records) {
        const record = await tx.attendanceRecord.upsert({
          where: {
            sessionId_studentProfileId: {
              sessionId,
              studentProfileId: row.studentProfileId,
            },
          },
          update: {
            mark: row.mark as AttendanceMark,
            remarks: row.remarks,
            markedByUserId: actorId,
            markedAt: new Date(),
          },
          create: {
            organizationId,
            sessionId,
            studentProfileId: row.studentProfileId,
            mark: row.mark as AttendanceMark,
            remarks: row.remarks,
            markedByUserId: actorId,
          },
        });
        rows.push(record);
      }

      await tx.attendanceSession.update({
        where: { id: sessionId },
        data: { takenByUserId: actorId, takenAt: new Date() },
      });
      return rows;
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'ATTENDANCE_MARKED',
      entityType: 'AttendanceSession',
      entityId: sessionId,
      after: { count: results.length },
    });
    return results;
  }

  async closeSession(
    organizationId: string,
    sessionId: string,
    actorId: string,
  ) {
    const session = await this.prisma.attendanceSession.findFirst({
      where: { id: sessionId, organizationId },
    });
    if (!session) throw new NotFoundException('Attendance session not found');

    const updated = await this.prisma.attendanceSession.update({
      where: { id: sessionId },
      data: { status: AttendanceSessionStatus.CLOSED },
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'ATTENDANCE_SESSION_CLOSED',
      entityType: 'AttendanceSession',
      entityId: sessionId,
      before: session,
      after: updated,
    });
    return updated;
  }

  async studentSummary(
    organizationId: string,
    studentProfileId: string,
    tenant: TenantContext,
    query: AttendanceQueryDto = {},
  ) {
    await this.assertCanViewStudent(organizationId, studentProfileId, tenant);

    const where: Prisma.AttendanceRecordWhereInput = {
      organizationId,
      studentProfileId,
    };
    if (query.from || query.to || query.month) {
      const range = this.dateRange(query);
      where.session = { sessionDate: range };
    }

    const records = await this.prisma.attendanceRecord.findMany({
      where,
      include: {
        session: {
          select: {
            id: true,
            sessionDate: true,
            title: true,
            batchId: true,
            batch: { select: { name: true, code: true } },
          },
        },
      },
      orderBy: { markedAt: 'desc' },
    });

    const total = records.length;
    const presentLikeMarks: AttendanceMark[] = [
      AttendanceMark.PRESENT,
      AttendanceMark.LATE,
      AttendanceMark.EXCUSED,
    ];
    const presentLike = records.filter((r) =>
      presentLikeMarks.includes(r.mark),
    ).length;
    const percentage =
      total === 0 ? 0 : Number(((presentLike / total) * 100).toFixed(2));

    return {
      studentProfileId,
      totalSessions: total,
      presentLike,
      absent: records.filter((r) => r.mark === AttendanceMark.ABSENT).length,
      late: records.filter((r) => r.mark === AttendanceMark.LATE).length,
      excused: records.filter((r) => r.mark === AttendanceMark.EXCUSED).length,
      percentage,
      history: records,
    };
  }

  async batchReport(
    organizationId: string,
    batchId: string,
    query: AttendanceQueryDto = {},
  ) {
    const batch = await this.prisma.batch.findFirst({
      where: { id: batchId, organizationId, deletedAt: null },
    });
    if (!batch) throw new NotFoundException('Batch not found');

    const range = this.dateRange(query);
    const enrollments = await this.prisma.batchEnrollment.findMany({
      where: { organizationId, batchId, status: 'ACTIVE' },
      include: {
        student: {
          include: {
            user: { select: { id: true, email: true, displayName: true } },
          },
        },
      },
    });

    const records = await this.prisma.attendanceRecord.findMany({
      where: {
        organizationId,
        session: {
          batchId,
          sessionDate: range,
        },
      },
    });

    const byStudent = new Map<string, typeof records>();
    for (const r of records) {
      const list = byStudent.get(r.studentProfileId) ?? [];
      list.push(r);
      byStudent.set(r.studentProfileId, list);
    }

    const students = enrollments.map((e) => {
      const list = byStudent.get(e.studentProfileId) ?? [];
      const total = list.length;
      const presentLikeMarks: AttendanceMark[] = [
        AttendanceMark.PRESENT,
        AttendanceMark.LATE,
        AttendanceMark.EXCUSED,
      ];
      const presentLike = list.filter((r) =>
        presentLikeMarks.includes(r.mark),
      ).length;
      const percentage =
        total === 0 ? 0 : Number(((presentLike / total) * 100).toFixed(2));
      return {
        studentProfileId: e.studentProfileId,
        user: e.student.user,
        totalSessions: total,
        presentLike,
        absent: list.filter((r) => r.mark === AttendanceMark.ABSENT).length,
        percentage,
        lowAttendance: percentage < 75 && total > 0,
      };
    });

    return {
      batch: { id: batch.id, name: batch.name, code: batch.code },
      students,
      lowAttendanceStudents: students.filter((s) => s.lowAttendance),
    };
  }

  private dateRange(query: AttendanceQueryDto): Prisma.DateTimeFilter {
    if (query.month) {
      const [y, m] = query.month.split('-').map(Number);
      if (!y || !m) throw new BadRequestException('month must be YYYY-MM');
      const start = new Date(Date.UTC(y, m - 1, 1));
      const end = new Date(Date.UTC(y, m, 0));
      return { gte: start, lte: end };
    }
    return {
      ...(query.from ? { gte: new Date(query.from) } : {}),
      ...(query.to ? { lte: new Date(query.to) } : {}),
    };
  }

  private async visibleBatchIds(
    organizationId: string,
    tenant: TenantContext,
  ) {
    if (tenant.scope.kind === 'BATCH') {
      return tenant.scope.batchIds;
    }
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
    if (tenant.role === OrganizationMemberRole.STUDENT) {
      const student = await this.prisma.studentProfile.findFirst({
        where: { organizationId, userId: tenant.userId },
        include: {
          enrollments: {
            where: { status: 'ACTIVE' },
            select: { batchId: true },
          },
        },
      });
      return student?.enrollments.map((e) => e.batchId) ?? [];
    }
    if (tenant.role === OrganizationMemberRole.PARENT) {
      const links = await this.prisma.parentStudentLink.findMany({
        where: {
          organizationId,
          parentUserId: tenant.userId,
          status: ParentLinkStatus.ACTIVE,
        },
        include: {
          student: {
            include: {
              enrollments: {
                where: { status: 'ACTIVE' },
                select: { batchId: true },
              },
            },
          },
        },
      });
      return [
        ...new Set(
          links.flatMap((l) => l.student.enrollments.map((e) => e.batchId)),
        ),
      ];
    }
    return [];
  }

  private async linkedStudentIds(organizationId: string, parentUserId: string) {
    const links = await this.prisma.parentStudentLink.findMany({
      where: {
        organizationId,
        parentUserId,
        status: ParentLinkStatus.ACTIVE,
      },
      select: { studentProfileId: true },
    });
    return links.map((l) => l.studentProfileId);
  }

  private async assertCanViewStudent(
    organizationId: string,
    studentProfileId: string,
    tenant: TenantContext,
  ) {
    if (this.isStaffLike(tenant.role)) return;
    if (tenant.role === OrganizationMemberRole.STUDENT) {
      const mine = await this.prisma.studentProfile.findFirst({
        where: { organizationId, userId: tenant.userId },
      });
      if (mine?.id !== studentProfileId) {
        throw new ForbiddenException('Cannot view other student attendance');
      }
      return;
    }
    if (tenant.role === OrganizationMemberRole.PARENT) {
      const linked = await this.linkedStudentIds(organizationId, tenant.userId);
      if (!linked.includes(studentProfileId)) {
        throw new ForbiddenException('Not linked to this student');
      }
      return;
    }
    throw new ForbiddenException('Not allowed');
  }
}
