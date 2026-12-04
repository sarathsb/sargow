import { INestApplication, NotFoundException } from '@nestjs/common';
import { OrganizationMemberRole } from '@prisma/client';
import request from 'supertest';
import { BatchesController } from '../academic/batches.controller';
import { BatchesService } from '../academic/batches.service';
import {
  createTenantIdorApp,
  ORG_A,
  ORG_B,
} from '../../common/testing/tenant-idor.harness';
import { batchScope } from '../organizations/tenant-scope';
import type { TenantContext } from '../organizations/tenant.service';
import { QuickQuizService } from './quick-quiz.service';
import { ScheduledAssessmentsController } from './scheduled-assessments.controller';
import { ScheduledAssessmentsService } from './scheduled-assessments.service';

jest.mock('./scheduled-assessments.service', () => ({
  ScheduledAssessmentsService: class ScheduledAssessmentsService {},
}));

const BATCH_OWN = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const BATCH_OTHER = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
const TOPIC = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
const PERMS = ['assessment.create', 'assessment.read', 'batch.read'];

const teacher = (organizationId: string): TenantContext => ({
  organizationId,
  userId: 'user-a',
  membershipId: 'm-a',
  role: OrganizationMemberRole.TEACHER,
  permissions: PERMS,
  scope: batchScope({ batchIds: [BATCH_OWN] }),
});

describe('Quick quiz + syllabus IDOR', () => {
  let app: INestApplication;
  let setAuthenticate: (v: boolean) => void;
  const quick = {
    create: jest.fn().mockImplementation(async (_o: string, dto: any) => {
      if (dto.batchId !== BATCH_OWN) {
        throw new NotFoundException('Batch not found');
      }
      return { scheduledAssessmentId: 's', quizId: 'q', questionCount: 10 };
    }),
  };
  const batches = {
    syllabus: jest
      .fn()
      .mockImplementation(async (_o: string, batchId: string) => {
        if (batchId !== BATCH_OWN)
          throw new NotFoundException('Batch not found');
        return { examId: null, subjects: [] };
      }),
  };
  const body = (batchId: string) => ({
    batchId,
    topicId: TOPIC,
    dueAt: new Date(Date.now() + 86_400_000).toISOString(),
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    const harness = await createTenantIdorApp({
      controllers: [ScheduledAssessmentsController, BatchesController],
      permissions: PERMS,
      resolveTenant: jest
        .fn()
        .mockImplementation(
          async ({ organizationId }: { organizationId: string }) =>
            teacher(organizationId),
        ),
      providers: [
        { provide: ScheduledAssessmentsService, useValue: {} },
        { provide: QuickQuizService, useValue: quick },
        { provide: BatchesService, useValue: batches },
      ],
    });
    app = harness.app;
    setAuthenticate = harness.setAuthenticate;
  });

  afterEach(async () => {
    await app.close();
  });

  it('wrong org path -> 403 for quick create and syllabus', async () => {
    await request(app.getHttpServer())
      .post(`/organizations/${ORG_B}/scheduled-assessments/quick`)
      .set('X-Organization-Id', ORG_A)
      .send(body(BATCH_OWN))
      .expect(403);
    await request(app.getHttpServer())
      .get(`/organizations/${ORG_B}/batches/${BATCH_OWN}/syllabus`)
      .set('X-Organization-Id', ORG_A)
      .expect(403);
    expect(quick.create).not.toHaveBeenCalled();
    expect(batches.syllabus).not.toHaveBeenCalled();
  });

  it('batch outside teacher scope -> 404', async () => {
    await request(app.getHttpServer())
      .post(`/organizations/${ORG_A}/scheduled-assessments/quick`)
      .set('X-Organization-Id', ORG_A)
      .send(body(BATCH_OTHER))
      .expect(404);
    await request(app.getHttpServer())
      .get(`/organizations/${ORG_A}/batches/${BATCH_OTHER}/syllabus`)
      .set('X-Organization-Id', ORG_A)
      .expect(404);
  });

  it('own batch succeeds and the tenant scope reaches the services', async () => {
    await request(app.getHttpServer())
      .post(`/organizations/${ORG_A}/scheduled-assessments/quick`)
      .set('X-Organization-Id', ORG_A)
      .send(body(BATCH_OWN))
      .expect(201);
    expect(quick.create.mock.calls[0][3].scope.kind).toBe('BATCH');
    await request(app.getHttpServer())
      .get(`/organizations/${ORG_A}/batches/${BATCH_OWN}/syllabus`)
      .set('X-Organization-Id', ORG_A)
      .expect(200);
    expect(batches.syllabus.mock.calls[0][2].scope.kind).toBe('BATCH');
  });

  it('unauthenticated -> 401', async () => {
    setAuthenticate(false);
    await request(app.getHttpServer())
      .post(`/organizations/${ORG_A}/scheduled-assessments/quick`)
      .send(body(BATCH_OWN))
      .expect(401);
    await request(app.getHttpServer())
      .get(`/organizations/${ORG_A}/batches/${BATCH_OWN}/syllabus`)
      .expect(401);
  });
});
