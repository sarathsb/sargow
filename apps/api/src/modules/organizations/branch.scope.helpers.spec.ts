import { OrganizationMemberRole } from '@prisma/client';
import type { TenantContext } from './tenant.service';
import {
  batchScope,
  branchScope,
  orgWideScope,
  staffProfileScopeWhere,
  timetableSlotScopeWhere,
} from './tenant-scope';

const BRANCH_A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const BRANCH_B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const BATCH_A = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

function staffTenant(scope: TenantContext['scope']): TenantContext {
  return {
    organizationId: 'org-a',
    userId: 'staff-1',
    membershipId: 'm-1',
    role: OrganizationMemberRole.STAFF,
    permissions: [],
    scope,
  };
}

describe('branch scope helpers for timetable/staff/reports', () => {
  it('timetable scope includes only batches in BRANCH_A', () => {
    const where = timetableSlotScopeWhere(staffTenant(branchScope(BRANCH_A)));
    expect(where).toEqual({
      batch: { branchId: { in: [BRANCH_A] } },
    });
  });

  it('timetable scope for BATCH teacher limits to assigned batches', () => {
    const where = timetableSlotScopeWhere(
      staffTenant(batchScope({ batchIds: [BATCH_A], branchIds: [BRANCH_A] })),
    );
    expect(where).toEqual({
      batch: { id: { in: [BATCH_A] } },
    });
  });

  it('timetable scope is empty filter for org-wide', () => {
    expect(
      timetableSlotScopeWhere(
        staffTenant({
          ...orgWideScope(),
        }),
      ),
    ).toEqual({});
  });

  it('staff scope for BRANCH_A excludes BRANCH_B', () => {
    const where = staffProfileScopeWhere(staffTenant(branchScope(BRANCH_A)));
    expect(where).toEqual({ branchId: { in: [BRANCH_A] } });
    expect(JSON.stringify(where)).not.toContain(BRANCH_B);
  });

  it('staff scope for BATCH includes assignment OR branch', () => {
    const where = staffProfileScopeWhere(
      staffTenant(batchScope({ batchIds: [BATCH_A], branchIds: [BRANCH_A] })),
    );
    expect(where.OR).toEqual(
      expect.arrayContaining([
        {
          batchAssignments: {
            some: {
              status: 'ACTIVE',
              batchId: { in: [BATCH_A] },
            },
          },
        },
        { branchId: { in: [BRANCH_A] } },
      ]),
    );
  });
});
