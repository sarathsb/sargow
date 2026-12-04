import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { toast } from 'sonner';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { listAdminReviews, listFeatureFlags, listSupportTickets, upsertFeatureFlag } from '@/features/ops/api';

/** One panel per list, so a missing permission on one does not blank the others. */
function Panel<T>({
  title,
  query,
  empty,
  head,
  row,
}: {
  title: string;
  query: UseQueryResult<T[]>;
  empty: string;
  head: string[];
  row: (item: T) => ReactNode;
}) {
  return (
    <section className="grid content-start gap-2">
      <h2 className="text-lg font-bold">{title}</h2>
      <Card className="overflow-x-auto">
        {query.isPending ? (
          <Skeleton className="m-4 h-24" />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : !query.data.length ? (
          <EmptyState title={empty} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                {head.map((label, i) => (
                  <TableHead key={i}>{label}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>{query.data.map(row)}</TableBody>
          </Table>
        )}
      </Card>
    </section>
  );
}

export function SystemPage() {
  const client = useQueryClient();
  const flags = useQuery({ queryKey: ['system', 'flags'], queryFn: listFeatureFlags });
  const tickets = useQuery({ queryKey: ['system', 'tickets'], queryFn: listSupportTickets });
  const reviews = useQuery({ queryKey: ['system', 'reviews'], queryFn: listAdminReviews });
  const toggle = useMutation({
    mutationFn: upsertFeatureFlag,
    onSuccess: () => client.invalidateQueries({ queryKey: ['system', 'flags'] }),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <>
      <PageHeader title="System" description="Feature flags, support tickets and content reviews. The audit log has its own page." />
      <div className="grid gap-5">
        <Panel
          title="Feature flags"
          query={flags}
          empty="No flags"
          head={['Flag', 'State', '']}
          row={(f) => (
            <TableRow key={f.key}>
              <TableCell>
                <div className="font-medium">{f.description || f.key}</div>
                <div className="font-mono text-xs text-muted-foreground">{f.key}</div>
              </TableCell>
              <TableCell>
                <Badge>{f.enabled ? 'On' : 'Off'}</Badge>
              </TableCell>
              <TableCell className="text-right">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={toggle.isPending}
                  onClick={() => toggle.mutate({ key: f.key, enabled: !f.enabled })}
                >
                  Turn {f.enabled ? 'off' : 'on'}
                </Button>
              </TableCell>
            </TableRow>
          )}
        />
        <Panel
          title="Support tickets"
          query={tickets}
          empty="No tickets"
          head={['Subject', 'From', 'Priority', 'Status']}
          row={(t) => (
            <TableRow key={t.id}>
              <TableCell>{t.subject}</TableCell>
              <TableCell>{t.createdBy?.displayName ?? '—'}</TableCell>
              <TableCell>{t.priority}</TableCell>
              <TableCell>{t.status}</TableCell>
            </TableRow>
          )}
        />
        <Panel
          title="Content reviews"
          query={reviews}
          empty="No reviews yet"
          head={['Item', 'Rating', 'Comment', 'By']}
          row={(r) => (
            <TableRow key={r.id}>
              <TableCell>{r.entityType}</TableCell>
              <TableCell className="tabular">{r.rating}/5</TableCell>
              <TableCell className="max-w-96">{r.comment || '—'}</TableCell>
              <TableCell>{r.user?.displayName ?? '—'}</TableCell>
            </TableRow>
          )}
        />
      </div>
    </>
  );
}
