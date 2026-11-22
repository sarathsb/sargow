import { NotFoundException } from '@nestjs/common';
import { OrganizationMemberRole } from '@prisma/client';
import { BatchesService } from './batches.service';
import type { TenantContext } from '../organizations/tenant.service';

const ORG = '11111111-1111-1111-1111-111111111111';
const BATCH = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const tenant: TenantContext = {
  organizationId: ORG,
  userId: 't',
  membershipId: 'm',
  role: OrganizationMemberRole.TEACHER,
  permissions: ['assessment.read'],
  scope: { kind: 'BATCH', branchIds: [], batchIds: [BATCH] },
};

function build(batch: unknown, subjects: unknown[] = []) {
  const prisma: any = {
    batch: { findFirst: jest.fn().mockResolvedValue(batch) },
    subject: { findMany: jest.fn().mockResolvedValue(subjects) },
  };
  const audit: any = { log: jest.fn() };
  return { service: new BatchesService(prisma, audit), prisma };
}

describe('BatchesService.syllabus', () => {
  it('404 when the batch is outside scope, filtered in the where', async () => {
    const { service, prisma } = build(null);
    await expect(service.syllabus(ORG, BATCH, tenant)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    const where = prisma.batch.findFirst.mock.calls[0][0].where;
    expect(where).toMatchObject({ organizationId: ORG });
    expect(JSON.stringify(where)).toContain(BATCH);
    expect(JSON.stringify(where)).toContain(`"in":["${BATCH}"]`);
  });

  it('returns examId null and no subjects when the course has no syllabus', async () => {
    const { service, prisma } = build({ course: { examId: null } });
    await expect(service.syllabus(ORG, BATCH, tenant)).resolves.toEqual({
      examId: null,
      subjects: [],
    });
    expect(prisma.subject.findMany).not.toHaveBeenCalled();
  });

  it('returns PUBLISHED subjects and topics only', async () => {
    const { service, prisma } = build({ course: { examId: 'e1' } }, [
      {
        id: 's1',
        name: { en: 'Maths' },
        topics: [{ id: 't1', name: { en: 'Fractions' } }],
      },
    ]);
    await expect(service.syllabus(ORG, BATCH, tenant)).resolves.toEqual({
      examId: 'e1',
      subjects: [
        { id: 's1', name: 'Maths', topics: [{ id: 't1', name: 'Fractions' }] },
      ],
    });
    const q = prisma.subject.findMany.mock.calls[0][0];
    expect(q.where).toMatchObject({
      examId: 'e1',
      status: 'PUBLISHED',
      deletedAt: null,
    });
    expect(q.include.topics.where).toMatchObject({
      status: 'PUBLISHED',
      deletedAt: null,
    });
  });
});
