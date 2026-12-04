import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { OrganizationMemberRole } from '@prisma/client';
import { branchScope, orgWideScope } from '../organizations/tenant-scope';
import type { TenantContext } from '../organizations/tenant.service';
import { TimetableService } from './timetable.service';

const ORG = '11111111-1111-1111-1111-111111111111';
const BRANCH_A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const BRANCH_B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const BATCH_A = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
const BATCH_B = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
const SLOT_B = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';

function tenant(
  scope: TenantContext['scope'],
  role: OrganizationMemberRole = OrganizationMemberRole.STAFF,
): TenantContext {
  return {
    organizationId: ORG,
    userId: 'user-1',
    membershipId: 'm-1',
    role,
    permissions: ['timetable.read', 'timetable.manage'],
    scope,
  };
}

describe('TimetableService branch isolation', () => {
  it('list ANDs timetableSlotScopeWhere so BRANCH_B batches are excluded', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new TimetableService(
      { timetableSlot: { findMany } } as never,
      { log: jest.fn() } as never,
    );
    await service.list(
      ORG,
      { batchId: BATCH_B },
      tenant(branchScope(BRANCH_A)),
    );
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: ORG,
          batchId: BATCH_B,
          batch: { branchId: { in: [BRANCH_A] } },
        }),
      }),
    );
  });

  it('create rejects batch outside branch scope', async () => {
    const service = new TimetableService(
      {
        batch: {
          findFirst: jest.fn().mockResolvedValue({
            id: BATCH_B,
            branchId: BRANCH_B,
          }),
        },
      } as never,
      { log: jest.fn() } as never,
    );
    await expect(
      service.create(
        ORG,
        {
          batchId: BATCH_B,
          dayOfWeek: 1,
          startTime: '09:00',
          endTime: '10:00',
          title: 'Math',
        },
        'actor',
        tenant(branchScope(BRANCH_A)),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('create allows batch in BRANCH_A', async () => {
    const create = jest.fn().mockResolvedValue({ id: 'slot-1' });
    const service = new TimetableService(
      {
        batch: {
          findFirst: jest.fn().mockResolvedValue({
            id: BATCH_A,
            branchId: BRANCH_A,
          }),
        },
        timetableSlot: { create },
      } as never,
      { log: jest.fn() } as never,
    );
    await service.create(
      ORG,
      {
        batchId: BATCH_A,
        dayOfWeek: 1,
        startTime: '09:00',
        endTime: '10:00',
        title: 'Math',
      },
      'actor',
      tenant(branchScope(BRANCH_A)),
    );
    expect(create).toHaveBeenCalled();
  });

  it('update/remove return NotFound for out-of-scope slot id', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const service = new TimetableService(
      { timetableSlot: { findFirst } } as never,
      { log: jest.fn() } as never,
    );
    await expect(
      service.update(
        ORG,
        SLOT_B,
        { title: 'x' },
        'actor',
        tenant(branchScope(BRANCH_A)),
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      service.remove(ORG, SLOT_B, 'actor', tenant(branchScope(BRANCH_A))),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('org-wide owner can create slot without batch', async () => {
    const create = jest.fn().mockResolvedValue({ id: 'slot-1' });
    const service = new TimetableService(
      { timetableSlot: { create } } as never,
      { log: jest.fn() } as never,
    );
    await service.create(
      ORG,
      {
        dayOfWeek: 1,
        startTime: '09:00',
        endTime: '10:00',
        title: 'Assembly',
      },
      'actor',
      tenant(orgWideScope(), OrganizationMemberRole.OWNER),
    );
    expect(create).toHaveBeenCalled();
  });
});
