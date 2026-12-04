import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Card, Skeleton } from '@/components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Segmented } from '@/components/ui/tabs';
import { formatDateTime } from '@/lib/utils';
import { comments, text } from '../api';

type Status = 'VISIBLE' | 'HIDDEN';

export function CommentsPage() {
  const [status, setStatus] = useState<Status>('VISIBLE');
  const client = useQueryClient();
  const rows = useQuery({ queryKey: ['comments', status], queryFn: () => comments.list(status) });
  const moderate = useMutation({
    mutationFn: (id: string) => comments.moderate(id, status === 'VISIBLE' ? 'HIDDEN' : 'VISIBLE'),
    onSuccess: () => client.invalidateQueries({ queryKey: ['comments'] }),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <>
      <PageHeader
        title="Blog comments"
        description="New comments appear straight away. Hide anything inappropriate here."
        actions={
          <Segmented
            label="Comment status"
            value={status}
            onChange={setStatus}
            options={[
              { value: 'VISIBLE', label: 'Visible' },
              { value: 'HIDDEN', label: 'Hidden' },
            ]}
          />
        }
      />
      <Card className="overflow-x-auto">
        {rows.isPending ? (
          <Skeleton className="m-4 h-32" />
        ) : rows.isError ? (
          <ErrorState error={rows.error} onRetry={() => void rows.refetch()} />
        ) : !rows.data.length ? (
          <EmptyState title={`No ${status.toLowerCase()} comments`} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Comment</TableHead>
                <TableHead>By</TableHead>
                <TableHead>Article</TableHead>
                <TableHead>When</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.data.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="max-w-96 whitespace-pre-wrap">{c.body}</TableCell>
                  <TableCell>{c.user.displayName ?? 'Learner'}</TableCell>
                  <TableCell>{text(c.blog.title)}</TableCell>
                  <TableCell className="tabular whitespace-nowrap">{formatDateTime(c.createdAt)}</TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" variant="outline" disabled={moderate.isPending} onClick={() => moderate.mutate(c.id)}>
                      {status === 'VISIBLE' ? 'Hide' : 'Show'}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}
