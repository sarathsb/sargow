import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { usePermission } from '@/lib/session';
import { formatDateTime } from '@/lib/utils';
import { useMySessions, useRevokeMine, useRevokeStaffSession, useStaffSessions, type Session } from '../api';

function SessionTable({
  query,
  onRevoke,
  showUser,
}: {
  query: ReturnType<typeof useMySessions>;
  onRevoke: (id: string) => void;
  showUser?: boolean;
}) {
  if (query.isPending) return <Skeleton className="m-4 h-24" />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (!query.data.length) return <EmptyState title="No active sessions" />;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          {showUser ? <TableHead>Who</TableHead> : null}
          <TableHead>Device</TableHead>
          <TableHead>IP address</TableHead>
          <TableHead>Last used</TableHead>
          <TableHead />
        </TableRow>
      </TableHeader>
      <TableBody>
        {query.data.map((s: Session) => (
          <TableRow key={s.id}>
            {showUser ? <TableCell>{s.user?.displayName ?? s.user?.email ?? '—'}</TableCell> : null}
            <TableCell className="max-w-72 truncate" title={s.userAgent ?? undefined}>
              {s.userAgent ?? 'Unknown'}
            </TableCell>
            <TableCell className="tabular">{s.ipAddress ?? '—'}</TableCell>
            <TableCell className="tabular whitespace-nowrap">{formatDateTime(s.lastUsedAt)}</TableCell>
            <TableCell className="text-right">
              {s.current ? (
                <Badge>This device</Badge>
              ) : (
                <Button size="sm" variant="outline" onClick={() => onRevoke(s.id)}>
                  Sign out
                </Button>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function SessionsPage() {
  const canManage = usePermission('session.manage');
  const mine = useMySessions();
  const staff = useStaffSessions(canManage);
  const revokeMine = useRevokeMine();
  const revokeStaff = useRevokeStaffSession();
  return (
    <>
      <PageHeader title="Sessions" description="Devices that are signed in. Signing one out ends it at once." />
      <div className="grid gap-5">
        <section className="grid gap-2">
          <h2 className="text-lg font-bold">My sessions</h2>
          <Card className="overflow-x-auto">
            <SessionTable query={mine} onRevoke={(id) => revokeMine.mutate(id)} />
          </Card>
        </section>
        {canManage ? (
          <section className="grid gap-2">
            <h2 className="text-lg font-bold">All staff sessions</h2>
            <Card className="overflow-x-auto">
              <SessionTable query={staff} onRevoke={(id) => revokeStaff.mutate(id)} showUser />
            </Card>
          </section>
        ) : null}
      </div>
    </>
  );
}
