import { useQuery } from '@tanstack/react-query';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { StatCard } from '@/components/common/StatCard';
import { Card, Skeleton } from '@/components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { getActiveOrganizationId } from '@/lib/api';
import { listParentLinks, parentPortalSummary } from '../../ops/api';
import { ExportButton } from '../../ops/ExportButton';

export function ParentsPage() {
  const orgId = getActiveOrganizationId();
  const links = useQuery({ queryKey: ['institute', orgId, 'parents'], queryFn: listParentLinks });
  const summary = useQuery({ queryKey: ['institute', orgId, 'parents-summary'], queryFn: parentPortalSummary });

  return (
    <>
      <PageHeader
        title="Parents"
        description="Guardians linked to this institute's students."
        actions={<ExportButton type="dashboard" label="Export dashboard CSV" />}
      />
      <div className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <StatCard label="Linked parents" value={summary.data?.uniqueParents ?? '—'} />
          <StatCard label="Parent–student links" value={summary.data?.linkedPairs ?? '—'} />
        </div>
        <Card className="overflow-x-auto">
          {links.isPending ? (
            <Skeleton className="m-4 h-32" />
          ) : links.isError ? (
            <ErrorState error={links.error} onRetry={() => void links.refetch()} />
          ) : !links.data.length ? (
            <EmptyState title="No parents linked yet" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Parent</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Relationship</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {links.data.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell>{l.parentUser.displayName || l.parentUser.email}</TableCell>
                    <TableCell>{l.student.user.displayName || l.student.user.email}</TableCell>
                    <TableCell>{l.relationship || '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      </div>
    </>
  );
}
