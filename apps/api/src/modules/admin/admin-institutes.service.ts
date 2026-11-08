import { Injectable } from '@nestjs/common';
import { FeeInstallmentStatus, LeadStatus, Prisma } from '@prisma/client';
import { pageMeta, paginate } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../prisma/prisma.module';
import {
  InstituteLeadsQueryDto,
  InstituteStudentsQueryDto,
} from './dto/admin-institutes.dto';

const ORGANIZATION = { select: { id: true, name: true, code: true } };
const OPEN_LEAD: LeadStatus[] = [
  LeadStatus.NEW,
  LeadStatus.CONTACTED,
  LeadStatus.FOLLOW_UP,
  LeadStatus.DEMO_CLASS,
];

/** Platform-wide reads across every institute, for super admins. */
@Injectable()
export class AdminInstitutesService {
  constructor(private readonly prisma: PrismaService) {}

  async overview() {
    const [orgs, students, staff, batches, branches, leads, fees] =
      await Promise.all([
        this.prisma.organization.findMany({
          where: { deletedAt: null },
          orderBy: { name: 'asc' },
          select: {
            id: true,
            name: true,
            code: true,
            status: true,
            contactEmail: true,
            phone: true,
            createdAt: true,
          },
        }),
        this.prisma.studentProfile.groupBy({
          by: ['organizationId'],
          _count: { _all: true },
        }),
        this.prisma.staffProfile.groupBy({
          by: ['organizationId'],
          _count: { _all: true },
        }),
        this.prisma.batch.groupBy({
          by: ['organizationId'],
          where: { deletedAt: null },
          _count: { _all: true },
        }),
        this.prisma.branch.groupBy({
          by: ['organizationId'],
          where: { deletedAt: null },
          _count: { _all: true },
        }),
        this.prisma.lead.groupBy({
          by: ['organizationId', 'status'],
          where: { deletedAt: null },
          _count: { _all: true },
        }),
        this.prisma.feeInstallment.groupBy({
          by: ['organizationId'],
          where: {
            status: {
              notIn: [
                FeeInstallmentStatus.CANCELLED,
                FeeInstallmentStatus.WAIVED,
              ],
            },
          },
          _sum: { amountInPaise: true, paidAmountInPaise: true },
        }),
      ]);

    const counted = (
      rows: Array<{ organizationId: string; _count: { _all: number } }>,
    ) => new Map(rows.map((r) => [r.organizationId, r._count._all]));
    const studentsBy = counted(students);
    const staffBy = counted(staff);
    const batchesBy = counted(batches);
    const branchesBy = counted(branches);
    const feesBy = new Map(fees.map((f) => [f.organizationId, f._sum]));

    const institutes = orgs.map((org) => {
      const orgLeads = leads.filter((l) => l.organizationId === org.id);
      const sum = feesBy.get(org.id);
      const billed = sum?.amountInPaise ?? 0;
      const collected = sum?.paidAmountInPaise ?? 0;
      return {
        ...org,
        students: studentsBy.get(org.id) ?? 0,
        staff: staffBy.get(org.id) ?? 0,
        batches: batchesBy.get(org.id) ?? 0,
        branches: branchesBy.get(org.id) ?? 0,
        openLeads: orgLeads
          .filter((l) => OPEN_LEAD.includes(l.status))
          .reduce((n, l) => n + l._count._all, 0),
        feesCollectedInPaise: collected,
        feesPendingInPaise: Math.max(0, billed - collected),
      };
    });

    const total = (pick: (row: (typeof institutes)[number]) => number) =>
      institutes.reduce((n, row) => n + pick(row), 0);
    return {
      totals: {
        institutes: institutes.length,
        students: total((r) => r.students),
        staff: total((r) => r.staff),
        batches: total((r) => r.batches),
        openLeads: total((r) => r.openLeads),
        feesCollectedInPaise: total((r) => r.feesCollectedInPaise),
        feesPendingInPaise: total((r) => r.feesPendingInPaise),
      },
      institutes,
    };
  }

  async students(query: InstituteStudentsQueryDto) {
    const { skip, take, page, limit } = paginate(query.page, query.limit);
    const search = query.search?.trim();
    const where: Prisma.StudentProfileWhereInput = {
      organization: { deletedAt: null },
      ...(query.organizationId ? { organizationId: query.organizationId } : {}),
      ...(search
        ? {
            OR: [
              { admissionNumber: { contains: search, mode: 'insensitive' } },
              {
                user: {
                  displayName: { contains: search, mode: 'insensitive' },
                },
              },
              { user: { email: { contains: search, mode: 'insensitive' } } },
              { user: { phone: { contains: search } } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.studentProfile.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          admissionNumber: true,
          status: true,
          createdAt: true,
          organization: ORGANIZATION,
          branch: { select: { id: true, name: true } },
          user: {
            select: { id: true, displayName: true, email: true, phone: true },
          },
        },
      }),
      this.prisma.studentProfile.count({ where }),
    ]);
    return { items, meta: pageMeta(total, page, limit) };
  }

  async leads(query: InstituteLeadsQueryDto) {
    const { skip, take, page, limit } = paginate(query.page, query.limit);
    const search = query.search?.trim();
    const where: Prisma.LeadWhereInput = {
      deletedAt: null,
      organization: { deletedAt: null },
      ...(query.organizationId ? { organizationId: query.organizationId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(search
        ? {
            OR: [
              { studentName: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.lead.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          studentName: true,
          parentName: true,
          phone: true,
          courseInterest: true,
          source: true,
          status: true,
          createdAt: true,
          organization: ORGANIZATION,
        },
      }),
      this.prisma.lead.count({ where }),
    ]);
    return { items, meta: pageMeta(total, page, limit) };
  }
}
