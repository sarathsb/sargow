import { OrganizationMemberRole } from '@prisma/client';
import { branchScope, orgWideScope } from '../organizations/tenant-scope';
import type { TenantContext } from '../organizations/tenant.service';
import { ReportsService } from './reports.service';

const ORG = '11111111-1111-1111-1111-111111111111';
const BRANCH_A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const BRANCH_B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const BATCH_B = 'dddddddd-dddd-dddd-dddd-dddddddddddd';

function tenant(
  scope: TenantContext['scope'],
  role: OrganizationMemberRole = OrganizationMemberRole.STAFF,
): TenantContext {
  return {
    organizationId: ORG,
    userId: 'user-1',
    membershipId: 'm-1',
    role,
    permissions: ['report.dashboard', 'report.export', 'report.batch'],
    scope,
  };
}

describe('ReportsService branch isolation (aggregates)', () => {
  function buildPrisma() {
    return {
      studentProfile: {
        count: jest.fn().mockResolvedValue(10),
        findMany: jest.fn().mockResolvedValue([]),
      },
      staffProfile: { count: jest.fn().mockResolvedValue(2) },
      batch: {
        count: jest.fn().mockResolvedValue(1),
        findFirst: jest.fn().mockResolvedValue(null),
      },
      attendanceSession: { count: jest.fn().mockResolvedValue(0) },
      scheduledAssessment: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
      },
      feeAssignment: { findMany: jest.fn().mockResolvedValue([]) },
      feeInstallment: { findMany: jest.fn().mockResolvedValue([]) },
      payment: {
        aggregate: jest
          .fn()
          .mockResolvedValue({ _sum: { amountInPaise: 0 }, _count: 0 }),
      },
      announcement: { count: jest.fn().mockResolvedValue(0) },
      attendanceRecord: { groupBy: jest.fn().mockResolvedValue([]) },
      organizationMembership: { groupBy: jest.fn().mockResolvedValue([]) },
    };
  }

  it('dashboard student/staff/batch counts use BRANCH_A filters', async () => {
    const prisma = buildPrisma();
    const service = new ReportsService(prisma as never);
    await service.instituteDashboard(ORG, tenant(branchScope(BRANCH_A)));

    expect(prisma.studentProfile.count).toHaveBeenCalledWith({
      where: expect.objectContaining({
        organizationId: ORG,
        branchId: { in: [BRANCH_A] },
      }),
    });
    expect(prisma.staffProfile.count).toHaveBeenCalledWith({
      where: expect.objectContaining({
        organizationId: ORG,
        branchId: { in: [BRANCH_A] },
      }),
    });
    expect(prisma.batch.count).toHaveBeenCalledWith({
      where: expect.objectContaining({
        organizationId: ORG,
        branchId: { in: [BRANCH_A] },
      }),
    });
    // Must not query unscoped org-wide students
    const studentWhere = prisma.studentProfile.count.mock.calls[0][0].where;
    expect(JSON.stringify(studentWhere)).not.toContain(BRANCH_B);
  });

  it('dashboard fee aggregates scope through studentProfile branch', async () => {
    const prisma = buildPrisma();
    const service = new ReportsService(prisma as never);
    await service.instituteDashboard(ORG, tenant(branchScope(BRANCH_A)));
    expect(prisma.feeAssignment.findMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        organizationId: ORG,
        studentProfile: { branchId: { in: [BRANCH_A] } },
      }),
      select: expect.any(Object),
    });
  });

  it('batchReport returns null for out-of-scope BATCH_B', async () => {
    const prisma = buildPrisma();
    prisma.batch.findFirst.mockResolvedValue(null);
    const service = new ReportsService(prisma as never);
    const report = await service.batchReport(
      ORG,
      BATCH_B,
      tenant(branchScope(BRANCH_A)),
    );
    expect(report).toBeNull();
    expect(prisma.batch.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: BATCH_B,
          branchId: { in: [BRANCH_A] },
        }),
      }),
    );
  });

  it('exportStudentsCsv scopes student query to BRANCH_A', async () => {
    const prisma = buildPrisma();
    const service = new ReportsService(prisma as never);
    await service.exportStudentsCsv(ORG, tenant(branchScope(BRANCH_A)));
    expect(prisma.studentProfile.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: ORG,
          branchId: { in: [BRANCH_A] },
        }),
      }),
    );
  });

  it('org-wide dashboard has no branchId constraint on students', async () => {
    const prisma = buildPrisma();
    const service = new ReportsService(prisma as never);
    await service.instituteDashboard(
      ORG,
      tenant(orgWideScope(), OrganizationMemberRole.OWNER),
    );
    const where = prisma.studentProfile.count.mock.calls[0][0].where;
    expect(where.branchId).toBeUndefined();
  });
});
