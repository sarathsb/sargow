import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { pageMeta, paginate } from '../../common/dto/pagination.dto';
import { parseSort } from '../../common/dto/list-query';
import { PrismaService } from '../../prisma/prisma.module';
import type { ListAuditLogsQueryDto } from './dto/list-audit-logs.dto';

const SORTABLE = ['createdAt', 'action', 'entityType'] as const;

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(params: {
    actorId?: string;
    organizationId?: string;
    action: string;
    entityType: string;
    entityId: string;
    before?: unknown;
    after?: unknown;
    ipAddress?: string;
    userAgent?: string;
  }) {
    return this.prisma.auditLog.create({
      data: {
        actorId: params.actorId,
        organizationId: params.organizationId,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        before:
          params.before === undefined
            ? undefined
            : (params.before as Prisma.InputJsonValue),
        after:
          params.after === undefined
            ? undefined
            : (params.after as Prisma.InputJsonValue),
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
      },
    });
  }

  async list(query: ListAuditLogsQueryDto) {
    const { skip, take, page, limit } = paginate(query.page, query.limit);
    const sort = parseSort(query.sort, SORTABLE, {
      field: 'createdAt',
      dir: 'desc',
    });
    const search = query.search?.trim();
    const where: Prisma.AuditLogWhereInput = {
      ...(query.action ? { action: query.action } : {}),
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(query.actorId ? { actorId: query.actorId } : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
      ...(search
        ? {
            OR: [
              { action: { contains: search, mode: 'insensitive' } },
              { entityType: { contains: search, mode: 'insensitive' } },
              { entityId: { contains: search, mode: 'insensitive' } },
              { actor: { email: { contains: search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        skip,
        take,
        orderBy: [{ [sort.field]: sort.dir }, { id: 'asc' }],
        include: {
          actor: { select: { id: true, displayName: true, email: true } },
          organization: { select: { id: true, name: true, code: true } },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { items, meta: pageMeta(total, page, limit) };
  }

  /** Distinct actions and entity types, for filter dropdowns. */
  async facets() {
    const [actions, entityTypes] = await Promise.all([
      this.prisma.auditLog.findMany({
        distinct: ['action'],
        select: { action: true },
        orderBy: { action: 'asc' },
        take: 500,
      }),
      this.prisma.auditLog.findMany({
        distinct: ['entityType'],
        select: { entityType: true },
        orderBy: { entityType: 'asc' },
        take: 500,
      }),
    ]);
    return {
      actions: actions.map((a) => a.action),
      entityTypes: entityTypes.map((e) => e.entityType),
    };
  }
}
