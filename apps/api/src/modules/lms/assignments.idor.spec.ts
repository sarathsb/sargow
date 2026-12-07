import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  createTenantIdorApp,
  ORG_A,
  ORG_B,
} from '../../common/testing/tenant-idor.harness';
import { AssignmentsController } from './assignments.controller';
import { AssignmentsService } from './assignments.service';

const ASSIGNMENT_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const SUBMISSION_ID = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const PERMS = [
  'assignment.read',
  'assignment.create',
  'assignment.update',
  'assignment.grade',
  'submission.read',
  'submission.create',
];

describe('Assignments cross-tenant IDOR (HTTP)', () => {
  let app: INestApplication;
  const assignments = {
    list: jest.fn().mockResolvedValue([]),
    get: jest.fn().mockResolvedValue({ id: ASSIGNMENT_ID }),
    create: jest.fn(),
    update: jest.fn(),
    submit: jest.fn(),
    mySubmission: jest.fn().mockResolvedValue(null),
    grade: jest.fn().mockResolvedValue({ id: SUBMISSION_ID }),
    writtenQuestions: jest.fn().mockResolvedValue([]),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    ({ app } = await createTenantIdorApp({
      controllers: [AssignmentsController],
      permissions: PERMS,
      providers: [{ provide: AssignmentsService, useValue: assignments }],
    }));
  });

  afterEach(async () => {
    await app.close();
  });

  const base = `/organizations/${ORG_B}/assignments`;
  const cases = [
    { name: 'list', method: 'get', url: base, spy: () => assignments.list },
    {
      name: 'written questions',
      method: 'get',
      url: `${base}/written-questions`,
      spy: () => assignments.writtenQuestions,
    },
    {
      name: 'get',
      method: 'get',
      url: `${base}/${ASSIGNMENT_ID}`,
      spy: () => assignments.get,
    },
    {
      name: 'create',
      method: 'post',
      url: base,
      spy: () => assignments.create,
    },
    {
      name: 'submit',
      method: 'post',
      url: `${base}/${ASSIGNMENT_ID}/submissions`,
      spy: () => assignments.submit,
    },
    {
      name: 'mine',
      method: 'get',
      url: `${base}/${ASSIGNMENT_ID}/submissions/mine`,
      spy: () => assignments.mySubmission,
    },
    {
      name: 'grade',
      method: 'patch',
      url: `${base}/${ASSIGNMENT_ID}/submissions/${SUBMISSION_ID}/grade`,
      spy: () => assignments.grade,
    },
  ] as const;

  it.each(cases)(
    'OrgA header + OrgB path ($name) => 403 and service not called',
    async ({ method, url, spy }) => {
      await request(app.getHttpServer())
        [method](url)
        .set('Authorization', 'Bearer test')
        .set('X-Organization-Id', ORG_A)
        .send({ batchId: ASSIGNMENT_ID, title: 'HW', dueAt: '2027-01-01' })
        .expect(403);
      expect(spy()).not.toHaveBeenCalled();
    },
  );

  it('grades with points in its own org, passing the tenant through', async () => {
    await request(app.getHttpServer())
      .patch(
        `/organizations/${ORG_A}/assignments/${ASSIGNMENT_ID}/submissions/${SUBMISSION_ID}/grade`,
      )
      .set('Authorization', 'Bearer test')
      .set('X-Organization-Id', ORG_A)
      .send({ pointsHit: [0, 2], remarks: 'Good' })
      .expect(200);
    expect(assignments.grade).toHaveBeenCalledWith(
      ORG_A,
      ASSIGNMENT_ID,
      SUBMISSION_ID,
      expect.objectContaining({ pointsHit: [0, 2] }),
      'user-a',
      expect.objectContaining({ organizationId: ORG_A }),
    );
  });
});
