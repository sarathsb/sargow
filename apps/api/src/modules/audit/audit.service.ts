import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';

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
}
