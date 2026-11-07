import type { QuestionStatus } from '../types';

const tones: Record<QuestionStatus, string> = {
  DRAFT: 'badge badge-muted',
  REVIEW: 'badge badge-warn',
  APPROVED: 'badge badge-info',
  PUBLISHED: 'badge badge-ok',
  RETIRED: 'badge badge-danger',
};

export function StatusBadge({ status }: { status: QuestionStatus }) {
  return <span className={tones[status] ?? 'badge'}>{status}</span>;
}
