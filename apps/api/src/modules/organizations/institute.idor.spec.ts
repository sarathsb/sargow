import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  createTenantIdorApp,
  ORG_A,
  ORG_B,
  ownerTenantA,
} from '../../common/testing/tenant-idor.harness';
import { AttendanceController } from '../attendance/attendance.controller';
import { AttendanceService } from '../attendance/attendance.service';
import { FeesController } from '../fees/fees.controller';
import { FeesService } from '../fees/fees.service';
import { MaterialsController } from '../lms/materials.controller';
import { MaterialsService } from '../lms/materials.service';
import { StudentsController } from '../people/students.controller';
import { StudentsService } from '../people/students.service';
import { QueueService } from '../queue/queue.service';
import { ReportsController } from '../reports/reports.controller';
import { ReportsService } from '../reports/reports.service';
import { TimetableController } from '../timetable/timetable.controller';
import { TimetableService } from '../timetable/timetable.service';

const STUDENT_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const MATERIAL_ID = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const SESSION_ID = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

const ALL_PERMS = [
  'fee.read',
  'fee.manage',
  'fee.assign',
  'fee.pay',
  'fee.collect',
  'fee.report',
  'student.read',
  'student.create',
  'student.update',
  'material.read',
  'material.create',
  'material.update',
  'attendance.read',
  'attendance.mark',
  'report.dashboard',
  'report.student',
  'report.batch',
  'report.exam',
  'report.export',
  'timetable.read',
  'timetable.manage',
];

describe('Institute cross-tenant IDOR (HTTP)', () => {
  let app: INestApplication;
  const fees = {
    listPlans: jest.fn().mockResolvedValue([]),
    createPlan: jest.fn(),
    listAssignments: jest.fn().mockResolvedValue([]),
    assignPlan: jest.fn(),
    applyDiscount: jest.fn(),
    checkout: jest.fn(),
    manualPay: jest.fn(),
    studentLedger: jest.fn().mockResolvedValue({}),
    listReceipts: jest.fn().mockResolvedValue([]),
    createRefund: jest.fn(),
    report: jest.fn().mockResolvedValue({}),
  };
  const students = {
    list: jest.fn().mockResolvedValue([]),
    me: jest.fn(),
    get: jest.fn().mockResolvedValue({ id: STUDENT_ID }),
    create: jest.fn(),
    update: jest.fn(),
  };
  const materials = {
    list: jest.fn().mockResolvedValue([]),
    get: jest.fn().mockResolvedValue({ id: MATERIAL_ID }),
    create: jest.fn(),
    update: jest.fn(),
  };
  const attendance = {
    createSession: jest.fn(),
    listSessions: jest.fn().mockResolvedValue([]),
    getSession: jest.fn().mockResolvedValue({ id: SESSION_ID }),
    upsertRecords: jest.fn(),
    closeSession: jest.fn(),
    studentSummary: jest.fn().mockResolvedValue({}),
    batchReport: jest.fn().mockResolvedValue({}),
  };
  const reports = {
    instituteDashboard: jest.fn().mockResolvedValue({}),
    studentAccessContext: jest.fn().mockResolvedValue({
      userId: 'user-a',
      branchId: null,
      enrollmentBatchIds: [],
      linkedParentUserIds: [],
    }),
    studentReport: jest.fn().mockResolvedValue({ id: STUDENT_ID }),
    batchReport: jest.fn().mockResolvedValue({}),
    examAnalytics: jest.fn().mockResolvedValue([]),
    membershipSummary: jest.fn().mockResolvedValue([]),
    exportCsv: jest.fn().mockResolvedValue('a,b\n'),
    exportStudentsCsv: jest.fn().mockResolvedValue('a,b\n'),
    exportDashboardCsv: jest.fn().mockResolvedValue('a,b\n'),
  };
  const timetable = {
    list: jest.fn().mockResolvedValue([]),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };
  beforeEach(async () => {
    jest.clearAllMocks();
    const harness = await createTenantIdorApp({
      controllers: [
        FeesController,
        StudentsController,
        MaterialsController,
        AttendanceController,
        ReportsController,
        TimetableController,
      ],
      permissions: ALL_PERMS,
      providers: [
        { provide: FeesService, useValue: fees },
        { provide: StudentsService, useValue: students },
        { provide: MaterialsService, useValue: materials },
        { provide: AttendanceService, useValue: attendance },
        { provide: ReportsService, useValue: reports },
        { provide: TimetableService, useValue: timetable },
        {
          provide: QueueService,
          useValue: {
            isEnabled: () => false,
            enqueue: jest.fn(),
            pingRedis: jest
              .fn()
              .mockResolvedValue({ ok: false, enabled: false }),
          },
        },
      ],
      resolveTenant: jest.fn().mockResolvedValue(ownerTenantA(ALL_PERMS)),
    });
    app = harness.app;
  });

  afterEach(async () => {
    await app.close();
  });

  const cases: Array<{
    name: string;
    method: 'get' | 'post' | 'patch';
    url: string;
    spy: () => jest.Mock;
  }> = [
    {
      name: 'fees plans',
      method: 'get',
      url: `/organizations/${ORG_B}/fees/plans`,
      spy: () => fees.listPlans,
    },
    {
      name: 'fees assignments',
      method: 'get',
      url: `/organizations/${ORG_B}/fees/assignments`,
      spy: () => fees.listAssignments,
    },
    {
      name: 'fees ledger',
      method: 'get',
      url: `/organizations/${ORG_B}/fees/students/${STUDENT_ID}/ledger`,
      spy: () => fees.studentLedger,
    },
    {
      name: 'students list',
      method: 'get',
      url: `/organizations/${ORG_B}/students`,
      spy: () => students.list,
    },
    {
      name: 'student get',
      method: 'get',
      url: `/organizations/${ORG_B}/students/${STUDENT_ID}`,
      spy: () => students.get,
    },
    {
      name: 'materials list',
      method: 'get',
      url: `/organizations/${ORG_B}/learning-materials`,
      spy: () => materials.list,
    },
    {
      name: 'material get',
      method: 'get',
      url: `/organizations/${ORG_B}/learning-materials/${MATERIAL_ID}`,
      spy: () => materials.get,
    },
    {
      name: 'attendance sessions',
      method: 'get',
      url: `/organizations/${ORG_B}/attendance/sessions`,
      spy: () => attendance.listSessions,
    },
    {
      name: 'attendance session',
      method: 'get',
      url: `/organizations/${ORG_B}/attendance/sessions/${SESSION_ID}`,
      spy: () => attendance.getSession,
    },
    {
      name: 'reports dashboard',
      method: 'get',
      url: `/organizations/${ORG_B}/reports/dashboard`,
      spy: () => reports.instituteDashboard,
    },
    {
      name: 'reports student',
      method: 'get',
      url: `/organizations/${ORG_B}/reports/students/${STUDENT_ID}`,
      spy: () => reports.studentReport,
    },
    {
      name: 'timetable',
      method: 'get',
      url: `/organizations/${ORG_B}/timetable`,
      spy: () => timetable.list,
    },
  ];

  it.each(cases)(
    'OrgA header + OrgB path ($name) => 403 and service not called',
    async ({ method, url, spy }) => {
      await request(app.getHttpServer())
        [method](url)
        .set('Authorization', 'Bearer test')
        .set('X-Organization-Id', ORG_A)
        .expect(403);
      expect(spy()).not.toHaveBeenCalled();
    },
  );

  it('rejects missing organization header on tenant route', async () => {
    await request(app.getHttpServer())
      .get(`/organizations/${ORG_A}/students`)
      .set('Authorization', 'Bearer test')
      .expect(403);
    expect(students.list).not.toHaveBeenCalled();
  });

  it('allows matching OrgA header+path', async () => {
    await request(app.getHttpServer())
      .get(`/organizations/${ORG_A}/fees/plans`)
      .set('Authorization', 'Bearer test')
      .set('X-Organization-Id', ORG_A)
      .expect(200);
    expect(fees.listPlans).toHaveBeenCalledWith(ORG_A);
  });
});
