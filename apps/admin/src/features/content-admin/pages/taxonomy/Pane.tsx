import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowDownIcon, ArrowUpIcon, EyeIcon, EyeOffIcon, MoreHorizontalIcon, PencilIcon, PlusIcon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/menus';
import { Card, Skeleton } from '@/components/ui/misc';
import { api, ApiError } from '@/lib/api';
import { usePermission } from '@/lib/session';
import { cn, localized } from '@/lib/utils';
import { taxonomy } from '../../../content/api';
import { slugFor } from '../../tree';
import { EditDialog } from './EditDialog';
import type { Kind, Node } from './types';

/** Create under `parent` (a group code, class id or subject id) and put it live. */
async function create(kind: Kind, parent: string, name: string) {
  const names = { en: name };
  for (let attempt = 0; ; attempt++) {
    try {
      let made: { id: string };
      if (kind === 'exams') {
        // A name with no English letters still needs something after the group.
      const base = `${parent}-${slugFor(name, 0)}`;
      const slug = slugFor(base, attempt);
        // The code is shorter than the slug, so it is numbered on its own.
        const code = slugFor(base, attempt, 20).toUpperCase();
        made = await taxonomy.createExam({ slug, code, level: parent, name: names });
      } else if (kind === 'subjects') {
        made = await taxonomy.createSubject({ examId: parent, slug: slugFor(name, attempt), name: names });
      } else {
        made = await taxonomy.createTopic({ subjectId: parent, slug: slugFor(name, attempt), name: names });
      }
      await taxonomy.setStatus(kind, made.id, 'PUBLISHED');
      return made;
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 409) || attempt >= 8) throw e;
    }
  }
}

function QuickAdd({ kind, parent, taken, placeholder, onAdded }: { kind: Kind; parent: string; taken: string[]; placeholder: string; onAdded: (id: string) => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const add = useMutation({
    mutationFn: (v: string) => create(kind, parent, v),
    onSuccess: (made) => {
      setName('');
      toast.success('Added and live in the app');
      qc.invalidateQueries({ queryKey: ['admin', 'taxonomy'] });
      onAdded(made.id);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not add'),
  });
  return (
    <form
      className="flex gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        const next = name.trim();
        if (!next || add.isPending) return;
        const same = (v: string) => v.trim().toLocaleLowerCase() === next.toLocaleLowerCase();
        if (taken.some(same)) toast.error(`${next} is already in this list`);
        else add.mutate(next);
      }}
    >
      <Input aria-label={placeholder} placeholder={placeholder} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
      <Button type="submit" size="sm" disabled={!name.trim() || add.isPending}>
        <PlusIcon /> Add
      </Button>
    </form>
  );
}

export function Pane({
  step,
  title,
  kind,
  items,
  isPending,
  error,
  selected,
  onSelect,
  onAdded = onSelect,
  parent,
  waiting,
  addPlaceholder,
  emptyText,
  canAdd = true,
}: {
  step: number;
  title: string;
  kind: Kind;
  items: Node[] | undefined;
  isPending: boolean;
  error: unknown;
  selected?: string;
  onSelect: (id: string) => void;
  /** After a quick add; defaults to selecting the new item. */
  onAdded?: (id: string) => void;
  /** What a new item goes under; without it the pane waits. */
  parent?: string;
  /** Shown while there is no parent. */
  waiting: string;
  addPlaceholder: string;
  emptyText: string;
  canAdd?: boolean;
}) {
  const qc = useQueryClient();
  const canEdit = usePermission('question.update');
  const canCreate = usePermission('question.create');
  const [editing, setEditing] = useState<Node | null>(null);
  const reload = () => qc.invalidateQueries({ queryKey: ['admin', 'taxonomy'] });
  const failed = (e: unknown) => toast.error(e instanceof Error ? e.message : 'Could not change');
  const toggle = useMutation({
    mutationFn: (n: Node) => taxonomy.setStatus(kind, n.id, n.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED'),
    onSuccess: reload,
    onError: failed,
  });
  const order = useMutation({
    mutationFn: (ids: string[]) => api('/admin/taxonomy/order', { method: 'PUT', body: JSON.stringify({ level: kind, ids }) }, { skipOrgHeader: true }),
    onSuccess: reload,
    onError: failed,
  });
  const move = (at: number, d: -1 | 1) => {
    const ids = (items ?? []).map((x) => x.id);
    [ids[at], ids[at + d]] = [ids[at + d], ids[at]];
    order.mutate(ids);
  };
  const meta = (n: Node) => {
    const c = n._count ?? {};
    const some = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
    if (kind === 'exams') return some(c.subjects ?? 0, 'subject');
    if (kind === 'subjects') return some(c.topics ?? 0, 'chapter');
    return c.studyMaterials ? some(c.studyMaterials, 'file') : 'No files yet. Click to add one.';
  };
  const hint = (text: string) => <p className="p-4 text-center text-sm text-muted-foreground">{text}</p>;

  return (
    <Card className="flex min-h-0 flex-col overflow-hidden" role="region" aria-label={title}>
      <div className="space-y-2 border-b p-3">
        <h2 className="flex items-center gap-2 text-sm font-bold">
          <span className="grid size-5 place-items-center rounded-full bg-primary text-[11px] text-primary-foreground">{step}</span>
          <span className="truncate">{title}</span>
        </h2>
        {parent && canCreate && canAdd ? <QuickAdd key={parent} kind={kind} parent={parent} taken={(items ?? []).map((n) => localized(n.name))} placeholder={addPlaceholder} onAdded={onAdded} /> : null}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!parent ? (
          hint(waiting)
        ) : error ? (
          <ErrorState error={error} />
        ) : isPending ? (
          <div className="space-y-2 p-3">
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
          </div>
        ) : !items?.length ? (
          hint(emptyText)
        ) : (
          <ul>
            {items.map((n, i) => {
              const name = localized(n.name) || 'Untitled';
              const live = n.status === 'PUBLISHED';
              return (
                <li key={n.id} className={cn('flex items-center gap-1 border-b pr-2 last:border-b-0', selected === n.id && 'bg-sidebar-active')}>
                  <button
                    type="button"
                    aria-current={selected === n.id ? 'true' : undefined}
                    className="min-w-0 flex-1 px-3 py-2 text-left outline-none focus-visible:outline-2 focus-visible:outline-ring"
                    onClick={() => onSelect(n.id)}
                  >
                    <span className="block text-sm font-semibold break-words">{name}</span>
                    <span className="block text-[11px] text-muted-foreground">{meta(n)}</span>
                  </button>
                  {canEdit ? (
                    <>
                      <Button
                        variant={live ? 'secondary' : 'outline'}
                        size="sm"
                        disabled={toggle.isPending}
                        title={live ? 'Learners can see this. Click to hide it.' : 'Learners cannot see this yet. Click to show it.'}
                        aria-label={`${live ? 'Hide' : 'Show'} ${name} in the app`}
                        onClick={() => toggle.mutate(n)}
                      >
                        {live ? <EyeIcon /> : <EyeOffIcon />} {live ? 'Live' : 'Draft'}
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label={`More for ${name}`}>
                            <MoreHorizontalIcon />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => setEditing(n)}>
                            <PencilIcon /> Rename
                          </DropdownMenuItem>
                          <DropdownMenuItem disabled={i === 0} onSelect={() => move(i, -1)}>
                            <ArrowUpIcon /> Move up
                          </DropdownMenuItem>
                          <DropdownMenuItem disabled={i === items.length - 1} onSelect={() => move(i, 1)}>
                            <ArrowDownIcon /> Move down
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {editing ? <EditDialog kind={kind} node={editing} onClose={() => setEditing(null)} /> : null}
    </Card>
  );
}
