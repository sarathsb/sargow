import { NotFoundException } from '@nestjs/common';
import { FamilyLinkStatus } from '@prisma/client';
import { assertActiveParentOf } from './family-access';

const db = (links: Array<{ status: FamilyLinkStatus }>) =>
  ({
    familyLink: {
      findFirst: jest.fn(async ({ where }: any) =>
        links.find((l) => l.status === where.status) ? { id: 'link-1' } : null,
      ),
    },
  }) as any;

describe('assertActiveParentOf', () => {
  it('passes for an ACTIVE link', async () => {
    await expect(
      assertActiveParentOf(db([{ status: 'ACTIVE' }]), 'p', 'c'),
    ).resolves.toBeUndefined();
  });

  it.each(['REVOKED', 'PENDING'] as const)('throws 404 for %s', async (s) => {
    await expect(
      assertActiveParentOf(db([{ status: s }]), 'p', 'c'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('throws 404 when no link exists', async () => {
    await expect(assertActiveParentOf(db([]), 'p', 'c')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
