import { INestApplication, NotFoundException } from '@nestjs/common';
import { OrganizationMemberRole } from '@prisma/client';
import request from 'supertest';
import {
  createTenantIdorApp,
  ORG_A,
  ORG_B,
} from '../../common/testing/tenant-idor.harness';
import { batchScope } from '../organizations/tenant-scope';
import type { TenantContext } from '../organizations/tenant.service';
import { TeacherTodayController } from './teacher-today.controller';
import { TeacherTodayService } from './teacher-today.service';

const BATCH_OWN = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const BATCH_OTHER = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
const TASK_OWN = 'TEST:eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';
const TASK_OTHER = 'TEST:ffffffff-ffff-ffff-ffff-ffffffffffff';
const PERMS = ['assessment.read', 'assessment.update'];

const teacher = (organizationId: string): TenantContext => ({
  organizationId,
  userId: 'user-a',
  membershipId: 'm-a',
  role: OrganizationMemberRole.TEACHER,
  permissions: PERMS,
  scope: batchScope({ batchIds: [BATCH_OWN] }),
});

describe('Teacher today IDOR', () => {
  let app: INestApplication;
  let setAuthenticate: (v: boolean) => void;
  const svc = {
    overview: jest.fn().mockResolvedValue({ batches: [] }),
    batchDetail: jest
      .fn()
      .mockImplementation(async (_o: string, batchId: string) => {
        if (batchId !== BATCH_OWN)
          throw new NotFoundException('Batch not found');
        return { students: [] };
      }),
    nudge: jest.fn().mockImplementation(async (_o: string, dto: any) => {
      if (dto.taskId !== TASK_OWN)
        throw new NotFoundException('Task not found');
      return { sent: 0, skipped: 0 };
    }),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const harness = await createTenantIdorApp({
      controllers: [TeacherTodayController],
      permissions: PERMS,
      resolveTenant: jest
        .fn()
        .mockImplementation(
          async ({ organizationId }: { organizationId: string }) =>
            teacher(organizationId),
        ),
      providers: [{ provide: TeacherTodayService, useValue: svc }],
    });
    app = harness.app;
    setAuthenticate = harness.setAuthenticate;
  });

  afterEach(async () => {
    await app.close();
  });

  it('wrong org path -> 403 on all three endpoints', async () => {
    const http = request(app.getHttpServer());
    await http
      .get(`/organizations/${ORG_B}/teacher-today`)
      .set('X-Organization-Id', ORG_A)
      .expect(403);
    await http
      .get(`/organizations/${ORG_B}/teacher-today/batches/${BATCH_OWN}`)
      .set('X-Organization-Id', ORG_A)
      .expect(403);
    await http
      .post(`/organizations/${ORG_B}/teacher-today/nudges`)
      .set('X-Organization-Id', ORG_A)
      .send({ taskId: TASK_OWN })
      .expect(403);
    expect(svc.overview).not.toHaveBeenCalled();
    expect(svc.batchDetail).not.toHaveBeenCalled();
    expect(svc.nudge).not.toHaveBeenCalled();
  });

  it('batch / task outside teacher scope -> 404', async () => {
    await request(app.getHttpServer())
      .get(`/organizations/${ORG_A}/teacher-today/batches/${BATCH_OTHER}`)
      .set('X-Organization-Id', ORG_A)
      .expect(404);
    await request(app.getHttpServer())
      .post(`/organizations/${ORG_A}/teacher-today/nudges`)
      .set('X-Organization-Id', ORG_A)
      .send({ taskId: TASK_OTHER })
      .expect(404);
  });

  it('own scope succeeds and the tenant reaches the service', async () => {
    const http = request(app.getHttpServer());
    await http
      .get(`/organizations/${ORG_A}/teacher-today`)
      .set('X-Organization-Id', ORG_A)
      .expect(200);
    expect(svc.overview.mock.calls[0][1].scope.kind).toBe('BATCH');
    await http
      .get(`/organizations/${ORG_A}/teacher-today/batches/${BATCH_OWN}`)
      .set('X-Organization-Id', ORG_A)
      .expect(200);
    await http
      .post(`/organizations/${ORG_A}/teacher-today/nudges`)
      .set('X-Organization-Id', ORG_A)
      .send({ taskId: TASK_OWN })
      .expect(201);
    expect(svc.nudge.mock.calls[0][2].scope.kind).toBe('BATCH');
  });

  it('unauthenticated -> 401', async () => {
    setAuthenticate(false);
    const http = request(app.getHttpServer());
    await http.get(`/organizations/${ORG_A}/teacher-today`).expect(401);
    await http
      .get(`/organizations/${ORG_A}/teacher-today/batches/${BATCH_OWN}`)
      .expect(401);
    await http
      .post(`/organizations/${ORG_A}/teacher-today/nudges`)
      .send({ taskId: TASK_OWN })
      .expect(401);
  });
});
