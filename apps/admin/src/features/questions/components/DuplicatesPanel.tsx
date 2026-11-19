import { useQuery } from '@tanstack/react-query';
import { CopyIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ErrorState } from '@/components/common/states';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { questionDuplicates } from '../api';

/** Exact and near-duplicate questions already in the bank. */
export function DuplicatesPanel({ id }: { id: string }) {
  const q = useQuery({ queryKey: ['admin', 'questions', id, 'duplicates'], queryFn: () => questionDuplicates(id) });
  return (
    <Card className="grid gap-2 p-5">
      <p className="flex items-center gap-2 font-semibold">
        <CopyIcon className="size-4" /> Possible duplicates
      </p>
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : q.isPending ? (
        <Skeleton className="h-16" />
      ) : !q.data.length ? (
        <p className="text-sm text-muted-foreground">No similar questions in the bank.</p>
      ) : (
        <ul className="grid gap-2">
          {q.data.map((d) => (
            <li key={d.id} className="text-sm">
              <Link to={`/content/questions/${d.id}`} className="line-clamp-2 font-medium hover:underline">
                {d.stem.en ?? 'Question'}
              </Link>
              <span className="mt-0.5 flex gap-1.5">
                <Badge variant={d.kind === 'exact' ? 'destructive' : 'warning'}>
                  {d.kind === 'exact' ? 'Same text' : `${Math.round(d.similarity * 100)}% similar`}
                </Badge>
                <Badge variant="secondary">{d.status.toLowerCase()}</Badge>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
