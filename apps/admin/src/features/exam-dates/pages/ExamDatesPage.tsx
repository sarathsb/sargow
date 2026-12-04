import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PencilIcon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { localized } from '@/lib/utils';
import { taxonomy } from '../../content/api';
import { deleteNotice, listNotices, saveNotice, type Notice, type NoticeInput } from '../api';

const KINDS = [
  ['APPLY_LAST', 'Last date to apply'],
  ['SCHOLARSHIP', 'Scholarship last date'],
  ['FEE_LAST', 'Fee last date'],
  ['EXAM', 'Exam day'],
  ['RESULT', 'Result day'],
] as const;

const BLANK: NoticeInput = { examId: null, kind: 'APPLY_LAST', title: { en: '', ml: '' }, date: '', sourceUrl: null, published: false };
const key = ['admin', 'exam-notices'];
const select = 'h-9 rounded-md border bg-background px-2 text-sm';

export function ExamDatesPage() {
  const client = useQueryClient();
  const list = useQuery({ queryKey: key, queryFn: listNotices });
  const exams = useQuery({ queryKey: ['admin', 'taxonomy', 'exams'], queryFn: taxonomy.exams, staleTime: 300_000 });
  const [removing, setRemoving] = useState<Notice | null>(null);
  const [form, setForm] = useState<NoticeInput>(BLANK);
  const [editing, setEditing] = useState<string | null>(null);

  const done = (message: string) => {
    toast.success(message);
    void client.invalidateQueries({ queryKey: key });
  };
  const save = useMutation({
    mutationFn: () => saveNotice(editing, form),
    onSuccess: () => {
      setForm(BLANK);
      setEditing(null);
      done('Date saved');
    },
    onError: (e) => toast.error(e.message),
  });
  const remove = useMutation({ mutationFn: deleteNotice, onSuccess: () => done('Date removed'), onError: (e) => toast.error(e.message) });

  const edit = (n: Notice) => {
    setEditing(n.id);
    setForm({
      examId: n.examId,
      kind: n.kind,
      title: { en: n.title.en ?? '', ml: n.title.ml ?? '' },
      date: n.date.slice(0, 10),
      sourceUrl: n.sourceUrl,
      published: n.status === 'PUBLISHED',
    });
  };
  const valid = form.title.en.trim() !== '' && form.date !== '';

  return (
    <div className="max-w-4xl space-y-4">
      <PageHeader title="Exam dates" description="Type dates from the official notice. Learners can ask to be reminded 3 days and 1 day before." />
      <section className="grid gap-3 rounded-xl border p-4 sm:grid-cols-2">
        <Input aria-label="Title, English" placeholder="LDC 2027: last date to apply" maxLength={300} value={form.title.en} onChange={(e) => setForm({ ...form, title: { ...form.title, en: e.target.value } })} />
        <Input aria-label="Title, Malayalam" placeholder="മലയാളം" lang="ml" maxLength={300} value={form.title.ml} onChange={(e) => setForm({ ...form, title: { ...form.title, ml: e.target.value } })} />
        <select className={select} aria-label="What happens" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as Notice['kind'] })}>
          {KINDS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <Input aria-label="Date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
        <select className={select} aria-label="Exam" value={form.examId ?? ''} onChange={(e) => setForm({ ...form, examId: e.target.value || null })}>
          <option value="">All exams</option>
          {(exams.data ?? []).map((x) => <option key={x.id} value={x.id}>{localized(x.name)}</option>)}
        </select>
        <Input aria-label="Official notice link" placeholder="https://… official notice" value={form.sourceUrl ?? ''} onChange={(e) => setForm({ ...form, sourceUrl: e.target.value.trim() || null })} />
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={form.published} onChange={(e) => setForm({ ...form, published: e.target.checked })} /> Show to learners
        </label>
        <div className="flex justify-end gap-2">
          {editing ? <Button variant="outline" onClick={() => { setEditing(null); setForm(BLANK); }}>Cancel</Button> : null}
          <Button disabled={!valid || save.isPending} onClick={() => save.mutate()}>{editing ? 'Save changes' : 'Add date'}</Button>
        </div>
      </section>
      {list.isError ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> : null}
      <ul className="divide-y rounded-xl border">
        {(list.data ?? []).map((n) => (
          <li key={n.id} className="flex items-center gap-3 p-3 text-sm">
            <span className="w-24 shrink-0 font-semibold">{n.date.slice(0, 10)}</span>
            <span className="grow">
              {localized(n.title)}
              <span className="block text-xs text-muted-foreground">
                {KINDS.find(([k]) => k === n.kind)?.[1]} · {n.exam ? localized(n.exam.name) : 'All exams'} · {n.status === 'PUBLISHED' ? 'Shown' : 'Hidden'}
              </span>
            </span>
            <Button variant="ghost" size="sm" aria-label={`Edit ${localized(n.title)}`} onClick={() => edit(n)}><PencilIcon className="size-4" /></Button>
            <Button variant="ghost" size="sm" aria-label={`Remove ${localized(n.title)}`} onClick={() => setRemoving(n)}><Trash2Icon className="size-4" /></Button>
          </li>
        ))}
        {list.data && !list.data.length ? <li className="p-4 text-sm text-muted-foreground">No dates yet.</li> : null}
      </ul>
      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Remove this date?"
        description="Learners will no longer see it or be reminded."
        actionLabel="Remove"
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </div>
  );
}
