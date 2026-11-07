import {
  MembershipStatus,
  OrganizationMemberRole,
  Prisma,
} from '@prisma/client';
import { defaultPermissionsForRole } from '../organizations/org-permissions';

export async function ensureMembership(
  tx: Prisma.TransactionClient,
  params: {
    organizationId: string;
    userId: string;
    role: OrganizationMemberRole;
  },
) {
  const membership = await tx.organizationMembership.upsert({
    where: {
      organizationId_userId: {
        organizationId: params.organizationId,
        userId: params.userId,
      },
    },
    update: {
      role: params.role,
      status: MembershipStatus.ACTIVE,
    },
    create: {
      organizationId: params.organizationId,
      userId: params.userId,
      role: params.role,
      status: MembershipStatus.ACTIVE,
    },
  });

  await tx.organizationMembershipPermission.deleteMany({
    where: { membershipId: membership.id },
  });

  const codes = defaultPermissionsForRole(params.role);
  for (const code of codes) {
    const permission = await tx.permission.findUnique({ where: { code } });
    if (!permission) continue;
    await tx.organizationMembershipPermission.create({
      data: {
        membershipId: membership.id,
        permissionId: permission.id,
      },
    });
  }

  return membership;
}

export async function ensureUser(
  tx: Prisma.TransactionClient,
  params: {
    userId?: string;
    email?: string;
    displayName?: string;
    phone?: string;
  },
) {
  if (params.userId) {
    const user = await tx.user.findFirst({
      where: { id: params.userId, deletedAt: null },
    });
    return user;
  }

  if (!params.email) return null;

  const email = params.email.trim().toLowerCase();
  const existing = await tx.user.findFirst({
    where: { email, deletedAt: null },
  });
  if (existing) return existing;

  return tx.user.create({
    data: {
      email,
      displayName: params.displayName?.trim(),
      phone: params.phone,
    },
  });
}
