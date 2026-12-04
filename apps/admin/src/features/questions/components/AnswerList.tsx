import { Badge } from '@/components/ui/misc';
import { cn } from '@/lib/utils';
import { labelOf, type Question } from '../types';

export function AnswerList({ options }: { options: Question['options'] }) {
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
