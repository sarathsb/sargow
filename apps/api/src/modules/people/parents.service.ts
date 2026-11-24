import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  FamilyLinkSource,
  FamilyLinkStatus,
  OrganizationMemberRole,
  ParentLinkStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import type { TenantContext } from '../organizations/tenant.service';
import {
  isOrgWide,
  studentProfileScopeWhere,
} from '../organizations/tenant-scope';
import { LinkParentDto } from './dto/people.dto';
import { ensureMembership, ensureUser } from './membership.util';

const userSelect = {
  id: true,
  email: true,
  phone: true,
  displayName: true,
} as const;

@Injectable()
export class ParentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list(organizationId: string, tenant: TenantContext) {
    const studentScope = isOrgWide(tenant)
      ? {}
      : studentProfileScopeWhere(tenant);
    // CHILDREN scope returns {} from helper — parents only see own links.
    const parentFilter =
      tenant.role === OrganizationMemberRole.PARENT
        ? { parentUserId: tenant.userId }
        : {};

    return this.prisma.parentStudentLink.findMany({
      where: {
        organizationId,
        status: ParentLinkStatus.ACTIVE,
        ...parentFilter,
        ...(Object.keys(studentScope).length
          ? { student: studentScope }
          : tenant.scope.kind === 'CHILDREN'
            ? { parentUserId: tenant.userId }
            : {}),
      },
      include: {
        parentUser: { select: userSelect },
        student: {
          include: {
            user: { select: userSelect },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async link(organizationId: string, dto: LinkParentDto, actorId: string) {
    if (!dto.parentUserId && !dto.email) {
      throw new BadRequestException('parentUserId or email is required');
    }

    const link = await this.prisma.$transaction(async (tx) => {
      const student = await tx.studentProfile.findFirst({
        where: { id: dto.studentProfileId, organizationId },
      });
      if (!student) throw new NotFoundException('Student not found');

      const parent = await ensureUser(tx, {
        userId: dto.parentUserId,
        email: dto.email,
        displayName: dto.displayName,
      });
      if (!parent) throw new NotFoundException('Parent user not found');

      await ensureMembership(tx, {
        organizationId,
        userId: parent.id,
        role: OrganizationMemberRole.PARENT,
      });

      // Mirror the centre link into the platform-level family graph (no consent).
      const familyKey = {
        parentUserId_studentUserId: {
          parentUserId: parent.id,
          studentUserId: student.userId,
        },
      };
      const family = await tx.familyLink.findUnique({ where: familyKey });
      if (!family) {
        await tx.familyLink.create({
          data: {
            parentUserId: parent.id,
            studentUserId: student.userId,
            relationship: dto.relationship?.trim(),
            status: FamilyLinkStatus.ACTIVE,
            source: FamilyLinkSource.CENTRE,
            sourceOrganizationId: organizationId,
          },
        });
      } else if (family.status === FamilyLinkStatus.REVOKED) {
        await tx.familyLink.update({
          where: { id: family.id },
          data: {
            status: FamilyLinkStatus.PENDING,
            revokedAt: null,
            consentAt: null,
            consentVersion: null,
          },
        });
      }

      return tx.parentStudentLink.upsert({
        where: {
          organizationId_parentUserId_studentProfileId: {
            organizationId,
            parentUserId: parent.id,
            studentProfileId: dto.studentProfileId,
          },
        },
        update: {
          status: ParentLinkStatus.ACTIVE,
          relationship: dto.relationship?.trim(),
        },
        create: {
          organizationId,
          parentUserId: parent.id,
          studentProfileId: dto.studentProfileId,
          relationship: dto.relationship?.trim(),
          status: ParentLinkStatus.ACTIVE,
        },
        include: {
          parentUser: { select: userSelect },
          student: {
            include: { user: { select: userSelect } },
          },
        },
      });
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'PARENT_LINKED',
      entityType: 'ParentStudentLink',
      entityId: link.id,
      after: link,
    });
    return link;
  }

  async unlink(organizationId: string, linkId: string, actorId: string) {
    const { existing, updated } = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.parentStudentLink.findFirst({
        where: { id: linkId, organizationId },
        include: { student: { select: { userId: true } } },
      });
      if (!existing) throw new NotFoundException('Parent link not found');

      const updated = await tx.parentStudentLink.update({
        where: { id: linkId },
        data: { status: ParentLinkStatus.INACTIVE },
      });

      // The centre's family mirror goes too, unless another centre still links
      // them or the parent confirmed the link themselves (consentAt set).
      const studentUserId = existing.student.userId;
      const otherCentreLinks = await tx.parentStudentLink.count({
        where: {
          id: { not: linkId },
          parentUserId: existing.parentUserId,
          status: ParentLinkStatus.ACTIVE,
          student: { userId: studentUserId },
        },
      });
      if (otherCentreLinks === 0) {
        await tx.familyLink.updateMany({
          where: {
            parentUserId: existing.parentUserId,
            studentUserId,
            source: FamilyLinkSource.CENTRE,
            consentAt: null,
            status: { not: FamilyLinkStatus.REVOKED },
          },
          data: { status: FamilyLinkStatus.REVOKED, revokedAt: new Date() },
        });
      }
      return { existing, updated };
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'PARENT_UNLINKED',
      entityType: 'ParentStudentLink',
      entityId: linkId,
      before: existing,
      after: updated,
    });
    return updated;
  }

  /** Children linked to the authenticated parent in this org. */
  listMyChildren(organizationId: string, parentUserId: string) {
    return this.prisma.parentStudentLink.findMany({
      where: {
        organizationId,
        parentUserId,
        status: ParentLinkStatus.ACTIVE,
      },
      include: {
        student: {
          include: {
            user: { select: userSelect },
            course: { select: { id: true, name: true, code: true } },
            enrollments: {
              where: { status: 'ACTIVE' },
              include: {
                batch: { select: { id: true, name: true, code: true } },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async childReport(
    organizationId: string,
    parentUserId: string,
    studentProfileId: string,
  ) {
    const link = await this.prisma.parentStudentLink.findFirst({
      where: {
        organizationId,
        parentUserId,
        studentProfileId,
        status: ParentLinkStatus.ACTIVE,
      },
    });
    if (!link) throw new NotFoundException('Linked student not found');

    const student = await this.prisma.studentProfile.findFirst({
      where: { id: studentProfileId, organizationId },
      include: {
        user: { select: userSelect },
        course: { select: { id: true, name: true, code: true } },
        enrollments: {
          where: { status: 'ACTIVE' },
          include: {
            batch: { select: { id: true, name: true, code: true } },
          },
        },
      },
    });
    if (!student) throw new NotFoundException('Student not found');

    const [attendance, fees, upcomingExams, recentAnnouncements] =
      await Promise.all([
        this.prisma.attendanceRecord.findMany({
          where: { organizationId, studentProfileId },
          select: { mark: true, session: { select: { sessionDate: true } } },
          orderBy: { createdAt: 'desc' },
          take: 40,
        }),
        this.prisma.feeAssignment.findMany({
          where: { organizationId, studentProfileId },
          select: {
            id: true,
            netAmountInPaise: true,
            paidAmountInPaise: true,
            status: true,
            feePlan: { select: { name: true, code: true } },
          },
        }),
        this.prisma.scheduledAssessment
          .findMany({
            where: {
              organizationId,
              status: { in: ['SCHEDULED', 'LIVE'] },
              startsAt: { gte: new Date() },
            },
            orderBy: { startsAt: 'asc' },
            take: 30,
            select: {
              id: true,
              title: true,
              startsAt: true,
              endsAt: true,
              status: true,
              batchId: true,
              batch: { select: { id: true, name: true, code: true } },
            },
          })
          .then((rows) => {
            const batchIds = new Set(student.enrollments.map((e) => e.batchId));
            return rows
              .filter((r) => r.batchId == null || batchIds.has(r.batchId))
              .slice(0, 10);
          }),
        this.prisma.announcement.findMany({
          where: {
            organizationId,
            status: 'PUBLISHED',
          },
          orderBy: { publishedAt: 'desc' },
          take: 5,
          select: {
            id: true,
            title: true,
            publishedAt: true,
            audience: true,
          },
        }),
      ]);

    const presentLike = attendance.filter((r) =>
      ['PRESENT', 'LATE', 'EXCUSED'].includes(r.mark),
    ).length;
    const pct =
      attendance.length === 0
        ? null
        : Math.round((presentLike / attendance.length) * 1000) / 10;

    return {
      link: {
        id: link.id,
        relationship: link.relationship,
      },
      student,
      attendance: {
        recent: attendance.slice(0, 10).map((r) => ({
          mark: r.mark,
          sessionDate: r.session.sessionDate,
        })),
        percentage: pct,
        lowAttendance: pct !== null && pct < 75,
        sampleSize: attendance.length,
      },
      fees: {
        assignedInPaise: fees.reduce((s, f) => s + f.netAmountInPaise, 0),
        paidInPaise: fees.reduce((s, f) => s + f.paidAmountInPaise, 0),
        pendingInPaise: fees.reduce(
          (s, f) => s + Math.max(0, f.netAmountInPaise - f.paidAmountInPaise),
          0,
        ),
        assignments: fees,
      },
      upcomingExams,
      announcements: recentAnnouncements,
    };
  }

  async portalSummary(organizationId: string) {
    const [links, activeParents] = await Promise.all([
      this.prisma.parentStudentLink.count({
        where: { organizationId, status: ParentLinkStatus.ACTIVE },
      }),
      this.prisma.parentStudentLink.findMany({
        where: { organizationId, status: ParentLinkStatus.ACTIVE },
        distinct: ['parentUserId'],
        select: { parentUserId: true },
      }),
    ]);
    return {
      linkedPairs: links,
      uniqueParents: activeParents.length,
    };
  }
}
