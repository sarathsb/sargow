import { Injectable, NotFoundException } from '@nestjs/common';
import { PlannerItemStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import {
  CreatePlannerItemDto,
  PlannerListQueryDto,
  UpdatePlannerItemDto,
} from './dto/planner.dto';

@Injectable()
export class PlannerService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string, query: PlannerListQueryDto) {
    const scheduledAt: Prisma.DateTimeNullableFilter | undefined =
      query.from || query.to
        ? {
            ...(query.from ? { gte: new Date(query.from) } : {}),
            ...(query.to ? { lte: new Date(query.to) } : {}),
          }
        : undefined;

    return this.prisma.plannerItem.findMany({
      where: {
        userId,
        ...(query.status ? { status: query.status } : {}),
        ...(scheduledAt ? { scheduledAt } : {}),
      },
      orderBy: [{ scheduledAt: 'asc' }, { createdAt: 'desc' }],
      take: 500, // hard cap: a learner's planner grows forever
    });
  }

  create(userId: string, dto: CreatePlannerItemDto) {
    return this.prisma.plannerItem.create({
      data: {
        userId,
        title: dto.title.trim(),
        notes: dto.notes?.trim(),
        scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : undefined,
        relatedType: dto.relatedType?.trim(),
        relatedId: dto.relatedId,
      },
    });
  }

  async update(userId: string, id: string, dto: UpdatePlannerItemDto) {
    const existing = await this.findOwned(userId, id);
    return this.prisma.plannerItem.update({
      where: { id: existing.id },
      data: {
        title: dto.title?.trim(),
        notes:
          dto.notes === undefined ? undefined : (dto.notes?.trim() ?? null),
        scheduledAt:
          dto.scheduledAt === undefined
            ? undefined
            : dto.scheduledAt
              ? new Date(dto.scheduledAt)
              : null,
        status: dto.status,
        relatedType:
          dto.relatedType === undefined
            ? undefined
            : (dto.relatedType?.trim() ?? null),
        relatedId:
          dto.relatedId === undefined ? undefined : (dto.relatedId ?? null),
      },
    });
  }

  async remove(userId: string, id: string) {
    const existing = await this.findOwned(userId, id);
    await this.prisma.plannerItem.delete({ where: { id: existing.id } });
    return { id, deleted: true };
  }

  async markDone(userId: string, id: string) {
    const existing = await this.findOwned(userId, id);
    return this.prisma.plannerItem.update({
      where: { id: existing.id },
      data: { status: PlannerItemStatus.DONE },
    });
  }

  private async findOwned(userId: string, id: string) {
    const row = await this.prisma.plannerItem.findFirst({
      where: { id, userId },
    });
    if (!row) throw new NotFoundException('Planner item not found');
    return row;
  }
}
