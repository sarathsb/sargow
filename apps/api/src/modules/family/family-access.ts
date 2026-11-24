import { NotFoundException } from '@nestjs/common';
import { FamilyLinkStatus, type PrismaClient } from '@prisma/client';

type FamilyLinkReader = Pick<PrismaClient, 'familyLink'>;

/**
 * Gate for every parent read of a child's data. Anything other than an ACTIVE
 * link (none, PENDING, REVOKED) is a 404 so child ids cannot be enumerated.
 */
export async function assertActiveParentOf(
  prisma: FamilyLinkReader,
  parentUserId: string,
  studentUserId: string,
): Promise<void> {
  const link = await prisma.familyLink.findFirst({
    where: { parentUserId, studentUserId, status: FamilyLinkStatus.ACTIVE },
    select: { id: true },
  });
  if (!link) throw new NotFoundException('Not found');
}
