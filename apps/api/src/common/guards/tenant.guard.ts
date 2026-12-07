import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  IS_PUBLIC_KEY,
  ORG_PERMISSIONS_KEY,
  REQUIRE_TENANT_KEY,
} from '../decorators/auth.decorators';
import {
  isWebOnlyPermission,
  type TenantPermission,
} from '../../modules/organizations/org-permissions';
import { TenantService } from '../../modules/organizations/tenant.service';

export const ORGANIZATION_HEADER = 'x-organization-id';

type AuthUser = {
  id: string;
  roles?: string[];
  permissions?: string[];
  client?: 'mobile' | 'web';
};

export const WEB_ONLY_MESSAGE =
  'Institute administration is only available on the Sargow web portal';

@Injectable()
export class TenantGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tenants: TenantService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const requireTenant = this.reflector.getAllAndOverride<boolean>(
      REQUIRE_TENANT_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requireTenant) return true;

    const request = context.switchToHttp().getRequest<{
      headers: Record<string, string | undefined>;
      user?: AuthUser;
      tenant?: unknown;
    }>();

    const user = request.user;
    if (!user?.id) throw new ForbiddenException('Authentication required');

    const organizationId = request.headers[ORGANIZATION_HEADER];
    if (!organizationId) {
      throw new ForbiddenException('X-Organization-Id header is required');
    }

    const requiredOrgPerms =
      this.reflector.getAllAndOverride<string[]>(ORG_PERMISSIONS_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];

    // FR-AUTH-08: a mobile-app session never gets institute-admin actions,
    // whatever the member's role.
    if (
      user.client === 'mobile' &&
      (requiredOrgPerms as TenantPermission[]).some(isWebOnlyPermission)
    ) {
      throw new ForbiddenException(WEB_ONLY_MESSAGE);
    }

    const tenant = await this.tenants.resolveTenantContext({
      userId: user.id,
      organizationId,
      platformRoles: user.roles,
    });

    if (requiredOrgPerms.length) {
      this.tenants.assertPermission(
        tenant,
        ...(requiredOrgPerms as TenantPermission[]),
      );
    }

    request.tenant = tenant;
    return true;
  }
}
