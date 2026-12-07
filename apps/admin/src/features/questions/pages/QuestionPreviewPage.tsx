import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { AnswerList } from '../components/AnswerList';
import { ReportsCard } from '../components/ReportsCard';
import { StatusBadge } from '../components/StatusBadge';
import { labelOf, type Question } from '../types';
import { useQuestion } from '../useQuestion';

const NEXT = {
  DRAFT: { action: 'submit-for-review', label: 'Submit for review' },
  REVIEW: { action: 'approve', label: 'Approve' },
  APPROVED: { action: 'publish', label: 'Publish' },
  PUBLISHED: { action: 'unpublish', label: 'Unpublish' },
  RETIRED: null,
} as const;

function details(q: Question): Array<[string, string]> {
  const paper = [
    q.paperCode,
    q.paperQuestionNo ? `Q ${q.paperQuestionNo}` : null,
    q.examDate?.slice(0, 10),
    q.keyStatus ? `${q.keyStatus.toLowerCase()} key` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return [
    ['Subject', labelOf(q.subject?.name)],
    ['Topic', labelOf(q.topic?.name)],
    ['Source', q.source || '—'],
    ['Past paper', paper || '—'],
    ['Created by', q.createdBy?.displayName || q.createdBy?.email || '—'],
    ['Reviewed by', q.reviewedBy?.displayName || q.reviewedBy?.email || '—'],
  ];
}

export function QuestionPreviewPage() {
  const { id = '' } = useParams();
  const { question, transition } = useQuestion(id);
  const [archiving, setArchiving] = useState(false);

  if (question.isPending) return <Skeleton className="h-64 w-full max-w-4xl" />;
  if (question.isError) return <ErrorState error={question.error} onRetry={() => void question.refetch()} />;
  const q = question.data;
  const next = NEXT[q.status];

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Question preview"
        description={`${labelOf(q.exam?.name)} · ${q.difficulty}`}
        actions={
          <>
            <Button asChild variant="ghost">
              <Link to="/content/questions">List</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to={`/content/questions/${q.id}/edit`}>Edit</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to={`/content/questions/${q.id}/review`}>Review</Link>
            </Button>
          </>
        }
      />
      <div className="grid gap-4">
        <ReportsCard questionId={q.id} />
        <Card className="grid gap-4 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={q.status} />
            <Badge variant="outline">{q.type}</Badge>
            <Badge variant="outline">{q.locale}</Badge>
            {q.isPremium ? <Badge variant="warning">Premium</Badge> : null}
          </div>
          <div>
            <h2 className="text-lg font-bold">{labelOf(q.stem)}</h2>
            {q.stem.ml ? (
              <p lang="ml" className="text-sm text-muted-foreground">
                {q.stem.ml}
              </p>
            ) : null}
          </div>
          <AnswerList options={q.options} answerSpec={q.answerSpec} />
          {q.explanation?.en ? (
            <div className="rounded-md bg-muted p-3 text-sm">
              <h3 className="font-bold">Explanation</h3>
              <p>{q.explanation.en}</p>
            </div>
          ) : null}
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            {details(q).map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs font-semibold text-muted-foreground">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap justify-end gap-2">
            {q.status !== 'RETIRED' ? (
              <Button variant="outline" disabled={transition.isPending} onClick={() => setArchiving(true)}>
                Archive
              </Button>
            ) : null}
            {next ? (
              <Button disabled={transition.isPending} onClick={() => transition.mutate(next.action)}>
                {next.label}
              </Button>
            ) : null}
          </div>
        </Card>
      </div>
      <ConfirmDialog
        open={archiving}
        onOpenChange={setArchiving}
        title="Archive this question?"
        description="Learners stop seeing it."
        actionLabel="Archive"
        onConfirm={() => transition.mutate('archive')}
      />
    </div>
  );
}
