import { INestApplication } from '@nestjs/common';
import { OrganizationMemberRole } from '@prisma/client';
import request from 'supertest';
import {
  createTenantIdorApp,
  ORG_A,
  ORG_B,
} from '../../common/testing/tenant-idor.harness';
import { ReportsController } from '../reports/reports.controller';
import { ReportsService } from '../reports/reports.service';
import { QueueService } from '../queue/queue.service';
import { StaffController } from '../people/staff.controller';
import { StaffService } from '../people/staff.service';
import { TimetableController } from '../timetable/timetable.controller';
import { TimetableService } from '../timetable/timetable.service';
import { branchScope } from './tenant-scope';
import type { TenantContext } from './tenant.service';

const BRANCH_A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const BATCH_B = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
const STAFF_B = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';

const PERMS = [
  'timetable.read',
  'timetable.manage',
  'staff.read',
  'staff.create',
  'staff.update',
  'report.dashboard',
  'report.export',
  'report.batch',
  'report.exam',
];

function branchTenantA(organizationId: string): TenantContext {
  return {
    organizationId,
    userId: 'user-a',
    membershipId: 'm-a',
    role: OrganizationMemberRole.STAFF,
    permissions: PERMS,
    scope: branchScope(BRANCH_A),
  };
}

describe('Branch isolation HTTP (timetable / staff / reports)', () => {
  let app: INestApplication;
  let setAuthenticate: (v: boolean) => void;
  const timetable = {
    list: jest.fn().mockResolvedValue([]),
    create: jest.fn().mockResolvedValue({ id: 'slot' }),
    update: jest.fn().mockResolvedValue({ id: 'slot' }),
    remove: jest.fn().mockResolvedValue({ id: 'slot', deleted: true }),
  };
  const staff = {
    list: jest.fn().mockResolvedValue([]),
    create: jest.fn().mockResolvedValue({ id: 'staff' }),
    update: jest.fn().mockResolvedValue({ id: STAFF_B }),
  };
  const reports = {
    instituteDashboard: jest
      .fn()
      .mockResolvedValue({ counts: { students: 1 } }),
    studentAccessContext: jest.fn(),
    studentReport: jest.fn(),
    batchReport: jest.fn().mockResolvedValue(null),
    examAnalytics: jest.fn().mockResolvedValue([]),
    membershipSummary: jest.fn().mockResolvedValue([]),
    exportStudentsCsv: jest.fn().mockResolvedValue('a,b\n'),
    exportDashboardCsv: jest.fn().mockResolvedValue('metric,value\n'),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const harness = await createTenantIdorApp({
      controllers: [TimetableController, StaffController, ReportsController],
      permissions: PERMS,
      resolveTenant: jest
        .fn()
        .mockImplementation(
          async ({ organizationId }: { organizationId: string }) =>
            branchTenantA(organizationId),
        ),
      providers: [
        { provide: TimetableService, useValue: timetable },
        { provide: StaffService, useValue: staff },
        { provide: ReportsService, useValue: reports },
        {
          provide: QueueService,
          useValue: { isEnabled: () => false, enqueue: jest.fn() },
        },
      ],
    });
    app = harness.app;
    setAuthenticate = harness.setAuthenticate;
  });

  afterEach(async () => {
    await app.close();
  });

  it('rejects OrgB path for timetable/staff/reports (403)', async () => {
    await request(app.getHttpServer())
      .get(`/organizations/${ORG_B}/timetable`)
      .set('X-Organization-Id', ORG_A)
      .expect(403);
    await request(app.getHttpServer())
      .get(`/organizations/${ORG_B}/staff`)
      .set('X-Organization-Id', ORG_A)
      .expect(403);
    await request(app.getHttpServer())
      .get(`/organizations/${ORG_B}/reports/dashboard`)
      .set('X-Organization-Id', ORG_A)
      .expect(403);
    expect(timetable.list).not.toHaveBeenCalled();
    expect(staff.list).not.toHaveBeenCalled();
    expect(reports.instituteDashboard).not.toHaveBeenCalled();
  });

  it('rejects X-Organization-Id OrgB against OrgA path (403)', async () => {
    await request(app.getHttpServer())
      .get(`/organizations/${ORG_A}/timetable`)
      .set('X-Organization-Id', ORG_B)
      .expect(403);
    await request(app.getHttpServer())
      .get(`/organizations/${ORG_A}/staff`)
      .set('X-Organization-Id', ORG_B)
      .expect(403);
    await request(app.getHttpServer())
      .get(`/organizations/${ORG_A}/reports/dashboard`)
      .set('X-Organization-Id', ORG_B)
      .expect(403);
    expect(timetable.list).not.toHaveBeenCalled();
    expect(staff.list).not.toHaveBeenCalled();
    expect(reports.instituteDashboard).not.toHaveBeenCalled();
  });

  it('passes branch-scoped tenant into timetable/staff/report services', async () => {
    await request(app.getHttpServer())
      .get(`/organizations/${ORG_A}/timetable`)
      .set('X-Organization-Id', ORG_A)
      .expect(200);
    expect(timetable.list).toHaveBeenCalledWith(
      ORG_A,
      expect.any(Object),
      expect.objectContaining({
        organizationId: ORG_A,
        scope: expect.objectContaining({ kind: 'BRANCH' }),
      }),
    );

    await request(app.getHttpServer())
      .get(`/organizations/${ORG_A}/staff`)
      .set('X-Organization-Id', ORG_A)
      .expect(200);
    expect(staff.list).toHaveBeenCalledWith(
      ORG_A,
      expect.any(Object),
      expect.objectContaining({
        scope: expect.objectContaining({ kind: 'BRANCH' }),
      }),
    );

    await request(app.getHttpServer())
      .get(`/organizations/${ORG_A}/reports/dashboard`)
      .set('X-Organization-Id', ORG_A)
      .expect(200);
    expect(reports.instituteDashboard).toHaveBeenCalledWith(
      ORG_A,
      expect.objectContaining({
        scope: expect.objectContaining({ kind: 'BRANCH' }),
      }),
    );
  });

  it('rejects unauthenticated timetable request (401)', async () => {
    setAuthenticate(false);
    await request(app.getHttpServer())
      .get(`/organizations/${ORG_A}/timetable`)
      .set('X-Organization-Id', ORG_A)
      .expect(401);
    expect(timetable.list).not.toHaveBeenCalled();
  });

  it('passes tenant to staff update and timetable create', async () => {
    await request(app.getHttpServer())
      .patch(`/organizations/${ORG_A}/staff/${STAFF_B}`)
      .set('X-Organization-Id', ORG_A)
      .send({ branchId: BRANCH_A })
      .expect(200);
    expect(staff.update).toHaveBeenCalledWith(
      ORG_A,
      STAFF_B,
      expect.any(Object),
      'user-a',
      expect.objectContaining({
        scope: expect.objectContaining({ kind: 'BRANCH' }),
      }),
    );

    await request(app.getHttpServer())
      .post(`/organizations/${ORG_A}/timetable`)
      .set('X-Organization-Id', ORG_A)
      .send({
        batchId: BATCH_B,
        dayOfWeek: 1,
        startTime: '09:00',
        endTime: '10:00',
        title: 'X',
      })
      .expect(201);
    expect(timetable.create).toHaveBeenCalledWith(
      ORG_A,
      expect.objectContaining({ batchId: BATCH_B }),
      'user-a',
      expect.objectContaining({
        scope: expect.objectContaining({ kind: 'BRANCH' }),
      }),
    );
  });
});
