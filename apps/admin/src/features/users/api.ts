import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { toApiQuery, type ListParams } from '@/components/common/data-table/useListParams';
import { api, toQuery, type Paged } from '@/lib/api';

const opts = { skipOrgHeader: true } as const;
const json = (method: string, body?: unknown) => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

export type UserStatus = 'active' | 'suspended' | 'banned' | 'inactive';
export type UserAction = 'activate' | 'suspend' | 'ban';

export type UserRow = {
  id: string;
  email: string | null;
  phone: string | null;
  displayName: string | null;
  locale: string;
  roles: Array<{ code: string; name: string }>;
  status: UserStatus;
  lastLoginAt: string | null;
  createdAt: string;
  planName: string | null;
  planEndsAt: string | null;
};

export type UserDetail = {
  id: string;
  email: string | null;
  phone: string | null;
  displayName: string | null;
  locale: string;
  status: UserStatus;
  statusReason: string | null;
  bannedAt: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  streak: { currentStreak: number; longestStreak: number } | null;
  xp: number;
  preparationLevel: string | null;
  onboardingCompleted: boolean;
  birthYear: number | null;
  dailyStudyTargetMin: number | null;
  preferMalayalam: boolean;
  district: string | null;
  leaderboardNickname: string | null;
  studentRecords: Array<{ institute: string; dateOfBirth: string | null; studentCode: string | null; admissionNumber: string | null; phone: string | null; address: string | null; status: string }>;
  exams: Array<{ id: string; name: string | null; category: string | null }>;
  roles: Array<{ code: string; name: string; assignedAt: string }>;
  activePlan: { id: string; code: string; name: string | null; endsAt: string; autoRenew: boolean } | null;
};

export const userKeys = {
  all: ['admin', 'users'] as const,
  list: (q: unknown) => ['admin', 'users', 'list', q] as const,
  detail: (id: string) => ['admin', 'users', id] as const,
  tab: (id: string, tab: string, q?: unknown) => ['admin', 'users', id, tab, q] as const,
};

/** This page is for learners; staff and admins are listed under Staff & roles. */
export function userListQuery(params: ListParams): ReturnType<typeof toApiQuery> {
  return { ...toApiQuery(params), kind: 'learner' };
}

export function useUsers(params: ListParams) {
  const q = userListQuery(params);
  return useQuery({
    queryKey: userKeys.list(q),
    queryFn: () => api<Paged<UserRow>>(`/admin/users${toQuery(q)}`, {}, opts),
    placeholderData: keepPreviousData,
  });
}

export function useUserFilters() {
  return useQuery({
    queryKey: ['admin', 'users', 'filters'],
    queryFn: () =>
      api<{
        plans: Array<{ id: string; name: string; isActive: boolean }>;
        examCategories: Array<{ id: string; name: string }>;
      }>('/admin/users/filters', {}, opts),
    staleTime: 10 * 60_000,
  });
}

export function useUser(id: string) {
  return useQuery({
    queryKey: userKeys.detail(id),
    queryFn: () => api<UserDetail>(`/admin/users/${id}`, {}, opts),
  });
}

/** One lazily-loaded tab of the user detail page. */
export function useUserTab<T>(id: string, tab: string, enabled: boolean, query?: Record<string, string | number>) {
  return useQuery({
    queryKey: userKeys.tab(id, tab, query),
    queryFn: () => api<T>(`/admin/users/${id}/${tab}${query ? toQuery(query) : ''}`, {}, opts),
    enabled,
    placeholderData: keepPreviousData,
  });
}

const ACTION_DONE: Record<UserAction, string> = {
  activate: 'reactivated',
  suspend: 'suspended',
  ban: 'banned',
};

export function useUserAction(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { action: UserAction; reason?: string }) =>
      api(`/admin/users/${id}/status`, json('PATCH', v), opts),
    onSuccess: (_d, v) => {
      toast.success(`User ${ACTION_DONE[v.action]}`);
      qc.invalidateQueries({ queryKey: userKeys.all });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not update the user'),
  });
}

export function useBulkUserAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { ids: string[]; action: UserAction; reason?: string }) =>
      api<{ updated: number; skipped: number }>('/admin/users/bulk', json('POST', v), opts),
    onSuccess: (r, v) => {
      toast.success(
        `${r.updated} user${r.updated === 1 ? '' : 's'} ${ACTION_DONE[v.action]}` +
          (r.skipped ? ` · ${r.skipped} skipped (you or not found)` : ''),
      );
      qc.invalidateQueries({ queryKey: userKeys.all });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Bulk action failed'),
  });
}

export function useUnlockUser(id: string) {
  return useMutation({
    mutationFn: () => api(`/admin/users/${id}/unlock`, json('POST'), opts),
    onSuccess: () => toast.success('Sign-in unlocked'),
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useRevokeSessions(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ revoked: number }>(`/admin/users/${id}/sessions/revoke`, json('POST'), opts),
    onSuccess: (r) => {
      toast.success(r.revoked ? `Signed out of ${r.revoked} session${r.revoked === 1 ? '' : 's'}` : 'No active sessions');
      qc.invalidateQueries({ queryKey: userKeys.detail(id) });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not sign the user out'),
  });
}

export type UserNote = {
  id: string;
  body: string;
  createdAt: string;
  author: { id: string; displayName: string | null; email: string | null } | null;
};

export function useNoteMutations(id: string) {
  const qc = useQueryClient();
  const key = userKeys.tab(id, 'notes', undefined);
  const add = useMutation({
    mutationFn: (body: string) => api<UserNote>(`/admin/users/${id}/notes`, json('POST', { body }), opts),
    onSuccess: (note) => {
      qc.setQueryData<UserNote[]>(key, (prev) => [note, ...(prev ?? [])]);
      toast.success('Note added');
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not add the note'),
  });
  const remove = useMutation({
    mutationFn: (noteId: string) => api(`/admin/users/${id}/notes/${noteId}`, json('DELETE'), opts),
    // Optimistic: drop it now, restore if the API refuses.
    onMutate: async (noteId) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<UserNote[]>(key);
      qc.setQueryData<UserNote[]>(key, (p) => (p ?? []).filter((n) => n.id !== noteId));
      return { prev };
    },
    onError: (e, _id, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
      toast.error(e instanceof Error ? e.message : 'Could not delete the note');
    },
    onSuccess: () => toast.success('Note deleted'),
  });
  return { add, remove };
}
