import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { AnswerList } from '../components/AnswerList';
import { StatusBadge } from '../components/StatusBadge';
import { labelOf } from '../types';
import { useQuestion } from '../useQuestion';

const CHECKLIST = [
  'Stem is clear and unambiguous',
  'Exactly one correct option for MCQ',
  'Distractors are plausible',
  'Explanation is accurate',
  'Exam / subject / topic tagging is correct',
  'Language and source metadata look right',
];

export function QuestionReviewPage() {
  const { id = '' } = useParams();
  const { question, transition } = useQuestion(id);
  const [checked, setChecked] = useState<string[]>([]);

  if (question.isPending) return <Skeleton className="h-64 w-full" />;
  if (question.isError) return <ErrorState error={question.error} onRetry={() => void question.refetch()} />;
  const q = question.data;

  return (
    <>
      <PageHeader
        title="Review question"
        description="Content must pass review before publish."
        actions={
          <Button asChild variant="outline">
            <Link to={`/content/questions/${q.id}`}>Open preview</Link>
          </Button>
        }
      />
      <div className="grid items-start gap-4 lg:grid-cols-[2fr_1fr]">
        <Card className="grid gap-4 p-4">
          <div className="flex items-center gap-2">
            <StatusBadge status={q.status} />
            <Badge variant="outline">{q.difficulty}</Badge>
          </div>
          <h2 className="text-lg font-bold">{labelOf(q.stem)}</h2>
          <AnswerList options={q.options} answerSpec={q.answerSpec} />
          {q.explanation?.en ? (
            <div className="rounded-md bg-muted p-3 text-sm">
              <h3 className="font-bold">Explanation</h3>
              <p>{q.explanation.en}</p>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No explanation provided.</p>
          )}
        </Card>
        <Card className="grid gap-3 p-4">
          <h2 className="text-lg font-bold">Review checklist</h2>
          {CHECKLIST.map((item) => (
            <label key={item} className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-primary"
                checked={checked.includes(item)}
                onChange={(e) =>
                  setChecked((now) => (e.target.checked ? [...now, item] : now.filter((x) => x !== item)))
                }
              />
              <span>{item}</span>
            </label>
          ))}
          {q.status === 'DRAFT' ? (
            <Button variant="outline" disabled={transition.isPending} onClick={() => transition.mutate('submit-for-review')}>
              Move to review
            </Button>
          ) : null}
          <Button
            disabled={transition.isPending || checked.length < CHECKLIST.length || q.status !== 'REVIEW'}
            onClick={() => transition.mutate('approve')}
          >
            Approve question
          </Button>
          <p className="text-xs text-muted-foreground">
            Approving needs the question approval permission. Publishing is a separate step.
          </p>
        </Card>
      </div>
    </>
  );
}
