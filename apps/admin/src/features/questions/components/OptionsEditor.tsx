import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { QuestionOption } from '../types';

type Props = {
  options: QuestionOption[];
  onChange: (options: QuestionOption[]) => void;
};

export function OptionsEditor({ options, onChange }: Props) {
  function update(index: number, patch: Partial<QuestionOption>) {
    const next = options.map((opt, i) =>
      i === index ? { ...opt, ...patch } : opt,
    );
    onChange(next);
  }

  function markCorrect(index: number) {
    onChange(
      options.map((opt, i) => ({
        ...opt,
        isCorrect: i === index,
      })),
    );
  }

  function addOption() {
    const nextKey = String.fromCharCode(65 + options.length);
    onChange([
      ...options,
      {
        key: nextKey,
        text: { en: '' },
        isCorrect: false,
        sortOrder: options.length + 1,
      },
    ]);
  }

  function removeOption(index: number) {
    if (options.length <= 2) return;
    const next = options
      .filter((_, i) => i !== index)
      .map((opt, i) => ({
        ...opt,
        key: String.fromCharCode(65 + i),
        sortOrder: i + 1,
      }));
    if (!next.some((o) => o.isCorrect) && next[0]) next[0].isCorrect = true;
    onChange(next);
  }

  return (
    <div className="grid gap-2">
      {options.map((option, index) => (
        <div className="flex items-center gap-2" key={`${option.key}-${index}`}>
          <label className="flex w-20 shrink-0 items-center gap-1.5 text-sm">
            <input
              type="radio"
              name="correct-option"
              className="size-4 accent-primary"
              checked={option.isCorrect}
              onChange={() => markCorrect(index)}
            />
            Correct
          </label>
          <Input
            className="w-14 shrink-0"
            aria-label={`Key of option ${index + 1}`}
            value={option.key}
            onChange={(e) => update(index, { key: e.target.value.toUpperCase() })}
            maxLength={4}
          />
          <Input
            aria-label={`Text of option ${option.key}`}
            placeholder="Option text (EN)"
            value={option.text.en}
            onChange={(e) =>
              update(index, { text: { ...option.text, en: e.target.value } })
            }
          />
          <Button variant="ghost" size="sm" onClick={() => removeOption(index)} disabled={options.length <= 2}>
            Remove
          </Button>
        </div>
      ))}
      <Button variant="outline" size="sm" className="justify-self-start" onClick={addOption}>
        Add option
      </Button>
    </div>
  );
}
