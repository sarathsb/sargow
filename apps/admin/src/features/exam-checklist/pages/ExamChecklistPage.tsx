import { PlusIcon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useExamChecklist, useSaveExamChecklist, type ChecklistSection, type ChecklistText } from '../api';

const blank = (): ChecklistText => ({ en: '', ml: '' });
const complete = (t: ChecklistText) => t.en.trim() !== '' && t.ml.trim() !== '';

function TextPair({
  label,
  value,
  onChange,
  onRemove,
}: {
  label: string;
  value: ChecklistText;
  onChange: (v: ChecklistText) => void;
  onRemove: () => void;
}) {
  return (
    <div className="flex gap-2">
      <Input aria-label={`${label}, English`} placeholder="English" maxLength={200} value={value.en} onChange={(e) => onChange({ ...value, en: e.target.value })} />
      <Input aria-label={`${label}, Malayalam`} placeholder="മലയാളം" lang="ml" maxLength={200} value={value.ml} onChange={(e) => onChange({ ...value, ml: e.target.value })} />
      <Button variant="ghost" size="sm" aria-label={`Remove ${label}`} onClick={onRemove}>
        <Trash2Icon className="size-4" />
      </Button>
    </div>
  );
}

function Editor({ initial, custom }: { initial: ChecklistSection[]; custom: boolean }) {
  const [sections, setSections] = useState(initial);
  const save = useSaveExamChecklist();
  const valid =
    sections.length > 0 && sections.every((s) => complete(s.title) && s.items.length > 0 && s.items.every(complete));

  const patch = (i: number, next: Partial<ChecklistSection>) =>
    setSections(sections.map((s, n) => (n === i ? { ...s, ...next } : s)));

  const submit = (value: ChecklistSection[] | null) =>
    save.mutate(value, {
      onSuccess: () => {
        if (!value) setSections([]);
        toast.success(value ? 'Checklist saved' : 'Back to the built-in checklist');
      },
      onError: (e) => toast.error(e.message),
    });

  return (
    <div className="max-w-4xl space-y-4">
      {sections.map((section, i) => (
        <section key={i} className="space-y-2 rounded-xl border p-4">
          <p className="text-sm font-semibold">Section {i + 1} heading</p>
          <TextPair
            label={`section ${i + 1}`}
            value={section.title}
            onChange={(title) => patch(i, { title })}
            onRemove={() => setSections(sections.filter((_, n) => n !== i))}
          />
          <p className="pt-2 text-sm font-semibold">Items</p>
          {section.items.map((item, j) => (
            <TextPair
              key={j}
              label={`item ${j + 1} of section ${i + 1}`}
              value={item}
              onChange={(v) => patch(i, { items: section.items.map((x, n) => (n === j ? v : x)) })}
              onRemove={() => patch(i, { items: section.items.filter((_, n) => n !== j) })}
            />
          ))}
          <Button variant="outline" size="sm" disabled={section.items.length >= 20} onClick={() => patch(i, { items: [...section.items, blank()] })}>
            <PlusIcon className="size-4" /> Add item
          </Button>
        </section>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={sections.length >= 6} onClick={() => setSections([...sections, { title: blank(), items: [blank()] }])}>
          <PlusIcon className="size-4" /> Add section
        </Button>
        <Button disabled={!valid || save.isPending} onClick={() => submit(sections)}>
          Save
        </Button>
        {custom ? (
          <Button variant="ghost" disabled={save.isPending} onClick={() => submit(null)}>
            Use the built-in list
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export function ExamChecklistPage() {
  const checklist = useExamChecklist();
  return (
    <>
      <PageHeader
        title="Exam-day checklist"
        description="Shown to learners with a study plan before an exam. Every line needs English and Malayalam. While this page is empty, the app shows its built-in list."
      />
      {checklist.isError ? (
        <ErrorState error={checklist.error} onRetry={() => checklist.refetch()} />
      ) : checklist.data ? (
        <Editor initial={checklist.data.sections ?? []} custom={checklist.data.sections !== null} />
      ) : (
        <p className="text-sm text-muted-foreground">Loading…</p>
      )}
    </>
  );
}
