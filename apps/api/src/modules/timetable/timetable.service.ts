import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import type { TenantContext } from '../organizations/tenant.service';
import {
  assertBatchAccess,
  assertBranchAccess,
  isOrgWide,
  timetableSlotScopeWhere,
} from '../organizations/tenant-scope';
import {
  CreateTimetableSlotDto,
  TimetableQueryDto,
  UpdateTimetableSlotDto,
} from './dto/timetable.dto';

@Injectable()
export class TimetableService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list(
    organizationId: string,
    query: TimetableQueryDto,
    tenant: TenantContext,
  ) {
    if (query.batchId) {
      // Validate requested batch is in scope before filtering.
      // Async validation happens via assertVisibleBatch in create/update;
      // for list we AND scope so out-of-scope batchId yields empty.
    }

    return this.prisma.timetableSlot.findMany({
      where: {
        organizationId,
        ...timetableSlotScopeWhere(tenant),
        ...(query.batchId ? { batchId: query.batchId } : {}),
        ...(query.dayOfWeek !== undefined
          ? { dayOfWeek: query.dayOfWeek }
          : {}),
      },
      include: {
        batch: { select: { id: true, name: true, code: true, branchId: true } },
      },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
  }

  async create(
    organizationId: string,
    dto: CreateTimetableSlotDto,
    actorId: string,
    tenant: TenantContext,
  ) {
    this.assertTimeRange(dto.startTime, dto.endTime);
    if (dto.batchId) {
      await this.assertVisibleBatch(organizationId, dto.batchId, tenant);
    } else if (!isOrgWide(tenant)) {
      throw new ForbiddenException(
        'Branch-scoped users must attach timetable slots to a visible batch',
      );
    }

    const slot = await this.prisma.timetableSlot.create({
      data: {
        organizationId,
        batchId: dto.batchId,
        dayOfWeek: dto.dayOfWeek,
        startTime: dto.startTime.trim(),
        endTime: dto.endTime.trim(),
        title: dto.title.trim(),
        subject: dto.subject?.trim(),
        teacherName: dto.teacherName?.trim(),
        room: dto.room?.trim(),
      },
      include: {
        batch: { select: { id: true, name: true, code: true, branchId: true } },
      },
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'TIMETABLE_SLOT_CREATED',
      entityType: 'TimetableSlot',
      entityId: slot.id,
      after: slot,
    });
    return slot;
  }

  async update(
    organizationId: string,
    slotId: string,
    dto: UpdateTimetableSlotDto,
    actorId: string,
    tenant: TenantContext,
  ) {
    const existing = await this.requireVisibleSlot(
      organizationId,
      slotId,
      tenant,
    );

    const start = dto.startTime ?? existing.startTime;
    const end = dto.endTime ?? existing.endTime;
    this.assertTimeRange(start, end);

    if (dto.batchId) {
      await this.assertVisibleBatch(organizationId, dto.batchId, tenant);
    }

    const slot = await this.prisma.timetableSlot.update({
      where: { id: slotId },
      data: {
        batchId: dto.batchId === undefined ? undefined : dto.batchId,
        dayOfWeek: dto.dayOfWeek,
        startTime: dto.startTime?.trim(),
        endTime: dto.endTime?.trim(),
        title: dto.title?.trim(),
        subject:
          dto.subject === undefined ? undefined : (dto.subject?.trim() ?? null),
        teacherName:
          dto.teacherName === undefined
            ? undefined
            : (dto.teacherName?.trim() ?? null),
        room: dto.room === undefined ? undefined : (dto.room?.trim() ?? null),
      },
      include: {
        batch: { select: { id: true, name: true, code: true, branchId: true } },
      },
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'TIMETABLE_SLOT_UPDATED',
      entityType: 'TimetableSlot',
      entityId: slot.id,
      before: existing,
      after: slot,
    });
    return slot;
  }

  async remove(
    organizationId: string,
    slotId: string,
    actorId: string,
    tenant: TenantContext,
  ) {
    const existing = await this.requireVisibleSlot(
      organizationId,
      slotId,
      tenant,
    );

    await this.prisma.timetableSlot.delete({ where: { id: slotId } });
    await this.audit.log({
      actorId,
      organizationId,
      action: 'TIMETABLE_SLOT_DELETED',
      entityType: 'TimetableSlot',
      entityId: slotId,
      before: existing,
    });
    return { id: slotId, deleted: true };
  }

  private async requireVisibleSlot(
    organizationId: string,
    slotId: string,
    tenant: TenantContext,
  ) {
    const existing = await this.prisma.timetableSlot.findFirst({
      where: {
        id: slotId,
        organizationId,
        ...timetableSlotScopeWhere(tenant),
      },
      include: {
        batch: { select: { id: true, branchId: true } },
      },
    });
    if (!existing) throw new NotFoundException('Timetable slot not found');
    return existing;
  }

  private async assertVisibleBatch(
    organizationId: string,
    batchId: string,
    tenant: TenantContext,
  ) {
    const batch = await this.prisma.batch.findFirst({
      where: { id: batchId, organizationId, deletedAt: null },
      select: { id: true, branchId: true },
    });
    if (!batch) throw new NotFoundException('Batch not found');
    assertBatchAccess(tenant, batch.id);
    if (tenant.scope.kind === 'BRANCH') {
      assertBranchAccess(tenant, batch.branchId);
    }
    if (
      tenant.scope.kind === 'BATCH' &&
      !tenant.scope.batchIds.includes(batch.id)
    ) {
      throw new ForbiddenException('Batch access denied');
    }
    return batch;
  }

  private assertTimeRange(start: string, end: string) {
    if (start >= end) {
      throw new BadRequestException('endTime must be after startTime');
    }
  }
}
