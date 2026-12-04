import { Badge } from '@/components/ui/misc';
import type { QuestionStatus } from '../types';

const tones = {
  DRAFT: 'secondary',
  REVIEW: 'warning',
  APPROVED: 'default',
  PUBLISHED: 'success',
  RETIRED: 'destructive',
} as const;

export function StatusBadge({ status }: { status: QuestionStatus }) {
  return <Badge variant={tones[status] ?? 'outline'}>{status}</Badge>;
}
