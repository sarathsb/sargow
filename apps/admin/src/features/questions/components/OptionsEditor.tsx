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
    <div className="options-editor">
      {options.map((option, index) => (
        <div className="option-row" key={`${option.key}-${index}`}>
          <label className="correct-toggle">
            <input
              type="radio"
              name="correct-option"
              checked={option.isCorrect}
              onChange={() => markCorrect(index)}
            />
            Correct
          </label>
          <input
            className="option-key"
            value={option.key}
            onChange={(e) => update(index, { key: e.target.value.toUpperCase() })}
            maxLength={4}
          />
          <input
            className="option-text"
            placeholder="Option text (EN)"
            value={option.text.en}
            onChange={(e) =>
              update(index, { text: { ...option.text, en: e.target.value } })
            }
          />
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => removeOption(index)}
            disabled={options.length <= 2}
          >
            Remove
          </button>
        </div>
      ))}
      <button type="button" className="btn btn-secondary" onClick={addOption}>
        Add option
      </button>
    </div>
  );
}
