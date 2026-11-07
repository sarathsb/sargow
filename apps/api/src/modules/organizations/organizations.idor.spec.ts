import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  INestApplication,
  UnauthorizedException,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { OrganizationMemberRole } from '@prisma/client';
import request from 'supertest';
import { Reflector } from '@nestjs/core';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { OrganizationsController } from './organizations.controller';
import { OrganizationsService } from './organizations.service';
import { assertPathOrg, TenantContext, TenantService } from './tenant.service';

const ORG_A = '11111111-1111-1111-1111-111111111111';
const ORG_B = '22222222-2222-2222-2222-222222222222';
const BRANCH_ID = '33333333-3333-3333-3333-333333333333';
const YEAR_ID = '44444444-4444-4444-4444-444444444444';

function orgATenant(
  permissions: string[] = [
    'organization.update',
    'branch.read',
    'branch.create',
    'branch.update',
    'academicYear.read',
    'academicYear.create',
    'academicYear.update',
    'membership.read',
    'membership.invite',
  ],
): TenantContext {
  return {
    organizationId: ORG_A,
    userId: 'user-a',
    membershipId: 'membership-a',
    role: OrganizationMemberRole.OWNER,
    permissions,
    scope: { kind: 'ORG', branchIds: [], batchIds: [] },
  };
}

describe('assertPathOrg', () => {
  it('allows matching path and tenant organization ids', () => {
    expect(() => assertPathOrg(orgATenant(), ORG_A)).not.toThrow();
  });

  it('throws ForbiddenException on mismatch', () => {
    expect(() => assertPathOrg(orgATenant(), ORG_B)).toThrow(
      ForbiddenException,
    );
    expect(() => assertPathOrg(orgATenant(), ORG_B)).toThrow(
      'Organization header/path mismatch',
    );
  });
});

describe('Organizations IDOR (HTTP)', () => {
  let app: INestApplication;
  let organizations: {
    update: jest.Mock;
    listBranches: jest.Mock;
    createBranch: jest.Mock;
    updateBranch: jest.Mock;
    listAcademicYears: jest.Mock;
    createAcademicYear: jest.Mock;
    updateAcademicYear: jest.Mock;
    listMembers: jest.Mock;
    inviteMember: jest.Mock;
    listMine: jest.Mock;
    getById: jest.Mock;
    listAll: jest.Mock;
    create: jest.Mock;
  };
  let resolveTenantContext: jest.Mock;
  let authenticate = true;

  beforeEach(async () => {
    authenticate = true;
    organizations = {
      update: jest.fn().mockResolvedValue({ id: ORG_A }),
      listBranches: jest.fn().mockResolvedValue([]),
      createBranch: jest.fn().mockResolvedValue({ id: BRANCH_ID }),
      updateBranch: jest.fn().mockResolvedValue({ id: BRANCH_ID }),
      listAcademicYears: jest.fn().mockResolvedValue([]),
      createAcademicYear: jest.fn().mockResolvedValue({ id: YEAR_ID }),
      updateAcademicYear: jest.fn().mockResolvedValue({ id: YEAR_ID }),
      listMembers: jest.fn().mockResolvedValue([]),
      inviteMember: jest.fn().mockResolvedValue({ id: 'member-1' }),
      listMine: jest.fn().mockResolvedValue([{ id: ORG_A }]),
      getById: jest.fn().mockResolvedValue({ id: ORG_A }),
      listAll: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({ id: ORG_A }),
    };
    resolveTenantContext = jest.fn().mockResolvedValue(orgATenant());

    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [OrganizationsController],
      providers: [
        Reflector,
        TenantGuard,
        { provide: OrganizationsService, useValue: organizations },
        {
          provide: TenantService,
          useValue: {
            resolveTenantContext,
            assertPermission: (
              tenant: TenantContext,
              ...required: string[]
            ) => {
              const ok = required.every((p) => tenant.permissions.includes(p));
              if (!ok) {
                throw new ForbiddenException(
                  'Insufficient organization permissions',
                );
              }
            },
          },
        },
        {
          provide: APP_GUARD,
          useValue: {
            canActivate(context: ExecutionContext) {
              if (!authenticate) {
                throw new UnauthorizedException('Authentication required');
              }
              const req = context.switchToHttp().getRequest<{
                user?: { id: string; roles: string[] };
              }>();
              req.user = { id: 'user-a', roles: [] };
              return true;
            },
          } satisfies CanActivate,
        },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('PATCH /organizations/{OrgB} with X-Organization-Id OrgA => 403 and service not called', async () => {
    await request(app.getHttpServer())
      .patch(`/organizations/${ORG_B}`)
      .set('Authorization', 'Bearer test')
      .set('X-Organization-Id', ORG_A)
      .send({ name: 'Hacked' })
      .expect(403);

    expect(organizations.update).not.toHaveBeenCalled();
  });

  it('rejects Org B path operations when header is Org A with 403', async () => {
    const cases: Array<{
      method: 'get' | 'post' | 'patch';
      url: string;
      body?: Record<string, unknown>;
      service: keyof typeof organizations;
    }> = [
      {
        method: 'get',
        url: `/organizations/${ORG_B}/branches`,
        service: 'listBranches',
      },
      {
        method: 'post',
        url: `/organizations/${ORG_B}/branches`,
        body: { name: 'X', code: 'X' },
        service: 'createBranch',
      },
      {
        method: 'patch',
        url: `/organizations/${ORG_B}/branches/${BRANCH_ID}`,
        body: { name: 'X' },
        service: 'updateBranch',
      },
      {
        method: 'get',
        url: `/organizations/${ORG_B}/academic-years`,
        service: 'listAcademicYears',
      },
      {
        method: 'post',
        url: `/organizations/${ORG_B}/academic-years`,
        body: {
          name: '2027',
          startDate: '2027-01-01',
          endDate: '2027-12-31',
        },
        service: 'createAcademicYear',
      },
      {
        method: 'patch',
        url: `/organizations/${ORG_B}/academic-years/${YEAR_ID}`,
        body: { name: '2027b' },
        service: 'updateAcademicYear',
      },
      {
        method: 'get',
        url: `/organizations/${ORG_B}/members`,
        service: 'listMembers',
      },
      {
        method: 'post',
        url: `/organizations/${ORG_B}/members`,
        body: { email: 'x@example.com', role: 'TEACHER' },
        service: 'inviteMember',
      },
    ];

    for (const c of cases) {
      jest.clearAllMocks();
      resolveTenantContext.mockResolvedValue(orgATenant());

      let req = request(app.getHttpServer())
        [c.method](c.url)
        .set('Authorization', 'Bearer test')
        .set('X-Organization-Id', ORG_A);
      if (c.body) req = req.send(c.body);
      await req.expect(403);

      expect(organizations[c.service]).not.toHaveBeenCalled();
    }
  });

  it('allows matching Org A path + header and calls service with tenant.organizationId', async () => {
    await request(app.getHttpServer())
      .patch(`/organizations/${ORG_A}`)
      .set('Authorization', 'Bearer test')
      .set('X-Organization-Id', ORG_A)
      .send({ name: 'Updated' })
      .expect(200);

    expect(organizations.update).toHaveBeenCalledWith(
      ORG_A,
      expect.objectContaining({ name: 'Updated' }),
      'user-a',
      expect.objectContaining({ organizationId: ORG_A }),
    );

    await request(app.getHttpServer())
      .get(`/organizations/${ORG_A}/branches`)
      .set('Authorization', 'Bearer test')
      .set('X-Organization-Id', ORG_A)
      .expect(200);

    expect(organizations.listBranches).toHaveBeenCalledWith(ORG_A);
  });

  it('missing/invalid membership => 403 and service not called', async () => {
    resolveTenantContext.mockRejectedValue(
      new ForbiddenException('Not a member of this organization'),
    );

    await request(app.getHttpServer())
      .get(`/organizations/${ORG_A}/branches`)
      .set('Authorization', 'Bearer test')
      .set('X-Organization-Id', ORG_A)
      .expect(403);

    expect(organizations.listBranches).not.toHaveBeenCalled();
  });

  it('unauthenticated request => 401 and service not called', async () => {
    authenticate = false;

    await request(app.getHttpServer())
      .patch(`/organizations/${ORG_A}`)
      .set('X-Organization-Id', ORG_A)
      .send({ name: 'Nope' })
      .expect(401);

    expect(organizations.update).not.toHaveBeenCalled();
  });
});
