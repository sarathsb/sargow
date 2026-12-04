import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getActiveOrganizationId } from '@/lib/api';
import { listBatches } from './people-academic-api';

/** The institute an InstituteRoute page works on, with its batches. */
export function useInstitute() {
  const orgId = getActiveOrganizationId() ?? '';
  const batches = useQuery({ queryKey: ['institute', orgId, 'batches'], queryFn: () => listBatches(orgId) });
  return { orgId, batches: batches.data ?? [] };
}

/** A write that reports its outcome and refreshes the institute screens. */
export function useInstituteWrite<T = void, R = unknown>(fn: (input: T) => Promise<R>, done: string, after?: (result: R) => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (result: R) => {
      toast.success(done);
      void client.invalidateQueries({ queryKey: ['institute'] });
      after?.(result);
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
