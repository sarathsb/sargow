import type { ReactNode } from 'react';
import { Skeleton } from '@/components/ui/misc';
import { hasPermission, useMe } from '@/lib/session';
import { NoPermission } from './states';

/**
 * Shows children only when the signed-in user has the permission(s).
 * UI convenience only: the API guard is what actually enforces access.
 * `fallback` defaults to nothing (hide); pass `page` for the full no-access state.
 */
export function PermissionGate({
  permission,
  children,
  fallback = null,
  page = false,
}: {
  permission?: string | string[];
  children: ReactNode;
  fallback?: ReactNode;
  page?: boolean;
}) {
  const { data, isPending } = useMe();
  if (isPending) return page ? <Skeleton className="h-40 w-full" /> : null;
  if (hasPermission(data, permission)) return <>{children}</>;
  return page ? <NoPermission /> : <>{fallback}</>;
}
