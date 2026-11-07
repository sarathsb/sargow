import { Injectable } from '@nestjs/common';
import {
  FeeInstallmentStatus,
  MembershipStatus,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import type { TenantContext } from '../organizations/tenant.service';
import {
  assertBatchAccess,
  assertBranchAccess,
  batchScopeWhere,
  isOrgWide,
  staffProfileScopeWhere,
  studentProfileScopeWhere,
} from '../organizations/tenant-scope';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async instituteDashboard(organizationId: string, tenant: TenantContext) {
    const now = new Date();
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);
    const inSevenDays = new Date(now);
    inSevenDays.setDate(inSevenDays.getDate() + 7);

    const studentWhere: Prisma.StudentProfileWhereInput = {
      organizationId,
      status: 'ACTIVE',
      ...studentProfileScopeWhere(tenant),
    };
    const staffWhere: Prisma.StaffProfileWhereInput = {
      organizationId,
      status: 'ACTIVE',
      ...staffProfileScopeWhere(tenant),
    };
    const batchWhere: Prisma.BatchWhereInput = {
      organizationId,
      status: 'ACTIVE',
      deletedAt: null,
      ...batchScopeWhere(tenant),
    };
    const assessmentWhere: Prisma.ScheduledAssessmentWhereInput = {
      organizationId,
      status: { in: ['SCHEDULED', 'LIVE'] },
      startsAt: { gte: now, lte: inSevenDays },
      ...(isOrgWide(tenant) ? {} : { batch: batchScopeWhere(tenant) }),
    };
    const attendanceWhere: Prisma.AttendanceSessionWhereInput = {
      organizationId,
      status: 'OPEN',
      ...(isOrgWide(tenant) ? {} : { batch: batchScopeWhere(tenant) }),
    };
    const feeAssignmentWhere: Prisma.FeeAssignmentWhereInput = {
      organizationId,
      ...(isOrgWide(tenant)
        ? {}
        : { studentProfile: studentProfileScopeWhere(tenant) }),
    };
    const installmentWhere: Prisma.FeeInstallmentWhereInput = {
      organizationId,
      dueDate: { lt: now },
      status: {
        in: [
          FeeInstallmentStatus.PENDING,
          FeeInstallmentStatus.PARTIALLY_PAID,
          FeeInstallmentStatus.OVERDUE,
        ],
      },
      ...(isOrgWide(tenant)
        ? {}
        : {
            assignment: {
              studentProfile: studentProfileScopeWhere(tenant),
            },
          }),
    };
    const paymentWhere: Prisma.PaymentWhereInput = {
      organizationId,
      purpose: 'INSTITUTE_FEE',
      status: PaymentStatus.SUCCESS,
      paidAt: { gte: startOfDay },
      ...(isOrgWide(tenant)
        ? {}
        : { studentProfile: studentProfileScopeWhere(tenant) }),
    };

    const [
      students,
      staff,
      batches,
      openAttendance,
      upcomingExams,
      feeAssignments,
      overdueInstallments,
      todayPayments,
      unreadAnnouncements,
    ] = await Promise.all([
      this.prisma.studentProfile.count({ where: studentWhere }),
      this.prisma.staffProfile.count({ where: staffWhere }),
      this.prisma.batch.count({ where: batchWhere }),
      this.prisma.attendanceSession.count({ where: attendanceWhere }),
      this.prisma.scheduledAssessment.count({ where: assessmentWhere }),
      this.prisma.feeAssignment.findMany({
        where: feeAssignmentWhere,
        select: {
          netAmountInPaise: true,
          paidAmountInPaise: true,
        },
      }),
      this.prisma.feeInstallment.findMany({
        where: installmentWhere,
        select: { amountInPaise: true, paidAmountInPaise: true },
      }),
      this.prisma.payment.aggregate({
        where: paymentWhere,
        _sum: { amountInPaise: true },
        _count: true,
      }),
      this.prisma.announcement.count({
        where: {
          organizationId,
          status: 'PUBLISHED',
          publishedAt: {
            gte: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000),
          },
          ...(isOrgWide(tenant)
            ? {}
            : tenant.scope.kind === 'BATCH' && tenant.scope.batchIds.length
              ? {
                  OR: [
                    { batchId: null },
                    { batchId: { in: tenant.scope.batchIds } },
                  ],
                }
              : tenant.scope.kind === 'BRANCH'
                ? {
                    OR: [
                      { batchId: null },
                      { batch: { branchId: { in: tenant.scope.branchIds } } },
                    ],
                  }
                : {}),
        },
      }),
    ]);

    const assigned = feeAssignments.reduce((s, a) => s + a.netAmountInPaise, 0);
    const collected = feeAssignments.reduce(
      (s, a) => s + a.paidAmountInPaise,
      0,
    );
    const overdueInPaise = overdueInstallments.reduce(
      (s, i) => s + Math.max(0, i.amountInPaise - i.paidAmountInPaise),
      0,
    );

    const recentAssessments = await this.prisma.scheduledAssessment.findMany({
      where: {
        organizationId,
        ...(isOrgWide(tenant) ? {} : { batch: batchScopeWhere(tenant) }),
      },
      orderBy: { startsAt: 'desc' },
      take: 5,
      include: {
        batch: { select: { id: true, name: true, code: true } },
        _count: { select: { attempts: true } },
      },
    });

    const lowAttendance = await this.lowAttendancePreview(
      organizationId,
      tenant,
    );

    return {
      counts: {
        students,
        staff,
        batches,
        openAttendanceSessions: openAttendance,
        upcomingExams,
        recentAnnouncements: unreadAnnouncements,
      },
      fees: {
        assignedInPaise: assigned,
        collectedInPaise: collected,
        pendingInPaise: Math.max(0, assigned - collected),
        overdueInPaise,
        overdueInstallmentCount: overdueInstallments.length,
        todayCollectedInPaise: todayPayments._sum.amountInPaise ?? 0,
        todayPaymentCount: todayPayments._count,
      },
      recentAssessments: recentAssessments.map((a) => ({
        id: a.id,
        title: a.title,
        status: a.status,
        startsAt: a.startsAt,
        endsAt: a.endsAt,
        batch: a.batch,
        attemptCount: a._count.attempts,
      })),
      lowAttendanceStudents: lowAttendance,
    };
  }

  async studentAccessContext(
    organizationId: string,
    studentProfileId: string,
  ) {
    const student = await this.prisma.studentProfile.findFirst({
      where: { id: studentProfileId, organizationId },
      select: {
        userId: true,
        branchId: true,
        enrollments: {
          where: { status: 'ACTIVE' },
          select: { batchId: true },
        },
        parentLinks: {
          where: { status: 'ACTIVE' },
          select: { parentUserId: true },
        },
      },
    });
    if (!student) return null;
    return {
      userId: student.userId,
      branchId: student.branchId,
      enrollmentBatchIds: student.enrollments.map((e) => e.batchId),
      linkedParentUserIds: student.parentLinks.map((l) => l.parentUserId),
    };
  }

  async studentReport(organizationId: string, studentProfileId: string) {
    const student = await this.prisma.studentProfile.findFirst({
      where: { id: studentProfileId, organizationId },
      include: {
        user: {
          select: { id: true, email: true, displayName: true },
        },
        course: { select: { id: true, name: true, code: true } },
        enrollments: {
          include: { batch: { select: { id: true, name: true, code: true } } },
        },
      },
    });
    if (!student) return null;

    const [attendance, fees, attempts] = await Promise.all([
      this.prisma.attendanceRecord.findMany({
        where: { organizationId, studentProfileId },
        select: { mark: true },
      }),
      this.prisma.feeAssignment.findMany({
        where: { organizationId, studentProfileId },
        select: {
          netAmountInPaise: true,
          paidAmountInPaise: true,
          status: true,
        },
      }),
      this.prisma.attempt.count({
        where: {
          userId: student.userId,
          quiz: { organizationId },
          status: 'SUBMITTED',
        },
      }),
    ]);

    const presentLike = attendance.filter((r) =>
      ['PRESENT', 'LATE', 'EXCUSED'].includes(r.mark),
    ).length;
    const pct =
      attendance.length === 0
        ? null
        : Math.round((presentLike / attendance.length) * 1000) / 10;

    return {
      student,
      attendance: {
        totalSessions: attendance.length,
        percentage: pct,
        lowAttendance: pct !== null && pct < 75,
      },
      fees: {
        assignedInPaise: fees.reduce((s, f) => s + f.netAmountInPaise, 0),
        paidInPaise: fees.reduce((s, f) => s + f.paidAmountInPaise, 0),
        assignments: fees.length,
      },
      examAttemptsSubmitted: attempts,
    };
  }

  async batchReport(
    organizationId: string,
    batchId: string,
    tenant: TenantContext,
  ) {
    const batch = await this.prisma.batch.findFirst({
      where: {
        id: batchId,
        organizationId,
        deletedAt: null,
        ...batchScopeWhere(tenant),
      },
      include: {
        course: { select: { id: true, name: true, code: true } },
        _count: {
          select: {
            enrollments: true,
            scheduledAssessments: true,
            attendanceSessions: true,
          },
        },
      },
    });
    if (!batch) return null;

    assertBatchAccess(tenant, batch.id);
    if (tenant.scope.kind === 'BRANCH') {
      assertBranchAccess(tenant, batch.branchId);
    }

    const enrollments = await this.prisma.batchEnrollment.findMany({
      where: { organizationId, batchId, status: 'ACTIVE' },
      include: {
        student: {
          include: {
            user: {
              select: { id: true, email: true, displayName: true },
            },
          },
        },
      },
    });

    const assessments = await this.prisma.scheduledAssessment.findMany({
      where: { organizationId, batchId },
      orderBy: { startsAt: 'desc' },
      take: 10,
      include: { _count: { select: { attempts: true } } },
    });

    return {
      batch,
      enrollmentCount: enrollments.length,
      students: enrollments.map((e) => ({
        studentProfileId: e.student.id,
        user: e.student.user,
        status: e.status,
      })),
      assessments: assessments.map((a) => ({
        id: a.id,
        title: a.title,
        status: a.status,
        startsAt: a.startsAt,
        attemptCount: a._count.attempts,
      })),
      counts: batch._count,
    };
  }

  async examAnalytics(organizationId: string, tenant: TenantContext) {
    const assessments = await this.prisma.scheduledAssessment.findMany({
      where: {
        organizationId,
        ...(isOrgWide(tenant) ? {} : { batch: batchScopeWhere(tenant) }),
      },
      include: {
        batch: { select: { id: true, name: true, code: true } },
        quiz: { select: { id: true, totalMarks: true } },
        attempts: {
          where: { status: 'SUBMITTED' },
          select: { score: true, userId: true },
        },
      },
      orderBy: { startsAt: 'desc' },
      take: 50,
    });

    return assessments.map((a) => {
      const scores = a.attempts.map((x) => Number(x.score ?? 0));
      const avg =
        scores.length === 0
          ? null
          : Math.round(
              (scores.reduce((s, n) => s + n, 0) / scores.length) * 100,
            ) / 100;
      return {
        id: a.id,
        title: a.title,
        status: a.status,
        startsAt: a.startsAt,
        batch: a.batch,
        totalMarks: a.quiz.totalMarks,
        attemptCount: a.attempts.length,
        uniqueStudents: new Set(a.attempts.map((x) => x.userId)).size,
        averageScore: avg,
      };
    });
  }

  private async lowAttendancePreview(
    organizationId: string,
    tenant: TenantContext,
  ) {
    const sessionWhere: Prisma.AttendanceSessionWhereInput = {
      organizationId,
      ...(isOrgWide(tenant) ? {} : { batch: batchScopeWhere(tenant) }),
    };
    const sessions = await this.prisma.attendanceSession.count({
      where: sessionWhere,
    });
    if (sessions === 0) return [];

    const records = await this.prisma.attendanceRecord.groupBy({
      by: ['studentProfileId', 'mark'],
      where: {
        organizationId,
        studentProfile: {
          ...studentProfileScopeWhere(tenant),
        },
        ...(isOrgWide(tenant)
          ? {}
          : { session: { batch: batchScopeWhere(tenant) } }),
      },
      _count: true,
    });

    const byStudent = new Map<string, { total: number; presentLike: number }>();
    for (const row of records) {
      const cur = byStudent.get(row.studentProfileId) ?? {
        total: 0,
        presentLike: 0,
      };
      cur.total += row._count;
      if (['PRESENT', 'LATE', 'EXCUSED'].includes(row.mark)) {
        cur.presentLike += row._count;
      }
      byStudent.set(row.studentProfileId, cur);
    }

    const low = [...byStudent.entries()]
      .map(([studentProfileId, v]) => ({
        studentProfileId,
        percentage:
          v.total === 0
            ? 100
            : Math.round((v.presentLike / v.total) * 1000) / 10,
        totalSessions: v.total,
      }))
      .filter((s) => s.percentage < 75)
      .sort((a, b) => a.percentage - b.percentage)
      .slice(0, 10);

    if (!low.length) return [];

    const profiles = await this.prisma.studentProfile.findMany({
      where: {
        organizationId,
        id: { in: low.map((l) => l.studentProfileId) },
        ...studentProfileScopeWhere(tenant),
      },
      include: {
        user: { select: { email: true, displayName: true } },
      },
    });
    const map = new Map(profiles.map((p) => [p.id, p]));
    return low.map((l) => ({
      ...l,
      user: map.get(l.studentProfileId)?.user ?? null,
    }));
  }

  async membershipSummary(organizationId: string, tenant: TenantContext) {
    if (isOrgWide(tenant)) {
      return this.prisma.organizationMembership.groupBy({
        by: ['role'],
        where: { organizationId, status: MembershipStatus.ACTIVE },
        _count: true,
      });
    }

    // Branch/batch scoped: only memberships tied to visible staff or students.
    return this.prisma.organizationMembership.groupBy({
      by: ['role'],
      where: {
        organizationId,
        status: MembershipStatus.ACTIVE,
        OR: [
          {
            user: {
              staffProfiles: {
                some: {
                  organizationId,
                  ...staffProfileScopeWhere(tenant),
                },
              },
            },
          },
          {
            user: {
              studentProfiles: {
                some: {
                  organizationId,
                  ...studentProfileScopeWhere(tenant),
                },
              },
            },
          },
        ],
      },
      _count: true,
    });
  }

  async exportStudentsCsv(
    organizationId: string,
    tenant: TenantContext,
  ): Promise<string> {
    const students = await this.prisma.studentProfile.findMany({
      where: {
        organizationId,
        status: 'ACTIVE',
        ...studentProfileScopeWhere(tenant),
      },
      include: {
        user: { select: { email: true, displayName: true, phone: true } },
        course: { select: { code: true, name: true } },
        enrollments: {
          where: { status: 'ACTIVE' },
          include: { batch: { select: { code: true, name: true } } },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    const header = [
      'studentProfileId',
      'displayName',
      'email',
      'phone',
      'courseCode',
      'batches',
      'status',
    ];
    const rows = students.map((s) => [
      s.id,
      s.user.displayName ?? '',
      s.user.email ?? '',
      s.user.phone ?? '',
      s.course?.code ?? '',
      s.enrollments.map((e) => e.batch.code).join('|'),
      s.status,
    ]);
    return [header, ...rows]
      .map((cols) =>
        cols
          .map((c) => {
            const v = String(c ?? '');
            return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
          })
          .join(','),
      )
      .join('\n');
  }

  async exportDashboardCsv(
    organizationId: string,
    tenant: TenantContext,
  ): Promise<string> {
    const dash = await this.instituteDashboard(organizationId, tenant);
    const lines = [
      'metric,value',
      `students,${dash.counts.students}`,
      `staff,${dash.counts.staff}`,
      `batches,${dash.counts.batches}`,
      `openAttendanceSessions,${dash.counts.openAttendanceSessions}`,
      `upcomingExams,${dash.counts.upcomingExams}`,
      `feesAssignedInPaise,${dash.fees.assignedInPaise}`,
      `feesCollectedInPaise,${dash.fees.collectedInPaise}`,
      `feesPendingInPaise,${dash.fees.pendingInPaise}`,
      `feesOverdueInPaise,${dash.fees.overdueInPaise}`,
      `todayCollectedInPaise,${dash.fees.todayCollectedInPaise}`,
    ];
    return lines.join('\n');
  }

  /** Used by queue worker — org-wide export only (enqueue restricted below). */
  async exportStudentsCsvOrgWide(organizationId: string) {
    return this.exportStudentsCsv(organizationId, {
      organizationId,
      userId: 'system',
      membershipId: 'system',
      role: 'OWNER' as never,
      permissions: [],
      scope: { kind: 'ORG', branchIds: [], batchIds: [] },
    });
  }

  async exportDashboardCsvOrgWide(organizationId: string) {
    return this.exportDashboardCsv(organizationId, {
      organizationId,
      userId: 'system',
      membershipId: 'system',
      role: 'OWNER' as never,
      permissions: [],
      scope: { kind: 'ORG', branchIds: [], batchIds: [] },
    });
  }
}
