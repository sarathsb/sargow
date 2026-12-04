import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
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

  if (reports.error) {
    return (
      <div className="error">
        Could not load reports: {reports.error.message}{' '}
        <button className="btn btn-secondary btn-inline" onClick={() => reports.refetch()}>Retry</button>
      </div>
    );
  }
  if (!reports.data?.length) return null;

  return (
    <div className="panel" style={{ marginBottom: '1rem' }}>
      <h3 style={{ marginTop: 0 }}>Open reports ({reports.data.length})</h3>
      <ul>
        {reports.data.map((report) => (
          <li key={report.id}>
            <strong>{REASONS[report.reason] ?? report.reason}</strong>
            {report.details ? `: ${report.details}` : ''}
            <span className="muted"> · {new Date(report.createdAt).toLocaleDateString()}</span>
          </li>
        ))}
      </ul>
      {canClose ? (
        <div className="action-row">
          <button className="btn btn-inline" disabled={close.isPending} onClick={() => close.mutate('RESOLVED')}>
            Mark resolved
          </button>
          <button className="btn btn-secondary btn-inline" disabled={close.isPending} onClick={() => close.mutate('REJECTED')}>
            Reject
          </button>
        </div>
      ) : null}
    </div>
  );
}
