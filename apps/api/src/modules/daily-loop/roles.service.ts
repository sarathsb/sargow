import { Injectable } from '@nestjs/common';
import {
  BatchAssignmentStatus,
  BatchStatus,
  FamilyLinkStatus,
  MembershipStatus,
  OrganizationMemberRole,
  OrganizationStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { FamilyService } from '../family/family.service';
import { isLimited } from '../family/minor-rules';
import { isStudentRole } from './roles';

@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly family: FamilyService,
  ) {}

  async getRoles(userId: string) {
    const [user, links, studentProfiles, attempt, memberships] =
      await Promise.all([
        this.prisma.user.findUniqueOrThrow({
          where: { id: userId },
          select: {
            parentalConsentAt: true,
            managedByUserId: true,
            preference: { select: { birthYear: true } },
          },
        }),
        this.prisma.familyLink.findMany({
          where: {
            parentUserId: userId,
            status: {
              in: [FamilyLinkStatus.ACTIVE, FamilyLinkStatus.PENDING],
            },
          },
          select: { id: true, status: true, studentUserId: true },
          orderBy: { createdAt: 'asc' },
        }),
        this.prisma.studentProfile.count({ where: { userId } }),
        this.prisma.attempt.findFirst({
          where: { userId },
          select: { id: true },
        }),
        this.prisma.organizationMembership.findMany({
          where: {
            userId,
            role: OrganizationMemberRole.TEACHER,
            status: MembershipStatus.ACTIVE,
            organization: { status: OrganizationStatus.ACTIVE },
          },
          select: {
            organization: { select: { id: true, name: true } },
            staffProfile: {
              select: {
                batchAssignments: {
                  where: {
                    status: BatchAssignmentStatus.ACTIVE,
                    batch: {
                      deletedAt: null,
                      status: { not: BatchStatus.ARCHIVED },
                    },
                  },
                  select: { batch: { select: { id: true, name: true } } },
                },
              },
            },
          },
        }),
      ]);

    const birthYear = user.preference?.birthYear ?? null;
    const active = links.filter((l) => l.status === FamilyLinkStatus.ACTIVE);
    const pending = links.filter((l) => l.status === FamilyLinkStatus.PENDING);

    const parentOf = await Promise.all(
      active.map(async (l) => {
        const s = await this.family.describeStudent(l.studentUserId);
        return {
          studentUserId: l.studentUserId,
          displayName: s.displayName,
          className: s.className,
        };
      }),
    );
    const pendingConfirmations = await Promise.all(
      pending.map(async (l) => ({
        linkId: l.id,
        studentDisplayName: (await this.family.describeStudent(l.studentUserId))
          .displayName,
      })),
    );

    return {
      student: isStudentRole({
        activeParentLinks: active.length,
        studentProfiles,
        attempts: attempt ? 1 : 0,
      }),
      // A child profile run by a parent: the app hides sign-out and asks for
      // the parent PIN to leave (FR-AUTH-06).
      managed: user.managedByUserId != null,
      needsBirthYear: birthYear == null,
      limited: isLimited({
        birthYear,
        parentalConsentAt: user.parentalConsentAt,
      }),
      parentOf,
      pendingConfirmations,
      teacherIn: memberships.map((m) => ({
        orgId: m.organization.id,
        orgName: m.organization.name,
        batches: (m.staffProfile?.batchAssignments ?? []).map((a) => a.batch),
      })),
    };
  }
}
