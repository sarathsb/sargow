import { useQuery } from '@tanstack/react-query';
import { Building2Icon } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { Card, Skeleton } from '@/components/ui/misc';
import { getActiveOrganizationId, ORG_CHANGED_EVENT, setActiveOrganizationId } from '@/lib/api';
import { listMyOrganizations } from '../organizations/api';

function subscribe(listener: () => void) {
  window.addEventListener(ORG_CHANGED_EVENT, listener);
  return () => window.removeEventListener(ORG_CHANGED_EVENT, listener);
}

/** Pages that work on one institute. Asks which one when none is selected. */
export function InstituteRoute() {
  const orgId = useSyncExternalStore(subscribe, getActiveOrganizationId);
  if (orgId) return <Outlet key={orgId} />;
  return <ChooseInstitute />;
}

function ChooseInstitute() {
  const orgs = useQuery({ queryKey: ['institute', 'mine'], queryFn: listMyOrganizations });
  return (
    <>
      <PageHeader
        title="Choose an institute"
        description={
          <>
            This page manages one institute at a time. To see everything together, go to{' '}
            <Link className="text-primary underline" to="/institutes">
              All institutes
            </Link>
            .
          </>
        }
      />
      {orgs.isPending ? (
        <Skeleton className="h-32 w-full" />
      ) : orgs.isError ? (
        <ErrorState error={orgs.error} onRetry={() => void orgs.refetch()} />
      ) : !orgs.data.length ? (
        <EmptyState title="No institutes yet" />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {orgs.data.map((org) => (
            <button key={org.id} type="button" className="text-left" onClick={() => setActiveOrganizationId(org.id)}>
              <Card className="flex items-center gap-3 p-4 hover:bg-muted">
                <Building2Icon className="size-5 text-primary" />
                <span>
                  <span className="block font-bold">{org.name}</span>
                  <span className="text-xs text-muted-foreground">Code {org.code}</span>
                </span>
              </Card>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
