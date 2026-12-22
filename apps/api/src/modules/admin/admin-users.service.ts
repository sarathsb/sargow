import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { parseSort } from '../../common/dto/list-query';
import { pageMeta, paginate } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import {
  BulkAdminUsersDto,
  ListAdminUsersQueryDto,
  PatchAdminUserStatusDto,
  PutAdminUserRolesDto,
  UserAction,
  UserAttemptsQueryDto,
} from './dto/admin-users.dto';
import { istDayStart } from './metrics-days';

/** Who did it, for the audit log. */
export type Actor = { id: string; ip?: string; userAgent?: string };

import { BUILT_IN_ROLES } from './admin-security.service';

const LEARNER_ROLES: string[] = ['USER', 'PREMIUM_USER'];
const SORTABLE = ['createdAt', 'lastLoginAt', 'displayName', 'email'] as const;

const activeSubWhere = (): Prisma.SubscriptionWhereInput => ({
  status: { in: ['ACTIVE', 'PAST_DUE'] },
  endsAt: { gt: new Date() },
});

const userListSelect = () =>
  ({
    id: true,
    email: true,
    phone: true,
    displayName: true,
    locale: true,
    isActive: true,
    isSuspended: true,
    bannedAt: true,
    lastLoginAt: true,
    createdAt: true,
    roles: { select: { role: { select: { code: true, name: true } } } },
    subscriptions: {
      where: activeSubWhere(),
      orderBy: { endsAt: 'desc' },
      take: 1,
      select: { endsAt: true, plan: { select: { id: true, name: true } } },
    },
  }) satisfies Prisma.UserSelect;

type ListRow = Prisma.UserGetPayload<{
  select: ReturnType<typeof userListSelect>;
}>;

export function jsonLabel(
  value: Prisma.JsonValue | null | undefined,
): string | null {
  if (value == null) return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, string>;
    return record.en ?? Object.values(record)[0] ?? null;
  }
  return null;
}

export function userStatus(u: {
  isActive: boolean;
  isSuspended: boolean;
  bannedAt: Date | null;
}): 'active' | 'suspended' | 'banned' | 'inactive' {
  if (u.bannedAt) return 'banned';
  if (u.isSuspended) return 'suspended';
  if (!u.isActive) return 'inactive';
  return 'active';
}

function mapListUser(row: ListRow) {
  const sub = row.subscriptions[0];
  return {
    id: row.id,
    email: row.email,
    phone: row.phone,
    displayName: row.displayName,
    locale: row.locale,
    roles: row.roles.map((r) => ({ code: r.role.code, name: r.role.name })),
    status: userStatus(row),
    isActive: row.isActive,
    isSuspended: row.isSuspended,
    lastLoginAt: row.lastLoginAt,
    createdAt: row.createdAt,
    planName: jsonLabel(sub?.plan.name ?? null),
    planEndsAt: sub?.endsAt ?? null,
  };
}

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ── List, filters, export ────────────────────────────────────────────────
  async buildWhere(q: ListAdminUsersQueryDto): Promise<Prisma.UserWhereInput> {
    const and: Prisma.UserWhereInput[] = [{ deletedAt: null }];
    const search = q.search?.trim();
    if (search) {
      and.push({
        OR: [
          { email: { contains: search, mode: 'insensitive' } },
          { displayName: { contains: search, mode: 'insensitive' } },
          { phone: { contains: search } },
        ],
      });
    }
    if (q.status === 'banned') and.push({ bannedAt: { not: null } });
    if (q.status === 'suspended')
      and.push({ bannedAt: null, isSuspended: true });
    if (q.status === 'inactive')
      and.push({ bannedAt: null, isSuspended: false, isActive: false });
    if (q.status === 'active')
      and.push({ bannedAt: null, isSuspended: false, isActive: true });

    if (q.plan === 'paid')
      and.push({ subscriptions: { some: activeSubWhere() } });
    else if (q.plan === 'free')
      and.push({ subscriptions: { none: activeSubWhere() } });
    else if (q.plan)
      and.push({
        subscriptions: { some: { ...activeSubWhere(), planId: q.plan } },
      });

    if (q.examCategoryId) {
      const exams = await this.prisma.exam.findMany({
        where: { categoryId: q.examCategoryId },
        select: { id: true },
      });
      and.push({
        preference: { preferredExamIds: { hasSome: exams.map((e) => e.id) } },
      });
    }
    if (q.locale) and.push({ locale: q.locale });
    if (q.kind === 'staff')
      and.push({
        roles: { some: { role: { code: { notIn: LEARNER_ROLES } } } },
      });
    if (q.kind === 'learner')
      and.push({
        roles: { none: { role: { code: { notIn: LEARNER_ROLES } } } },
      });
    if (q.joinedFrom || q.joinedTo) {
      and.push({
        createdAt: {
          ...(q.joinedFrom ? { gte: istDayStart(q.joinedFrom) } : {}),
          ...(q.joinedTo
            ? { lt: new Date(istDayStart(q.joinedTo).getTime() + 86_400_000) }
            : {}),
        },
      });
    }
    return { AND: and };
  }

  private orderBy(sort?: string): Prisma.UserOrderByWithRelationInput[] {
    const s = parseSort(sort, SORTABLE, { field: 'createdAt', dir: 'desc' });
    // `nulls` is only valid on nullable columns.
    const order =
      s.field === 'createdAt' ? s.dir : { sort: s.dir, nulls: 'last' as const };
    return [{ [s.field]: order }, { id: 'asc' }];
  }

  async list(query: ListAdminUsersQueryDto) {
    const { skip, take, page, limit } = paginate(query.page, query.limit);
    const where = await this.buildWhere(query);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        skip,
        take,
        orderBy: this.orderBy(query.sort),
        select: userListSelect(),
      }),
      this.prisma.user.count({ where }),
    ]);
    return { items: rows.map(mapListUser), meta: pageMeta(total, page, limit) };
  }

  /** Every matching user, in pages of 500, for a streamed CSV export. */
  async *exportRows(query: ListAdminUsersQueryDto) {
    const where = await this.buildWhere(query);
    const orderBy = this.orderBy(query.sort);
    for (let skip = 0; ; skip += 500) {
      const rows = await this.prisma.user.findMany({
        where,
        orderBy,
        skip,
        take: 500,
        select: userListSelect(),
      });
      for (const r of rows) yield mapListUser(r);
      if (rows.length < 500) return;
    }
  }

  /** Options for the users table filters. */
  async filterOptions() {
    const [plans, categories] = await Promise.all([
      this.prisma.subscriptionPlan.findMany({
        orderBy: [{ sortOrder: 'asc' }, { priceInPaise: 'asc' }],
        select: { id: true, name: true, isActive: true },
      }),
      this.prisma.examCategory.findMany({
        orderBy: { name: 'asc' },
        select: { id: true, name: true },
      }),
    ]);
    return {
      plans: plans.map((p) => ({
        id: p.id,
        name: jsonLabel(p.name) ?? 'Plan',
        isActive: p.isActive,
      })),
      examCategories: categories.map((c) => ({
        id: c.id,
        name: jsonLabel(c.name) ?? 'Category',
      })),
    };
  }

  // ── Detail ───────────────────────────────────────────────────────────────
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
        bannedAt: true,
        statusReason: true,
        emailVerified: true,
        phoneVerified: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
        streak: { select: { currentStreak: true, longestStreak: true } },
        xp: { select: { totalXp: true } },
        preference: {
          select: {
            preferredExamIds: true,
            preparationLevel: true,
            onboardingCompleted: true,
            birthYear: true,
            dailyStudyTargetMin: true,
            preferMalayalam: true,
            district: true,
            leaderboardNickname: true,
          },
        },
        studentProfiles: {
          select: {
            dateOfBirth: true,
            studentCode: true,
            admissionNumber: true,
            phone: true,
            address: true,
            status: true,
            organization: { select: { name: true } },
          },
        },
        roles: {
          select: {
            assignedAt: true,
            role: {
              select: {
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
          where: activeSubWhere(),
          orderBy: { endsAt: 'desc' },
          take: 1,
          select: {
            endsAt: true,
            autoRenew: true,
            plan: { select: { id: true, name: true, code: true } },
          },
        },
      },
    });
    if (!user) throw new NotFoundException('User not found');
    const exams = user.preference?.preferredExamIds.length
      ? await this.prisma.exam.findMany({
          where: { id: { in: user.preference.preferredExamIds } },
          select: {
            id: true,
            name: true,
            category: { select: { id: true, name: true } },
          },
        })
      : [];
    const permissionMap = new Map<string, string | null>();
    for (const ur of user.roles) {
      for (const rp of ur.role.permissions)
        permissionMap.set(rp.permission.code, rp.permission.description);
    }
    const sub = user.subscriptions[0];
    return {
      id: user.id,
      email: user.email,
      phone: user.phone,
      displayName: user.displayName,
      locale: user.locale,
      status: userStatus(user),
      statusReason: user.statusReason,
      bannedAt: user.bannedAt,
      isActive: user.isActive,
      isSuspended: user.isSuspended,
      emailVerified: user.emailVerified,
      phoneVerified: user.phoneVerified,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      streak: user.streak,
      xp: user.xp?.totalXp ?? 0,
      preparationLevel: user.preference?.preparationLevel ?? null,
      onboardingCompleted: user.preference?.onboardingCompleted ?? false,
      birthYear: user.preference?.birthYear ?? null,
      dailyStudyTargetMin: user.preference?.dailyStudyTargetMin ?? null,
      preferMalayalam: user.preference?.preferMalayalam ?? false,
      district: user.preference?.district ?? null,
      leaderboardNickname: user.preference?.leaderboardNickname ?? null,
      // Institute records carry the full date of birth, address and codes.
      studentRecords: user.studentProfiles.map((p) => ({
        institute: p.organization.name,
        dateOfBirth: p.dateOfBirth,
        studentCode: p.studentCode,
        admissionNumber: p.admissionNumber,
        phone: p.phone,
        address: p.address,
        status: p.status,
      })),
      exams: exams.map((e) => ({
        id: e.id,
        name: jsonLabel(e.name),
        category: e.category ? jsonLabel(e.category.name) : null,
      })),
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
      activePlan: sub
        ? {
            id: sub.plan.id,
            code: sub.plan.code,
            name: jsonLabel(sub.plan.name),
            endsAt: sub.endsAt,
            autoRenew: sub.autoRenew,
          }
        : null,
    };
  }

  async subscriptions(id: string) {
    await this.assertUserExists(id);
    const rows = await this.prisma.subscription.findMany({
      where: { userId: id },
      orderBy: { startsAt: 'desc' },
      take: 100,
      select: {
        id: true,
        status: true,
        startsAt: true,
        endsAt: true,
        autoRenew: true,
        cancelledAt: true,
        plan: {
          select: { id: true, code: true, name: true, priceInPaise: true },
        },
      },
    });
    return rows.map((r) => ({
      ...r,
      plan: { ...r.plan, name: jsonLabel(r.plan.name) },
    }));
  }

  async payments(id: string) {
    await this.assertUserExists(id);
    return this.prisma.payment.findMany({
      where: { userId: id, purpose: { not: 'INSTITUTE_FEE' } },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        purpose: true,
        provider: true,
        providerPaymentId: true,
        amountInPaise: true,
        currency: true,
        status: true,
        method: true,
        paidAt: true,
        createdAt: true,
      },
    });
  }

  async progress(id: string) {
    await this.assertUserExists(id);
    const [agg, topics, byType] = await Promise.all([
      this.prisma.userTopicProgress.aggregate({
        where: { userId: id },
        _sum: {
          questionsAttempted: true,
          correctCount: true,
          wrongCount: true,
          timeSpentSec: true,
        },
        _count: { _all: true },
      }),
      this.prisma.userTopicProgress.findMany({
        where: { userId: id },
        orderBy: { lastPracticedAt: { sort: 'desc', nulls: 'last' } },
        take: 15,
        select: {
          topicId: true,
          questionsAttempted: true,
          accuracy: true,
          masteryScore: true,
          lastPracticedAt: true,
        },
      }),
      this.prisma.attempt.groupBy({
        by: ['type'],
        where: { userId: id, status: { in: ['SUBMITTED', 'AUTO_SUBMITTED'] } },
        _count: { _all: true },
        _avg: { accuracy: true },
      }),
    ]);
    const names = await this.prisma.topic.findMany({
      where: { id: { in: topics.map((t) => t.topicId) } },
      select: { id: true, name: true, subject: { select: { name: true } } },
    });
    const attempted = agg._sum.questionsAttempted ?? 0;
    const correct = agg._sum.correctCount ?? 0;
    return {
      topicsPracticed: agg._count._all,
      questionsAttempted: attempted,
      accuracy: attempted
        ? Math.round((correct / attempted) * 1000) / 10
        : null,
      timeSpentMin: Math.round((agg._sum.timeSpentSec ?? 0) / 60),
      attemptsByType: byType.map((b) => ({
        type: b.type,
        count: b._count._all,
        avgAccuracy: b._avg.accuracy === null ? null : Number(b._avg.accuracy),
      })),
      recentTopics: topics.map((t) => {
        const n = names.find((x) => x.id === t.topicId);
        return {
          topicId: t.topicId,
          topic: jsonLabel(n?.name) ?? 'Topic',
          subject: jsonLabel(n?.subject?.name),
          questionsAttempted: t.questionsAttempted,
          accuracy: Number(t.accuracy),
          masteryScore: Number(t.masteryScore),
          lastPracticedAt: t.lastPracticedAt,
        };
      }),
    };
  }

  async attempts(id: string, q: UserAttemptsQueryDto) {
    await this.assertUserExists(id);
    const { skip, take, page, limit } = paginate(q.page, q.limit);
    const where: Prisma.AttemptWhereInput = {
      userId: id,
      ...(q.type ? { type: q.type } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.attempt.findMany({
        where,
        skip,
        take,
        orderBy: { startedAt: 'desc' },
        select: {
          id: true,
          type: true,
          status: true,
          startedAt: true,
          submittedAt: true,
          durationSec: true,
          score: true,
          maxScore: true,
          accuracy: true,
          correctCount: true,
          wrongCount: true,
          skippedCount: true,
          quiz: { select: { id: true, title: true } },
          mockTest: { select: { id: true, title: true } },
        },
      }),
      this.prisma.attempt.count({ where }),
    ]);
    return {
      items: rows.map((r) => ({
        id: r.id,
        type: r.type,
        status: r.status,
        title:
          jsonLabel(r.quiz?.title ?? r.mockTest?.title ?? null) ??
          (r.type === 'PRACTICE' ? 'Practice' : 'Untitled'),
        startedAt: r.startedAt,
        submittedAt: r.submittedAt,
        durationSec: r.durationSec,
        score: r.score === null ? null : Number(r.score),
        maxScore: r.maxScore === null ? null : Number(r.maxScore),
        accuracy: r.accuracy === null ? null : Number(r.accuracy),
        correctCount: r.correctCount,
        wrongCount: r.wrongCount,
        skippedCount: r.skippedCount,
      })),
      meta: pageMeta(total, page, limit),
    };
  }

  async devices(id: string) {
    await this.assertUserExists(id);
    const [devices, sessions] = await Promise.all([
      this.prisma.deviceToken.findMany({
        where: { userId: id },
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          platform: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      this.prisma.userSession.findMany({
        where: { userId: id },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true,
          deviceInfo: true,
          ipAddress: true,
          createdAt: true,
          lastUsedAt: true,
          expiresAt: true,
          revokedAt: true,
        },
      }),
    ]);
    const now = Date.now();
    return {
      devices,
      sessions: sessions.map((s) => ({
        ...s,
        // Stored as { userAgent, fingerprint }; the panel gets the browser name only.
        deviceInfo:
          (s.deviceInfo as { userAgent?: string } | null)?.userAgent ?? null,
        active: !s.revokedAt && s.expiresAt.getTime() > now,
      })),
    };
  }

  async userAudit(id: string) {
    await this.assertUserExists(id);
    return this.prisma.auditLog.findMany({
      where: { OR: [{ entityType: 'User', entityId: id }, { actorId: id }] },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        createdAt: true,
        actor: { select: { id: true, displayName: true, email: true } },
      },
    });
  }

  // ── Notes ────────────────────────────────────────────────────────────────
  async notes(id: string) {
    await this.assertUserExists(id);
    return this.prisma.userNote.findMany({
      where: { userId: id },
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: {
        id: true,
        body: true,
        createdAt: true,
        author: { select: { id: true, displayName: true, email: true } },
      },
    });
  }

  async addNote(id: string, body: string, actor: Actor) {
    await this.assertUserExists(id);
    const note = await this.prisma.userNote.create({
      data: { userId: id, authorId: actor.id, body: body.trim() },
      select: {
        id: true,
        body: true,
        createdAt: true,
        author: { select: { id: true, displayName: true, email: true } },
      },
    });
    await this.log(actor, 'USER_NOTE_ADDED', id, undefined, {
      noteId: note.id,
    });
    return note;
  }

  async deleteNote(id: string, noteId: string, actor: Actor) {
    const note = await this.prisma.userNote.findFirst({
      where: { id: noteId, userId: id },
    });
    if (!note) throw new NotFoundException('Note not found');
    await this.prisma.userNote.delete({ where: { id: noteId } });
    await this.log(
      actor,
      'USER_NOTE_DELETED',
      id,
      { body: note.body },
      undefined,
    );
    return { deleted: true };
  }

  // ── Actions ──────────────────────────────────────────────────────────────
  async patchStatus(id: string, dto: PatchAdminUserStatusDto, actor: Actor) {
    let action = dto.action;
    if (!action) {
      // Legacy shape from the old users page.
      if (dto.isSuspended === true) action = 'suspend';
      else if (dto.isSuspended === false || dto.isActive === true)
        action = 'activate';
      else if (dto.isActive === false) action = 'suspend';
    }
    if (!action)
      throw new BadRequestException(
        'Provide action (activate, suspend or ban)',
      );
    await this.applyAction(id, action, dto.reason, actor);
    return this.listRow(id);
  }

  async bulk(dto: BulkAdminUsersDto, actor: Actor) {
    const ids = [...new Set(dto.ids)].filter((i) => i !== actor.id);
    const found = await this.prisma.user.findMany({
      where: { id: { in: ids }, deletedAt: null },
      select: { id: true },
    });
    let updated = 0;
    for (const { id } of found) {
      await this.applyAction(id, dto.action, dto.reason, actor);
      updated += 1;
    }
    return { updated, skipped: dto.ids.length - updated };
  }

  /** Ends every login session so the user must sign in again. */
  async revokeSessions(id: string, actor: Actor) {
    await this.assertUserExists(id);
    const res = await this.prisma.userSession.updateMany({
      where: { userId: id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await this.log(actor, 'USER_SESSIONS_REVOKED', id, undefined, {
      count: res.count,
    });
    return { revoked: res.count };
  }

  private async applyAction(
    id: string,
    action: UserAction,
    reason: string | undefined,
    actor: Actor,
  ) {
    if (id === actor.id && action !== 'activate') {
      throw new BadRequestException(
        "You can't suspend or ban your own account",
      );
    }
    const before = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: {
        isActive: true,
        isSuspended: true,
        bannedAt: true,
        statusReason: true,
        roles: { select: { role: { select: { code: true } } } },
      },
    });
    if (!before) throw new NotFoundException('User not found');
    if (
      action !== 'activate' &&
      before.roles.some((r) => r.role.code === 'SUPER_ADMIN')
    ) {
      throw new BadRequestException(
        "A super admin can't be suspended or banned here",
      );
    }
    const data: Prisma.UserUpdateInput =
      action === 'activate'
        ? {
            isActive: true,
            isSuspended: false,
            bannedAt: null,
            statusReason: null,
          }
        : action === 'suspend'
          ? {
              isSuspended: true,
              bannedAt: null,
              statusReason: reason?.trim() || null,
            }
          : {
              isSuspended: true,
              bannedAt: new Date(),
              statusReason: reason?.trim() || null,
            };
    const ops: Prisma.PrismaPromise<unknown>[] = [
      this.prisma.user.update({ where: { id }, data }),
    ];
    if (action !== 'activate') {
      ops.push(
        this.prisma.userSession.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        }),
      );
    }
    await this.prisma.$transaction(ops);
    const { roles: _roles, ...beforeState } = before;
    void _roles;
    await this.log(
      actor,
      action === 'activate'
        ? 'USER_ACTIVATED'
        : action === 'suspend'
          ? 'USER_SUSPENDED'
          : 'USER_BANNED',
      id,
      beforeState,
      { reason: reason ?? null },
    );
  }

  async setRoles(id: string, dto: PutAdminUserRolesDto, actor: Actor) {
    const before = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: { roles: { select: { role: { select: { code: true } } } } },
    });
    if (!before) throw new NotFoundException('User not found');
    const uniqueCodes = [...new Set(dto.roleCodes)];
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
    await this.log(
      actor,
      'USER_ROLES_CHANGED',
      id,
      { roles: before.roles.map((r) => r.role.code) },
      { roles: uniqueCodes },
    );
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
          _count: { select: { users: true } },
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
          userCount: role._count?.users ?? 0,
          builtIn: BUILT_IN_ROLES.includes(role.code),
          permissions: role.permissions.map((rp) => ({
            code: rp.permission.code,
            description: rp.permission.description,
          })),
        })),
      );
  }

  /** Exports hold personal data, so each one is audited with its filters. */
  logExport(actor: Actor, query: ListAdminUsersQueryDto, count: number) {
    return this.audit.log({
      actorId: actor.id,
      action: 'USERS_EXPORTED',
      entityType: 'User',
      entityId: 'export',
      after: {
        filters: { ...query, page: undefined, limit: undefined },
        count,
      },
      ipAddress: actor.ip,
      userAgent: actor.userAgent,
    });
  }

  private async listRow(id: string) {
    const row = await this.prisma.user.findUniqueOrThrow({
      where: { id },
      select: userListSelect(),
    });
    return mapListUser(row);
  }

  private log(
    actor: Actor,
    action: string,
    userId: string,
    before: unknown,
    after: unknown,
  ) {
    return this.audit.log({
      actorId: actor.id,
      action,
      entityType: 'User',
      entityId: userId,
      before,
      after,
      ipAddress: actor.ip,
      userAgent: actor.userAgent,
    });
  }

  private async assertUserExists(id: string) {
    const row = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!row) throw new NotFoundException('User not found');
  }
}
