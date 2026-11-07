import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  FeeAssignmentStatus,
  FeeDiscountType,
  FeeInstallmentStatus,
  OrganizationMemberRole,
  ParentLinkStatus,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import type { TenantContext } from '../organizations/tenant.service';
import { isOrgWide } from '../organizations/tenant-scope';
import { PaymentsService } from '../payments/payments.service';
import {
  ApplyDiscountDto,
  AssignFeePlanDto,
  CheckoutDto,
  CreateFeePlanDto,
  CreateFeeRefundDto,
  FeeReportQueryDto,
  ManualPaymentDto,
} from './dto/fees.dto';

@Injectable()
export class FeesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly payments: PaymentsService,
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

  private async applyStudentVisibility(
    organizationId: string,
    tenant: TenantContext,
    where: Prisma.FeeAssignmentWhereInput,
    studentProfileId?: string,
  ) {
    if (isOrgWide(tenant)) {
      if (studentProfileId) where.studentProfileId = studentProfileId;
      return;
    }
    const allowed = await this.visibleStudentIds(organizationId, tenant);
    where.studentProfileId = studentProfileId
      ? allowed.includes(studentProfileId)
        ? studentProfileId
        : '00000000-0000-0000-0000-000000000000'
      : { in: allowed };
  }

  listPlans(organizationId: string) {
    return this.prisma.feePlan.findMany({
      where: { organizationId, isActive: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createPlan(
    organizationId: string,
    dto: CreateFeePlanDto,
    actorId: string,
  ) {
    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.feePlan.findUnique({
      where: { organizationId_code: { organizationId, code } },
    });
    if (existing) throw new BadRequestException('Fee plan code already exists');

    const plan = await this.prisma.feePlan.create({
      data: {
        organizationId,
        code,
        name: dto.name.trim(),
        description: dto.description,
        academicYearId: dto.academicYearId,
        courseId: dto.courseId,
        batchId: dto.batchId,
        totalAmountInPaise: dto.totalAmountInPaise,
        installmentCount: dto.installmentCount ?? 1,
      },
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'FEE_PLAN_CREATED',
      entityType: 'FeePlan',
      entityId: plan.id,
      after: plan,
    });
    return plan;
  }

  async listAssignments(
    organizationId: string,
    tenant: TenantContext,
    studentProfileId?: string,
  ) {
    const where: Prisma.FeeAssignmentWhereInput = {
      organizationId,
    };
    await this.applyStudentVisibility(
      organizationId,
      tenant,
      where,
      studentProfileId,
    );

    return this.prisma.feeAssignment.findMany({
      where,
      include: {
        feePlan: true,
        studentProfile: {
          include: {
            user: {
              select: { id: true, email: true, displayName: true },
            },
          },
        },
        installments: { orderBy: { sequence: 'asc' } },
        discounts: true,
      },
      orderBy: { assignedAt: 'desc' },
    });
  }

  async assignPlan(
    organizationId: string,
    dto: AssignFeePlanDto,
    actorId: string,
    tenant: TenantContext,
  ) {
    const plan = await this.prisma.feePlan.findFirst({
      where: { id: dto.feePlanId, organizationId, isActive: true },
    });
    if (!plan) throw new NotFoundException('Fee plan not found');

    const student = await this.prisma.studentProfile.findFirst({
      where: { id: dto.studentProfileId, organizationId },
    });
    if (!student) throw new NotFoundException('Student not found');

    if (!isOrgWide(tenant)) {
      const allowed = await this.visibleStudentIds(organizationId, tenant);
      if (!allowed.includes(student.id)) {
        throw new ForbiddenException('Student outside your scope');
      }
    }
    const discount = dto.discountAmountInPaise ?? 0;
    if (discount < 0 || discount > plan.totalAmountInPaise) {
      throw new BadRequestException('Invalid discount');
    }
    const net = plan.totalAmountInPaise - discount;
    const count = Math.max(1, plan.installmentCount);
    const base = Math.floor(net / count);
    const remainder = net - base * count;
    const firstDue = dto.firstDueDate
      ? new Date(dto.firstDueDate)
      : new Date();

    const assignment = await this.prisma.$transaction(async (tx) => {
      const created = await tx.feeAssignment.create({
        data: {
          organizationId,
          feePlanId: plan.id,
          studentProfileId: student.id,
          status: FeeAssignmentStatus.PENDING,
          currency: plan.currency,
          grossAmountInPaise: plan.totalAmountInPaise,
          discountAmountInPaise: discount,
          netAmountInPaise: net,
          assignedByUserId: actorId,
          installments: {
            create: Array.from({ length: count }, (_, i) => {
              const due = new Date(firstDue);
              due.setMonth(due.getMonth() + i);
              return {
                organizationId,
                sequence: i + 1,
                label: `Installment ${i + 1}`,
                dueDate: due,
                amountInPaise: base + (i === count - 1 ? remainder : 0),
                status: FeeInstallmentStatus.PENDING,
              };
            }),
          },
          ...(discount > 0
            ? {
                discounts: {
                  create: {
                    organizationId,
                    type: FeeDiscountType.FIXED,
                    value: discount,
                    amountInPaise: discount,
                    reason: 'Assignment discount',
                    appliedByUserId: actorId,
                  },
                },
              }
            : {}),
        },
        include: { installments: true, feePlan: true },
      });
      return created;
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'FEE_ASSIGNMENT_CREATED',
      entityType: 'FeeAssignment',
      entityId: assignment.id,
      after: assignment,
    });
    return assignment;
  }

  async applyDiscount(
    organizationId: string,
    assignmentId: string,
    dto: ApplyDiscountDto,
    actorId: string,
  ) {
    const assignment = await this.prisma.feeAssignment.findFirst({
      where: { id: assignmentId, organizationId },
      include: { installments: true },
    });
    if (!assignment) throw new NotFoundException('Fee assignment not found');
    if (assignment.paidAmountInPaise > 0) {
      throw new BadRequestException('Cannot discount after payments started');
    }

    const amountInPaise =
      dto.type === 'PERCENT'
        ? Math.floor((assignment.grossAmountInPaise * dto.value) / 100)
        : dto.value;
    if (amountInPaise <= 0 || amountInPaise >= assignment.grossAmountInPaise) {
      throw new BadRequestException('Invalid discount amount');
    }

    const net = assignment.grossAmountInPaise - amountInPaise;
    const count = assignment.installments.length || 1;
    const base = Math.floor(net / count);
    const remainder = net - base * count;

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.feeDiscount.create({
        data: {
          organizationId,
          feeAssignmentId: assignmentId,
          type: dto.type as FeeDiscountType,
          value: dto.value,
          amountInPaise,
          reason: dto.reason,
          appliedByUserId: actorId,
        },
      });

      for (const inst of assignment.installments) {
        await tx.feeInstallment.update({
          where: { id: inst.id },
          data: {
            amountInPaise:
              base + (inst.sequence === count ? remainder : 0),
          },
        });
      }

      return tx.feeAssignment.update({
        where: { id: assignmentId },
        data: {
          discountAmountInPaise: amountInPaise,
          netAmountInPaise: net,
        },
        include: { installments: true, discounts: true },
      });
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'FEE_DISCOUNT_APPLIED',
      entityType: 'FeeAssignment',
      entityId: assignmentId,
      after: updated,
    });
    return updated;
  }

  async checkout(
    organizationId: string,
    installmentId: string,
    dto: CheckoutDto,
    actorUserId: string,
    tenant: TenantContext,
  ) {
    if (!isOrgWide(tenant)) {
      const installment = await this.prisma.feeInstallment.findFirst({
        where: { id: installmentId, organizationId },
        include: { assignment: true },
      });
      if (!installment) throw new NotFoundException('Installment not found');
      const allowed = await this.visibleStudentIds(organizationId, tenant);
      if (!allowed.includes(installment.assignment.studentProfileId)) {
        throw new ForbiddenException('Cannot pay for this installment');
      }
    }

    return this.payments.createFeeCheckout({
      organizationId,
      installmentId,
      actorUserId,
      idempotencyKey: dto.idempotencyKey,
    });
  }

  async manualPay(
    organizationId: string,
    installmentId: string,
    dto: ManualPaymentDto,
    actorId: string,
  ) {
    const payment = await this.payments.recordManualPayment({
      organizationId,
      installmentId,
      amountInPaise: dto.amountInPaise,
      method: dto.method,
      referenceNumber: dto.referenceNumber,
      remarks: dto.remarks,
      actorUserId: actorId,
      paidAt: dto.paidAt ? new Date(dto.paidAt) : undefined,
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'FEE_MANUAL_PAYMENT',
      entityType: 'Payment',
      entityId: payment.id,
      after: payment,
    });
    return payment;
  }

  async studentLedger(
    organizationId: string,
    studentProfileId: string,
    tenant: TenantContext,
  ) {
    if (!isOrgWide(tenant)) {
      const allowed = await this.visibleStudentIds(organizationId, tenant);
      if (!allowed.includes(studentProfileId)) {
        throw new ForbiddenException('Cannot view this student ledger');
      }
    }

    const assignments = await this.prisma.feeAssignment.findMany({
      where: { organizationId, studentProfileId },
      include: {
        feePlan: true,
        installments: { orderBy: { sequence: 'asc' } },
        discounts: true,
      },
    });

    const payments = await this.prisma.payment.findMany({
      where: {
        organizationId,
        studentProfileId,
        purpose: 'INSTITUTE_FEE',
        status: PaymentStatus.SUCCESS,
      },
      include: { receipts: true },
      orderBy: { paidAt: 'desc' },
    });

    const assigned = assignments.reduce((s, a) => s + a.netAmountInPaise, 0);
    const paid = assignments.reduce((s, a) => s + a.paidAmountInPaise, 0);
    return {
      studentProfileId,
      totals: {
        assignedInPaise: assigned,
        paidInPaise: paid,
        pendingInPaise: Math.max(0, assigned - paid),
      },
      assignments,
      payments,
    };
  }

  async listReceipts(
    organizationId: string,
    tenant: TenantContext,
    studentProfileId?: string,
  ) {
    if (!isOrgWide(tenant)) {
      const allowed = await this.visibleStudentIds(organizationId, tenant);
      if (studentProfileId && !allowed.includes(studentProfileId)) {
        throw new ForbiddenException('Cannot view these receipts');
      }
      const scoped =
        studentProfileId ?? (allowed.length === 1 ? allowed[0] : undefined);
      if (!scoped) {
        throw new ForbiddenException('studentProfileId required');
      }
      return this.payments.listReceipts(organizationId, scoped);
    }
    return this.payments.listReceipts(organizationId, studentProfileId);
  }

  async createRefund(
    organizationId: string,
    dto: CreateFeeRefundDto,
    actorId: string,
    tenant: TenantContext,
  ) {
    if (!isOrgWide(tenant)) {
      const payment = await this.prisma.payment.findFirst({
        where: { id: dto.paymentId, organizationId },
        select: { studentProfileId: true },
      });
      if (!payment?.studentProfileId) {
        throw new NotFoundException('Payment not found');
      }
      const allowed = await this.visibleStudentIds(organizationId, tenant);
      if (!allowed.includes(payment.studentProfileId)) {
        throw new ForbiddenException('Payment outside your scope');
      }
    }
    const refund = await this.payments.createRefund({
      organizationId,
      paymentId: dto.paymentId,
      amountInPaise: dto.amountInPaise,
      reason: dto.reason,
      actorUserId: actorId,
    });
    await this.audit.log({
      actorId,
      organizationId,
      action: 'FEE_REFUND_CREATED',
      entityType: 'FeeRefund',
      entityId: refund.id,
      after: refund,
    });
    return refund;
  }

  async report(
    organizationId: string,
    query: FeeReportQueryDto = {},
    tenant?: TenantContext,
  ) {
    const assignmentWhere: Prisma.FeeAssignmentWhereInput = {
      organizationId,
    };
    if (query.batchId || query.courseId) {
      assignmentWhere.feePlan = {
        ...(query.batchId ? { batchId: query.batchId } : {}),
        ...(query.courseId ? { courseId: query.courseId } : {}),
      };
    }
    if (tenant && !isOrgWide(tenant)) {
      const allowed = await this.visibleStudentIds(organizationId, tenant);
      assignmentWhere.studentProfileId = { in: allowed };
    }

    const assignments = await this.prisma.feeAssignment.findMany({
      where: assignmentWhere,
      include: { installments: true },
    });

    const paymentWhere: Prisma.PaymentWhereInput = {
      organizationId,
      purpose: 'INSTITUTE_FEE',
      status: PaymentStatus.SUCCESS,
    };
    if (tenant && !isOrgWide(tenant)) {
      const allowed = await this.visibleStudentIds(organizationId, tenant);
      paymentWhere.studentProfileId = { in: allowed };
    }
    if (query.from || query.to) {
      paymentWhere.paidAt = {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lte: new Date(query.to) } : {}),
      };
    }

    const payments = await this.prisma.payment.findMany({ where: paymentWhere });
    const now = new Date();
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);

    const assigned = assignments.reduce((s, a) => s + a.netAmountInPaise, 0);
    const collected = assignments.reduce((s, a) => s + a.paidAmountInPaise, 0);
    const overdueInstallments = assignments
      .flatMap((a) => a.installments)
      .filter(
        (i) =>
          i.status !== FeeInstallmentStatus.PAID &&
          i.status !== FeeInstallmentStatus.WAIVED &&
          i.status !== FeeInstallmentStatus.CANCELLED &&
          i.dueDate < now,
      );

    const todayCollected = payments
      .filter((p) => p.paidAt && p.paidAt >= startOfDay)
      .reduce((s, p) => s + p.amountInPaise, 0);

    return {
      totals: {
        assignedInPaise: assigned,
        collectedInPaise: collected,
        pendingInPaise: Math.max(0, assigned - collected),
        overdueInPaise: overdueInstallments.reduce(
          (s, i) => s + (i.amountInPaise - i.paidAmountInPaise),
          0,
        ),
        todayCollectedInPaise: todayCollected,
        paymentCount: payments.length,
      },
      overdueCount: overdueInstallments.length,
    };
  }

  private async visibleStudentIds(
    organizationId: string,
    tenant: TenantContext,
  ) {
    if (tenant.role === OrganizationMemberRole.STUDENT) {
      const mine = await this.prisma.studentProfile.findFirst({
        where: { organizationId, userId: tenant.userId },
      });
      return mine ? [mine.id] : [];
    }
    if (tenant.role === OrganizationMemberRole.PARENT) {
      const links = await this.prisma.parentStudentLink.findMany({
        where: {
          organizationId,
          parentUserId: tenant.userId,
          status: ParentLinkStatus.ACTIVE,
        },
        select: { studentProfileId: true },
      });
      return links.map((l) => l.studentProfileId);
    }
    if (tenant.scope.kind === 'BRANCH') {
      const rows = await this.prisma.studentProfile.findMany({
        where: {
          organizationId,
          branchId: { in: tenant.scope.branchIds },
        },
        select: { id: true },
      });
      return rows.map((r) => r.id);
    }
    if (tenant.scope.kind === 'BATCH') {
      if (!tenant.scope.batchIds.length) return [];
      const rows = await this.prisma.studentProfile.findMany({
        where: {
          organizationId,
          enrollments: {
            some: {
              status: 'ACTIVE',
              batchId: { in: tenant.scope.batchIds },
            },
          },
        },
        select: { id: true },
      });
      return rows.map((r) => r.id);
    }
    return [];
  }
}
