import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, RoleCode } from '@prisma/client';
import {
  pageMeta,
  paginate,
  PaginationQueryDto,
} from '../../common/dto/pagination.dto';
import { PrismaService } from '../../prisma/prisma.module';
import {
  PatchAdminUserStatusDto,
  PutAdminUserRolesDto,
} from './dto/admin-users.dto';

const userListSelect = {
  id: true,
  email: true,
  displayName: true,
  isActive: true,
  isSuspended: true,
  createdAt: true,
  roles: {
    select: { role: { select: { code: true, name: true } } },
  },
  subscriptions: {
    where: { status: 'ACTIVE' as const, endsAt: { gt: new Date() } },
    take: 1,
    select: { plan: { select: { name: true } } },
  },
} satisfies Prisma.UserSelect;

function jsonLabel(value: Prisma.JsonValue | null | undefined): string | null {
  if (value == null) return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, string>;
    return record.en ?? Object.values(record)[0] ?? null;
  }
  return null;
}

function mapListUser(
  row: Prisma.UserGetPayload<{ select: typeof userListSelect }>,
) {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    roles: row.roles.map((r) => ({
      code: r.role.code,
      name: r.role.name,
    })),
    isActive: row.isActive,
    isSuspended: row.isSuspended,
    createdAt: row.createdAt,
    planName: jsonLabel(row.subscriptions[0]?.plan.name ?? null),
  };
}

@Injectable()
export class AdminUsersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: PaginationQueryDto) {
    const { skip, take, page, limit } = paginate(query.page, query.limit);
    const search = query.search?.trim();
    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      ...(search
        ? {
            OR: [
              { email: { contains: search, mode: 'insensitive' } },
              { displayName: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        select: userListSelect,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: rows.map(mapListUser),
      meta: pageMeta(total, page, limit),
    };
  }

  async getById(id: string) {
    const user = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        email: true,
        phone: true,
        displayName: true,
        locale: true,
        isActive: true,
        isSuspended: true,
        emailVerified: true,
        phoneVerified: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
        roles: {
          select: {
            assignedAt: true,
            role: {
              select: {
                id: true,
                code: true,
                name: true,
                description: true,
                permissions: {
                  select: {
                    permission: { select: { code: true, description: true } },
                  },
                },
              },
            },
          },
        },
        subscriptions: {
          where: { status: 'ACTIVE', endsAt: { gt: new Date() } },
          take: 1,
          select: { plan: { select: { id: true, name: true, code: true } } },
        },
      },
    });
    if (!user) throw new NotFoundException('User not found');

    const permissionMap = new Map<string, string | null>();
    for (const ur of user.roles) {
      for (const rp of ur.role.permissions) {
        permissionMap.set(rp.permission.code, rp.permission.description);
      }
    }

    return {
      id: user.id,
      email: user.email,
      phone: user.phone,
      displayName: user.displayName,
      locale: user.locale,
      isActive: user.isActive,
      isSuspended: user.isSuspended,
      emailVerified: user.emailVerified,
      phoneVerified: user.phoneVerified,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      roles: user.roles.map((ur) => ({
        code: ur.role.code,
        name: ur.role.name,
        description: ur.role.description,
        assignedAt: ur.assignedAt,
        permissions: ur.role.permissions.map((rp) => rp.permission.code),
      })),
      permissions: [...permissionMap.entries()].map(([code, description]) => ({
        code,
        description,
      })),
      activePlan: user.subscriptions[0]?.plan
        ? {
            id: user.subscriptions[0].plan.id,
            code: user.subscriptions[0].plan.code,
            name: jsonLabel(user.subscriptions[0].plan.name),
          }
        : null,
    };
  }

  async patchStatus(id: string, dto: PatchAdminUserStatusDto) {
    if (dto.isActive === undefined && dto.isSuspended === undefined) {
      throw new BadRequestException('Provide isActive and/or isSuspended');
    }
    await this.assertUserExists(id);
    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.isSuspended !== undefined
          ? { isSuspended: dto.isSuspended }
          : {}),
      },
      select: userListSelect,
    });
    return mapListUser(updated);
  }

  async setRoles(id: string, dto: PutAdminUserRolesDto) {
    await this.assertUserExists(id);
    const uniqueCodes = [...new Set(dto.roleCodes)] as RoleCode[];
    const roles = await this.prisma.role.findMany({
      where: { code: { in: uniqueCodes } },
      select: { id: true, code: true },
    });
    if (roles.length !== uniqueCodes.length) {
      const found = new Set(roles.map((r) => r.code));
      const missing = uniqueCodes.filter((c) => !found.has(c));
      throw new BadRequestException(
        `Unknown role codes: ${missing.join(', ')}`,
      );
    }

    await this.prisma.$transaction([
      this.prisma.userRole.deleteMany({ where: { userId: id } }),
      this.prisma.userRole.createMany({
        data: roles.map((r) => ({ userId: id, roleId: r.id })),
      }),
    ]);

    return this.getById(id);
  }

  listRoles() {
    return this.prisma.role
      .findMany({
        orderBy: { code: 'asc' },
        select: {
          id: true,
          code: true,
          name: true,
          description: true,
          permissions: {
            select: {
              permission: { select: { code: true, description: true } },
            },
          },
        },
      })
      .then((roles) =>
        roles.map((role) => ({
          id: role.id,
          code: role.code,
          name: role.name,
          description: role.description,
          permissions: role.permissions.map((rp) => ({
            code: rp.permission.code,
            description: rp.permission.description,
          })),
        })),
      );
  }

  private async assertUserExists(id: string) {
    const row = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!row) throw new NotFoundException('User not found');
  }
}
