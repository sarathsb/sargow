import { INestApplication } from '@nestjs/common';
import { LeadStatus, OrganizationMemberRole } from '@prisma/client';
import request from 'supertest';
import {
  createTenantIdorApp,
  ORG_A,
  ORG_B,
} from '../../common/testing/tenant-idor.harness';
import { branchScope } from '../organizations/tenant-scope';
import type { TenantContext } from '../organizations/tenant.service';
import { LeadsController } from './leads.controller';
import { leadScopeWhere, LeadsService } from './leads.service';

const LEAD = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
const BRANCH_A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const BRANCH_B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

function staffTenant(): TenantContext {
  return {
    organizationId: ORG_A,
    userId: 'u',
    membershipId: 'm',
    role: OrganizationMemberRole.STAFF,
    permissions: ['lead.read', 'lead.manage', 'student.create'],
    scope: branchScope(BRANCH_A),
  };
}

describe('Leads HTTP isolation', () => {
  let app: INestApplication;
  const leads = { list: jest.fn().mockResolvedValue([]) };

  beforeAll(async () => {
    const created = await createTenantIdorApp({
      controllers: [LeadsController],
      providers: [{ provide: LeadsService, useValue: leads }],
      permissions: ['lead.read', 'lead.manage', 'student.create'],
    });
    app = created.app;
  });

  afterAll(() => app.close());

  it('rejects a path org that does not match the header', async () => {
    await request(app.getHttpServer())
      .get(`/organizations/${ORG_B}/leads`)
      .set('X-Organization-Id', ORG_A)
      .expect(403);
    expect(leads.list).not.toHaveBeenCalled();
  });

  it('allows the matching org', async () => {
    await request(app.getHttpServer())
      .get(`/organizations/${ORG_A}/leads`)
      .set('X-Organization-Id', ORG_A)
      .expect(200);
    expect(leads.list).toHaveBeenCalledTimes(1);
  });
});

describe('LeadsService scope', () => {
  const lead = {
    id: LEAD,
    organizationId: ORG_A,
    status: LeadStatus.NEW,
    email: null,
    studentName: 'S',
    phone: '9999999',
    branchId: BRANCH_A,
  };
  const findFirst = jest.fn();
  const students = { create: jest.fn() };
  const service = new LeadsService(
    {
      lead: { findFirst, update: jest.fn() },
      leadActivity: { create: jest.fn() },
      $transaction: jest.fn().mockResolvedValue([{}]),
    } as never,
    { log: jest.fn() } as never,
    students as never,
  );

  beforeEach(() => {
    findFirst.mockReset();
    students.create.mockReset();
  });

  it('filters branch staff to their branches', () => {
    expect(leadScopeWhere(staffTenant())).toEqual({
      branchId: { in: [BRANCH_A] },
    });
  });

  it('returns 404 for a lead outside scope, always filtering by org', async () => {
    findFirst.mockResolvedValue(null);
    await expect(service.get(ORG_A, LEAD, staffTenant())).rejects.toMatchObject(
      { status: 404 },
    );
    expect(findFirst.mock.calls[0][0].where).toMatchObject({
      id: LEAD,
      organizationId: ORG_A,
      branchId: { in: [BRANCH_A] },
    });
  });

  it('stops branch staff creating a lead in another branch', async () => {
    await expect(
      service.create(
        ORG_A,
        { studentName: 'S', phone: '9999999', branchId: BRANCH_B },
        'u',
        staffTenant(),
      ),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('asks for an email before admitting', async () => {
    findFirst.mockResolvedValue(lead);
    await expect(
      service.admit(ORG_A, LEAD, {}, 'u', staffTenant()),
    ).rejects.toMatchObject({ status: 400 });
    expect(students.create).not.toHaveBeenCalled();
  });

  it('refuses to admit twice', async () => {
    findFirst.mockResolvedValue({ ...lead, status: LeadStatus.ADMITTED });
    await expect(
      service.admit(ORG_A, LEAD, { email: 'a@b.co' }, 'u', staffTenant()),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('creates the student and marks the lead admitted', async () => {
    findFirst.mockResolvedValue(lead);
    students.create.mockResolvedValue({ id: 'student-1' });
    await service.admit(ORG_A, LEAD, { email: 'A@b.co' }, 'u', staffTenant());
    expect(students.create.mock.calls[0][1]).toMatchObject({
      email: 'a@b.co',
      displayName: 'S',
      branchId: BRANCH_A,
    });
  });
});
