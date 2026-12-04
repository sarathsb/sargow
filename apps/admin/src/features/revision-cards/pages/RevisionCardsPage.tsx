import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { EyeIcon, EyeOffIcon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { localized } from '@/lib/utils';
import { TaxonomyPicker, type TaxonomyValue } from '../../content-admin/TaxonomyPicker';
import { addCards, deleteCard, listCards, publishCard, type Card, type CardKind } from '../api';
import { parseCards } from '../parseCards';

const KINDS = [
  ['FLASH', 'Flashcards'],
  ['ANSWER', 'Answer writing'],
  ['VIVA', 'Viva questions'],
] as const;

export function RevisionCardsPage() {
  const client = useQueryClient();
  const [where, setWhere] = useState<TaxonomyValue>({ examId: '', subjectId: '', topicId: '' });
  const [kind, setKind] = useState<CardKind>('FLASH');
  const [text, setText] = useState('');
  const [published, setPublished] = useState(false);
  const [removing, setRemoving] = useState<Card | null>(null);

  const key = ['admin', 'revision-cards', where.topicId, kind];
  const list = useQuery({ queryKey: key, queryFn: () => listCards(where.topicId, kind), enabled: Boolean(where.topicId) });
  const { cards, badLines } = parseCards(text, kind === 'ANSWER');

  const done = (message: string) => {
    toast.success(message);
    void client.invalidateQueries({ queryKey: ['admin', 'revision-cards'] });
  };
  const fail = (e: Error) => toast.error(e.message);
  const add = useMutation({
    mutationFn: () => addCards({ topicId: where.topicId, kind, published, cards }),
    onSuccess: (r) => {
      setText('');
      done(`${r.added} cards added`);
    },
    onError: fail,
  });
  const publish = useMutation({ mutationFn: (c: Card) => publishCard(c.id, c.status !== 'PUBLISHED'), onSuccess: () => done('Saved'), onError: fail });
  const remove = useMutation({ mutationFn: deleteCard, onSuccess: () => done('Card removed'), onError: fail });

  return (
    <div className="max-w-4xl space-y-4">
      <PageHeader title="Revision cards" description="Flashcards, exam answers to practise and viva questions for a chapter." />
      <section className="space-y-3 rounded-xl border p-4">
        <TaxonomyPicker value={where} onChange={setWhere} />
        <select className="h-9 rounded-md border bg-background px-2 text-sm" aria-label="Card type" value={kind} onChange={(e) => setKind(e.target.value as CardKind)}>
          {KINDS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <textarea
          className="w-full rounded-md border bg-background p-2 text-sm"
          aria-label="Cards, one per line"
          rows={8}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={kind === 'ANSWER' ? '3 | question | model answer | ചോദ്യം | ഉത്തരം' : 'question | answer | ചോദ്യം | ഉത്തരം'}
        />
        <p className="text-xs text-muted-foreground">
          One card per line. Malayalam is optional. {cards.length} ready.
          {badLines.length ? <span className="text-destructive"> Fix line {badLines.join(', ')}.</span> : null}
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} /> Show to learners
          </label>
          <Button disabled={!where.topicId || !cards.length || cards.length > 200 || badLines.length > 0 || add.isPending} onClick={() => add.mutate()}>
            Add cards
          </Button>
        </div>
      </section>
      {list.isError ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> : null}
      <ul className="divide-y rounded-xl border">
        {(list.data ?? []).map((c) => (
          <li key={c.id} className="flex items-start gap-3 p-3 text-sm">
            <span className="grow">
              <span className="font-semibold">{localized(c.front)}</span>
              <span className="block whitespace-pre-line text-muted-foreground">{localized(c.back)}</span>
              <span className="text-xs text-muted-foreground">
                {c.marks ? `${c.marks} marks · ` : ''}{c.status === 'PUBLISHED' ? 'Shown' : 'Hidden'}
              </span>
            </span>
            <Button variant="ghost" size="sm" aria-label={`${c.status === 'PUBLISHED' ? 'Hide' : 'Show'} ${localized(c.front)}`} onClick={() => publish.mutate(c)}>
              {c.status === 'PUBLISHED' ? <EyeOffIcon className="size-4" /> : <EyeIcon className="size-4" />}
            </Button>
            <Button variant="ghost" size="sm" aria-label={`Remove ${localized(c.front)}`} onClick={() => setRemoving(c)}><Trash2Icon className="size-4" /></Button>
          </li>
        ))}
        {!where.topicId ? <li className="p-4 text-sm text-muted-foreground">Choose a chapter to see its cards.</li> : null}
        {list.data && !list.data.length ? <li className="p-4 text-sm text-muted-foreground">No cards yet.</li> : null}
      </ul>
      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Remove this card?"
        description="Learners will no longer see it."
        actionLabel="Remove"
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </div>
  );
}
