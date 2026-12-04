import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/misc';
import { usePermission } from '@/lib/session';
import { closeQuestionReports, listQuestionReports } from '../api';

const REASONS: Record<string, string> = {
  WRONG_ANSWER: 'Wrong answer',
  WRONG_EXPLANATION: 'Wrong explanation',
  TYPO: 'Typo',
  OUTDATED: 'Outdated',
  BROKEN_CONTENT: 'Broken content',
  OTHER: 'Other',
};

/** Learners' open reports on one question. Shows nothing when there are none. */
export function ReportsCard({ questionId }: { questionId: string }) {
  const canClose = usePermission('question.update');
  const queryClient = useQueryClient();
  const key = ['admin', 'questions', 'reports', questionId];
  const reports = useQuery({ queryKey: key, queryFn: () => listQuestionReports(questionId) });
  const close = useMutation({
    mutationFn: (status: 'RESOLVED' | 'REJECTED') => closeQuestionReports(questionId, status),
    onSuccess: ({ closed }) => toast.success(closed === 1 ? '1 report closed' : `${closed} reports closed`),
    onError: (error) => toast.error(error.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['admin', 'questions'] }),
  });

  if (reports.error) return <ErrorState error={reports.error} onRetry={() => void reports.refetch()} />;
  if (!reports.data?.length) return null;

  return (
    <Card className="grid gap-3 border-warning p-4">
      <h3 className="font-bold">Open reports ({reports.data.length})</h3>
      <ul className="grid gap-1 text-sm">
        {reports.data.map((report) => (
          <li key={report.id}>
            <strong>{REASONS[report.reason] ?? report.reason}</strong>
            {report.details ? `: ${report.details}` : ''}
            <span className="text-muted-foreground"> · {new Date(report.createdAt).toLocaleDateString()}</span>
          </li>
        ))}
      </ul>
      {canClose ? (
        <div className="flex gap-2">
          <Button size="sm" disabled={close.isPending} onClick={() => close.mutate('RESOLVED')}>
            Mark resolved
          </Button>
          <Button size="sm" variant="outline" disabled={close.isPending} onClick={() => close.mutate('REJECTED')}>
            Reject
          </Button>
        </div>
      ) : null}
    </Card>
  );
}
