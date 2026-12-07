import { Badge } from '@/components/ui/misc';
import { cn } from '@/lib/utils';
import { labelOf, type Question } from '../types';

export function AnswerList({
  options,
  answerSpec,
}: {
  options: Question['options'];
  answerSpec?: Question['answerSpec'];
}) {
  if (answerSpec && 'value' in answerSpec) {
    return (
      <p className="rounded-md border border-success bg-success-soft px-3 py-2 text-sm">
        Answer: <strong className="tabular-nums">{answerSpec.value}</strong>
        {answerSpec.unit ? ` ${answerSpec.unit}` : ''}
        {answerSpec.tolerance ? ` (± ${answerSpec.tolerance})` : ' (exact)'}
      </p>
    );
  }
  if (answerSpec && 'model' in answerSpec) {
    return (
      <div className="grid gap-3 text-sm">
        <div className="rounded-md border border-success bg-success-soft px-3 py-2">
          <p className="mb-1 text-xs font-semibold text-muted-foreground">Model answer</p>
          <p className="whitespace-pre-line">{labelOf(answerSpec.model)}</p>
        </div>
        <div>
          <p className="mb-1 text-xs font-semibold text-muted-foreground">Marking points</p>
          <ol className="grid list-decimal gap-1 pl-5">
            {answerSpec.points.map((p, i) => (
              <li key={i}>{labelOf(p)}</li>
            ))}
          </ol>
        </div>
      </div>
    );
  }
  if (answerSpec && 'accepted' in answerSpec) {
    return (
      <div className="grid gap-2">
        <p className="text-sm text-muted-foreground">Accepted answers</p>
        <div className="flex flex-wrap gap-2">
          {answerSpec.accepted.map((a) => (
            <Badge key={a} variant="success">{a}</Badge>
          ))}
        </div>
      </div>
    );
  }
  return (
    <ul className="grid gap-2">
      {options.map((option) => (
        <li
          key={option.key}
          className={cn(
            'flex items-start justify-between gap-3 rounded-md border px-3 py-2 text-sm',
            option.isCorrect && 'border-success bg-success-soft',
          )}
        >
          <span>
            <strong>{option.key}.</strong> {labelOf(option.text)}
          </span>
          {option.isCorrect ? <Badge variant="success">Correct</Badge> : null}
        </li>
      ))}
    </ul>
  );
}
