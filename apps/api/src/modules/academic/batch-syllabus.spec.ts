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

  it('excludes deleted and archived batches in the where', async () => {
    const { service, prisma } = build(null);
    await expect(service.syllabus(ORG, BATCH, tenant)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.batch.findFirst.mock.calls[0][0].where).toMatchObject({
      deletedAt: null,
      status: { not: 'ARCHIVED' },
    });
  });

  it('BRANCH scope: a batch of another branch is a 404', async () => {
    const rows = [
      { id: BATCH, branchId: 'br-2', organizationId: ORG, deletedAt: null },
    ];
    const { service, prisma } = build(null);
    prisma.batch.findFirst.mockImplementation(async ({ where }: any) => {
      const scope = where.AND[1];
      return (
        rows.find(
          (r) =>
            r.id === where.AND[0].id &&
            r.organizationId === where.organizationId &&
            (!scope.branchId || scope.branchId.in.includes(r.branchId)),
        ) ?? null
      );
    });
    const branchTenant: TenantContext = {
      ...tenant,
      scope: { kind: 'BRANCH', branchIds: ['br-1'], batchIds: [] },
    };
    await expect(
      service.syllabus(ORG, BATCH, branchTenant),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.batch.findFirst.mock.calls[0][0].where.AND[1]).toEqual({
      branchId: { in: ['br-1'] },
    });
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
