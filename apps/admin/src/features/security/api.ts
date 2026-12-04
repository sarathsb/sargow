import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, type Paged } from '@/lib/api';

// Platform-wide screens: never send the active institute header.
const opts = { skipOrgHeader: true };
const get = <T>(path: string) => api<T>(path, {}, opts);
const send = (path: string, method: string, body?: unknown) =>
  api(path, { method, ...(body ? { body: JSON.stringify(body) } : {}) }, opts);

export type Role = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  userCount: number;
  builtIn: boolean;
  permissions: Array<{ code: string }>;
};
export type StaffUser = {
  id: string;
  displayName: string | null;
  email: string | null;
  status: string;
  lastLoginAt: string | null;
  roles: Array<{ code: string; name: string }>;
};
export type Session = {
  id: string;
  createdAt: string;
  lastUsedAt: string;
  ipAddress: string | null;
  userAgent: string | null;
  current?: boolean;
  user?: { id: string; displayName: string | null; email: string | null };
};
export type Settings = {
  maintenance: { enabled: boolean; message: { en: string; ml?: string } };
  general: { supportEmail: string };
  integrations: Record<string, boolean>;
};

export const useRoles = () => useQuery({ queryKey: ['security', 'roles'], queryFn: () => get<Role[]>('/admin/roles') });
export const usePermissionList = (enabled: boolean) =>
  useQuery({
    queryKey: ['security', 'permissions'],
    queryFn: () => get<Array<{ code: string }>>('/admin/permissions'),
    enabled,
  });
export const useStaff = () =>
  useQuery({
    queryKey: ['security', 'staff'],
    queryFn: () => get<Paged<StaffUser>>('/admin/users?kind=staff&limit=100'),
  });
export const useMySessions = () =>
  useQuery({ queryKey: ['security', 'my-sessions'], queryFn: () => get<Session[]>('/auth/sessions') });
export const useStaffSessions = (enabled: boolean) =>
  useQuery({ queryKey: ['security', 'sessions'], queryFn: () => get<Session[]>('/admin/sessions'), enabled });
export const useSettings = () => useQuery({ queryKey: ['security', 'settings'], queryFn: () => get<Settings>('/admin/settings') });

/** A write that toasts and refreshes the security screens. */
function useWrite<T>(fn: (input: T) => Promise<unknown>, done: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      toast.success(done);
      void client.invalidateQueries({ queryKey: ['security'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export const useSaveRole = () =>
  useWrite(
    (r: { id?: string; code: string; name: string; permissions: string[] }) =>
      r.id
        ? send(`/admin/roles/${r.id}`, 'PATCH', { name: r.name, permissions: r.permissions })
        : send('/admin/roles', 'POST', { code: r.code, name: r.name, permissions: r.permissions }),
    'Role saved',
  );
export const useDeleteRole = () => useWrite((id: string) => send(`/admin/roles/${id}`, 'DELETE'), 'Role deleted');
export const useInviteStaff = () =>
  useWrite(
    (body: { email: string; displayName?: string; roleCodes: string[] }) => send('/admin/staff/invite', 'POST', body),
    'Staff account created',
  );
export const useSetRoles = () =>
  useWrite(
    (v: { userId: string; roleCodes: string[] }) => send(`/admin/users/${v.userId}/roles`, 'PUT', { roleCodes: v.roleCodes }),
    'Roles updated',
  );
export const useRevokeMine = () => useWrite((id: string) => send(`/auth/sessions/${id}`, 'DELETE'), 'Signed out');
export const useRevokeStaffSession = () => useWrite((id: string) => send(`/admin/sessions/${id}`, 'DELETE'), 'Session ended');
export const useSaveSettings = () =>
  useWrite((body: Partial<Pick<Settings, 'maintenance' | 'general'>>) => send('/admin/settings', 'PATCH', body), 'Settings saved');
