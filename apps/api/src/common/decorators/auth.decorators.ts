import {
  applyDecorators,
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const PERMISSIONS_KEY = 'permissions';
export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

export const REQUIRE_TENANT_KEY = 'requireTenant';
export const RequireTenant = () => SetMetadata(REQUIRE_TENANT_KEY, true);

export const ORG_PERMISSIONS_KEY = 'orgPermissions';
/** Implies tenant context — fail closed even if `@RequireTenant()` is omitted. */
export const RequireOrgPermissions = (...permissions: string[]) =>
  applyDecorators(
    SetMetadata(REQUIRE_TENANT_KEY, true),
    SetMetadata(ORG_PERMISSIONS_KEY, permissions),
  );

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<{ user?: unknown }>();
    return request.user;
  },
);

export const CurrentTenant = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<{ tenant?: unknown }>();
    return request.tenant;
  },
);
