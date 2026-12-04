import { ConfigService } from '@nestjs/config';
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  INestApplication,
  UnauthorizedException,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { OrganizationMemberRole } from '@prisma/client';
import { TenantGuard } from '../guards/tenant.guard';
import {
  TenantContext,
  TenantService,
} from '../../modules/organizations/tenant.service';

export const ORG_A = '11111111-1111-1111-1111-111111111111';
export const ORG_B = '22222222-2222-2222-2222-222222222222';

export function ownerTenantA(permissions: string[] = []): TenantContext {
  return {
    organizationId: ORG_A,
    userId: 'user-a',
    membershipId: 'membership-a',
    role: OrganizationMemberRole.OWNER,
    permissions,
    scope: { kind: 'ORG', branchIds: [], batchIds: [] },
  };
}

/**
 * Boots a Nest app for one controller with TenantGuard + fake auth,
 * resolving tenant always as Org A owner (unless overridden).
 */
export async function createTenantIdorApp(params: {
  controllers: unknown[];
  providers: unknown[];
  permissions?: string[];
  resolveTenant?: jest.Mock;
}): Promise<{
  app: INestApplication;
  resolveTenantContext: jest.Mock;
  setAuthenticate: (v: boolean) => void;
}> {
  let authenticate = true;
  const resolveTenantContext =
    params.resolveTenant ??
    jest.fn().mockResolvedValue(ownerTenantA(params.permissions ?? []));

  const moduleFixture: TestingModule = await Test.createTestingModule({
    controllers: params.controllers as never[],
    providers: [
      Reflector,
      // The re-auth guard on export and refund routes reads the app config.
      {
        provide: ConfigService,
        useValue: new ConfigService({ JWT_ACCESS_SECRET: 'test-secret' }),
      },
      TenantGuard,
      {
        provide: TenantService,
        useValue: {
          resolveTenantContext,
          assertPermission: (tenant: TenantContext, ...required: string[]) => {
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
      ...(params.providers as never[]),
    ],
  }).compile();

  const app = moduleFixture.createNestApplication();
  await app.init();
  return {
    app,
    resolveTenantContext,
    setAuthenticate: (v: boolean) => {
      authenticate = v;
    },
  };
}
