import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { TenantGuard, WEB_ONLY_MESSAGE } from './tenant.guard';
import {
  IS_PUBLIC_KEY,
  ORG_PERMISSIONS_KEY,
  REQUIRE_TENANT_KEY,
} from '../decorators/auth.decorators';
import {
  MOBILE_TENANT_PERMISSIONS,
  isWebOnlyPermission,
} from '../../modules/organizations/org-permissions';
import type { TenantService } from '../../modules/organizations/tenant.service';

// FR-AUTH-08: institute administration is web-only.
function run(client: 'mobile' | 'web' | undefined, perms: string[]) {
  const reflector = {
    getAllAndOverride: (k: string) =>
      k === IS_PUBLIC_KEY
        ? false
        : k === REQUIRE_TENANT_KEY
          ? true
          : k === ORG_PERMISSIONS_KEY
            ? perms
            : undefined,
  } as unknown as Reflector;
  const tenants = {
    resolveTenantContext: jest.fn().mockResolvedValue({ organizationId: 'o1' }),
    assertPermission: jest.fn(),
  } as unknown as TenantService;
  const ctx = {
    getHandler: () => null,
    getClass: () => null,
    switchToHttp: () => ({
      getRequest: () => ({
        headers: { 'x-organization-id': 'o1' },
        user: { id: 'u1', client },
      }),
    }),
  } as unknown as ExecutionContext;
  return {
    result: new TenantGuard(reflector, tenants).canActivate(ctx),
    tenants,
  };
}

describe('TenantGuard on mobile sessions', () => {
  it('refuses web-only admin permissions before resolving the tenant', async () => {
    const { result, tenants } = run('mobile', ['lead.manage']);
    await expect(result).rejects.toThrow(
      new ForbiddenException(WEB_ONLY_MESSAGE),
    );
    expect(tenants.resolveTenantContext).not.toHaveBeenCalled();
  });

  it('refuses when any one of several permissions is web-only', async () => {
    await expect(
      run('mobile', ['student.read', 'fee.manage']).result,
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows teacher, student and parent actions from mobile', async () => {
    for (const perm of [
      'attendance.mark',
      'assessment.create',
      'fee.pay',
      'report.student',
    ]) {
      await expect(run('mobile', [perm]).result).resolves.toBe(true);
    }
  });

  it('allows admin permissions from the web portal and from older sessions', async () => {
    await expect(run('web', ['lead.manage']).result).resolves.toBe(true);
    await expect(run(undefined, ['membership.invite']).result).resolves.toBe(
      true,
    );
  });
});

describe('web-only permission set', () => {
  it.each([
    'lead.read',
    'lead.manage',
    'membership.invite',
    'branch.create',
    'fee.manage',
    'fee.collect',
    'membership.remove',
    'organization.update',
  ] as const)('%s is web-only', (perm) => {
    expect(isWebOnlyPermission(perm)).toBe(true);
  });

  it('keeps what the app uses', () => {
    for (const perm of [
      'attendance.mark',
      'assessment.create',
      'assessment.update',
      'fee.pay',
      'announcement.read',
    ] as const) {
      expect(MOBILE_TENANT_PERMISSIONS.has(perm)).toBe(true);
    }
  });
});
