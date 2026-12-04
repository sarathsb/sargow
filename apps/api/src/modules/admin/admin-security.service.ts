import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { MailService } from '../engage/mail.service';
import { PrismaService } from '../../prisma/prisma.module';

export type Staff = {
  id: string;
  roles?: string[];
  permissions?: string[];
  ip?: string;
  userAgent?: string;
};

const LEARNER_ROLES = ['USER', 'PREMIUM_USER'];
/** Seeded roles: editable (except SUPER_ADMIN) but never deleted. */
export const BUILT_IN_ROLES = [
  'SUPER_ADMIN',
  'ADMIN',
  'CONTENT_MANAGER',
  'QUESTION_EDITOR',
  'SUPPORT_AGENT',
  'MARKETING_MANAGER',
  'ANALYST',
  ...LEARNER_ROLES,
];

const isSuper = (actor: Staff) => !!actor.roles?.includes('SUPER_ADMIN');
const withPermissions = {
  permissions: { select: { permission: { select: { code: true } } } },
} as const;
const codesOf = (role: {
  permissions: Array<{ permission: { code: string } }>;
}) => role.permissions.map((p) => p.permission.code);

/** Nobody hands out, or takes away, a permission they do not hold. */
function assertHolds(actor: Staff, permissions: string[]) {
  if (isSuper(actor)) return;
  const missing = permissions.filter((p) => !actor.permissions?.includes(p));
  if (missing.length)
    throw new ForbiddenException(
      `You do not have: ${[...new Set(missing)].join(', ')}`,
    );
}

@Injectable()
export class AdminSecurityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
  ) {}

  /** Checks a change of one user's roles to `codes` before it is saved. */
  async assertMayAssign(actor: Staff, userId: string, codes: string[]) {
    const held = (
      await this.prisma.userRole.findMany({
        where: { userId },
        select: { role: { select: { code: true } } },
      })
    ).map((r) => r.role.code);
    const changed = [
      ...codes.filter((c) => !held.includes(c)),
      ...held.filter((c) => !codes.includes(c)),
    ];
    if (
      userId === actor.id &&
      held.includes('SUPER_ADMIN') &&
      !codes.includes('SUPER_ADMIN')
    ) {
      throw new BadRequestException(
        "You can't remove your own super admin role",
      );
    }
    await this.assertMayHandle(actor, changed);
  }

  private async assertMayHandle(actor: Staff, roleCodes: string[]) {
    if (isSuper(actor) || !roleCodes.length) return;
    if (roleCodes.includes('SUPER_ADMIN'))
      throw new ForbiddenException('Only a super admin can do that');
    const roles = await this.prisma.role.findMany({
      where: { code: { in: roleCodes } },
      include: withPermissions,
    });
    assertHolds(actor, roles.flatMap(codesOf));
  }

  async listPermissions() {
    return this.prisma.permission.findMany({
      select: { code: true, description: true },
      orderBy: { code: 'asc' },
    });
  }

  async createRole(
    dto: {
      code: string;
      name: string;
      description?: string;
      permissions: string[];
    },
    actor: Staff,
  ) {
    assertHolds(actor, dto.permissions);
    if (await this.prisma.role.findUnique({ where: { code: dto.code } })) {
      throw new ConflictException('A role with this code already exists');
    }
    const permissionIds = await this.permissionIds(dto.permissions);
    const role = await this.prisma.role.create({
      data: {
        code: dto.code,
        name: dto.name,
        description: dto.description,
        permissions: {
          create: permissionIds.map((permissionId) => ({ permissionId })),
        },
      },
      select: { id: true },
    });
    await this.log(actor, 'ROLE_CREATED', 'Role', role.id, undefined, dto);
    return role;
  }

  async updateRole(
    id: string,
    dto: { name?: string; description?: string; permissions?: string[] },
    actor: Staff,
  ) {
    const role = await this.role(id);
    if (role.code === 'SUPER_ADMIN')
      throw new BadRequestException('The super admin role cannot be changed');
    const before = codesOf(role);
    if (dto.permissions) {
      const next = dto.permissions;
      assertHolds(actor, [
        ...next.filter((p) => !before.includes(p)),
        ...before.filter((p) => !next.includes(p)),
      ]);
      const permissionIds = await this.permissionIds(next);
      await this.prisma.$transaction([
        this.prisma.rolePermission.deleteMany({ where: { roleId: id } }),
        this.prisma.rolePermission.createMany({
          data: permissionIds.map((permissionId) => ({
            roleId: id,
            permissionId,
          })),
        }),
      ]);
    }
    await this.prisma.role.update({
      where: { id },
      data: { name: dto.name, description: dto.description },
    });
    await this.log(
      actor,
      'ROLE_UPDATED',
      'Role',
      id,
      { permissions: before },
      dto,
    );
    return { updated: true };
  }

  async deleteRole(id: string, actor: Staff) {
    const role = await this.role(id);
    if (BUILT_IN_ROLES.includes(role.code))
      throw new BadRequestException('Built-in roles cannot be deleted');
    if (role._count.users)
      throw new BadRequestException('Remove this role from its users first');
    assertHolds(actor, codesOf(role));
    await this.prisma.role.delete({ where: { id } });
    await this.log(actor, 'ROLE_DELETED', 'Role', id, {
      code: role.code,
      permissions: codesOf(role),
    });
    return { deleted: true };
  }

  /** A new staff account with no password; they set one with "Forgot password". */
  async invite(
    dto: { email: string; displayName?: string; roleCodes: string[] },
    actor: Staff,
  ) {
    const email = dto.email.trim().toLowerCase();
    const codes = [...new Set(dto.roleCodes)];
    if (!codes.some((c) => !LEARNER_ROLES.includes(c)))
      throw new BadRequestException('Pick a staff role');
    await this.assertMayHandle(actor, codes);
    const roles = await this.prisma.role.findMany({
      where: { code: { in: codes } },
      include: withPermissions,
    });
    if (roles.length !== codes.length)
      throw new BadRequestException('Unknown role');
    if (
      await this.prisma.user.findFirst({
        where: { email: { equals: email, mode: 'insensitive' } },
      })
    ) {
      throw new ConflictException(
        'This email already has an account. Give it the role from Users.',
      );
    }
    const user = await this.prisma.user.create({
      data: {
        email,
        displayName: dto.displayName,
        roles: { create: roles.map((r) => ({ roleId: r.id })) },
      },
      select: { id: true },
    });
    await this.log(actor, 'STAFF_INVITED', 'User', user.id, undefined, {
      roles: codes,
    });
    let emailed = this.mail.isConfigured();
    if (emailed) {
      await this.mail
        .send({
          to: email,
          subject: 'You have been added to the Sargow admin console',
          text: 'Open the admin console, choose "Forgot password", and enter this email address to set your password.',
        })
        .catch(() => {
          emailed = false;
        });
    }
    return { id: user.id, emailed };
  }

  /** Live sessions of everyone with a staff role. */
  async staffSessions() {
    const rows = await this.prisma.userSession.findMany({
      where: {
        revokedAt: null,
        expiresAt: { gt: new Date() },
        user: { roles: { some: { role: { code: { notIn: LEARNER_ROLES } } } } },
      },
      orderBy: { lastUsedAt: 'desc' },
      take: 200,
      select: {
        id: true,
        createdAt: true,
        lastUsedAt: true,
        ipAddress: true,
        deviceInfo: true,
        user: { select: { id: true, displayName: true, email: true } },
      },
    });
    return rows.map(({ deviceInfo, ...row }) => ({
      ...row,
      userAgent:
        (deviceInfo as { userAgent?: string } | null)?.userAgent ?? null,
    }));
  }

  async revokeSession(id: string, actor: Staff) {
    const { count } = await this.prisma.userSession.updateMany({
      where: { id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (count) await this.log(actor, 'SESSION_REVOKED', 'UserSession', id);
    return { revoked: count };
  }

  async unlock(userId: string, actor: Staff) {
    if (
      !(await this.prisma.user.findFirst({
        where: { id: userId, deletedAt: null },
        select: { id: true },
      }))
    ) {
      throw new NotFoundException('User not found');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { failedLoginCount: 0, lockedUntil: null },
    });
    await this.log(actor, 'USER_UNLOCKED', 'User', userId);
    return { unlocked: true };
  }

  private async role(id: string) {
    const role = await this.prisma.role.findUnique({
      where: { id },
      include: { ...withPermissions, _count: { select: { users: true } } },
    });
    if (!role) throw new NotFoundException('Role not found');
    return role;
  }

  private async permissionIds(codes: string[]) {
    const unique = [...new Set(codes)];
    const rows = await this.prisma.permission.findMany({
      where: { code: { in: unique } },
    });
    if (rows.length !== unique.length)
      throw new BadRequestException('Unknown permission');
    return rows.map((r) => r.id);
  }

  private log(
    actor: Staff,
    action: string,
    entityType: string,
    entityId: string,
    before?: unknown,
    after?: unknown,
  ) {
    return this.audit.log({
      actorId: actor.id,
      action,
      entityType,
      entityId,
      before,
      after,
      ipAddress: actor.ip,
      userAgent: actor.userAgent,
    });
  }
}
