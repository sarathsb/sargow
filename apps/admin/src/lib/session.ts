import { useQuery } from '@tanstack/react-query';
import { api } from './api';

export type Me = {
  id: string;
  email?: string | null;
  displayName?: string | null;
  phone?: string | null;
  locale?: string | null;
  roles?: Array<{ role?: { code?: string; name?: string } }>;
  access?: { roles: string[]; permissions: string[] };
};

export const meQueryKey = ['me'] as const;

export function useMe() {
  return useQuery({
    queryKey: meQueryKey,
    queryFn: () => api<Me>('/users/me', {}, { skipOrgHeader: true }),
    staleTime: 5 * 60_000,
  });
}

export function isSuperAdmin(me: Me | undefined) {
  return Boolean(me?.access?.roles.includes('SUPER_ADMIN'));
}

export function isPlatformAdmin(me: Me | undefined) {
  return Boolean(me?.access?.roles.some((r) => r === 'SUPER_ADMIN' || r === 'ADMIN'));
}

/** UI check only; the API enforces the same permission. SUPER_ADMIN has all. */
export function hasPermission(me: Me | undefined, permission?: string | string[]) {
  if (!permission) return true;
  if (!me?.access) return false;
  if (me.access.roles.includes('SUPER_ADMIN')) return true;
  const needed = Array.isArray(permission) ? permission : [permission];
  return needed.every((p) => me.access!.permissions.includes(p));
}

export function usePermission(permission?: string | string[]) {
  const { data } = useMe();
  return hasPermission(data, permission);
}

export function initials(name: string) {
  const parts = name.trim().split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? 'A') + (parts[1]?.[0] ?? '')).toUpperCase();
}
