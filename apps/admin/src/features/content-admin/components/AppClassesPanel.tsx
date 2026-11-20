import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PlusIcon } from 'lucide-react';
import { toast } from 'sonner';
import { ErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Card, Skeleton } from '@/components/ui/misc';
import { api } from '@/lib/api';
import { usePermission } from '@/lib/session';
import { cn } from '@/lib/utils';

type AppClass = {
  slug: string;
  medium: 'en' | 'ml' | null;
  name: { en: string; ml: string };
  examId: string | null;
  status: string | null;
  subjects: number;
};
type AppLevel = { code: string; en: string; classes: AppClass[] };

const appClassesKey = ['admin', 'taxonomy', 'catalog'];

function state(c: AppClass) {
  if (!c.examId) return { label: 'Missing', tone: 'border-dashed text-muted-foreground' };
  if (c.status === 'PUBLISHED' && c.subjects > 0) return { label: 'Live', tone: 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' };
  if (c.status === 'PUBLISHED') return { label: 'No subjects', tone: 'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300' };
  return { label: c.status === 'DRAFT' ? 'Draft' : (c.status ?? ''), tone: 'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300' };
}

/**
 * Every class the learner app shows (LKG to PG and skills) and whether it is
 * ready: an exam with the app's slug, published, with subjects. Missing ones
 * can be created here as drafts; click a created class to edit its subjects.
 */
export function AppClassesPanel({ onOpen }: { onOpen: (examId: string) => void }) {
  const qc = useQueryClient();
  const canCreate = usePermission('question.create');
  const q = useQuery({ queryKey: appClassesKey, queryFn: () => api<AppLevel[]>('/admin/taxonomy/catalog') });
  const create = useMutation({
    mutationFn: (slugs: string[]) => api<{ created: number }>('/admin/taxonomy/catalog', { method: 'POST', body: JSON.stringify({ slugs }) }),
    onSuccess: (r) => {
      toast.success(`${r.created} classes created as drafts. Add subjects and chapters, then publish.`);
      qc.invalidateQueries({ queryKey: appClassesKey });
      qc.invalidateQueries({ queryKey: ['admin', 'taxonomy', 'exams'] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not create'),
  });

  if (q.isPending) return <Skeleton className="mb-4 h-40" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const all = q.data.flatMap((l) => l.classes);
  const missing = all.filter((c) => !c.examId).map((c) => c.slug);
  const live = all.filter((c) => state(c).label === 'Live').length;

  return (
    <Card className="mb-4 grid gap-3 p-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <p className="font-semibold">App classes</p>
          <p className="text-sm text-muted-foreground">
            {live} of {all.length} classes are live in the app. A class shows up once it is published and has subjects.
          </p>
        </div>
        {canCreate && missing.length ? (
          <Button size="sm" disabled={create.isPending} onClick={() => create.mutate(missing)}>
            <PlusIcon /> Create all {missing.length} missing
          </Button>
        ) : null}
      </div>
      <div className="grid gap-3">
        {q.data.map((lvl) => {
          const lvlMissing = lvl.classes.filter((c) => !c.examId).map((c) => c.slug);
          return (
            <div key={lvl.code} className="grid gap-1.5">
              <div className="flex items-center gap-2 text-sm">
                <span className="font-semibold">{lvl.en}</span>
                {canCreate && lvlMissing.length ? (
                  <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" disabled={create.isPending} onClick={() => create.mutate(lvlMissing)}>
                    Create {lvlMissing.length} missing
                  </Button>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {lvl.classes.map((c) => {
                  const s = state(c);
                  return (
                    <button
                      key={c.slug}
                      type="button"
                      disabled={!c.examId}
                      title={`${c.slug} · ${s.label}${c.examId ? ' · click to edit subjects' : ''}`}
                      onClick={() => c.examId && onOpen(c.examId)}
                      className={cn('rounded-md border px-2 py-1 text-xs font-medium', s.tone, c.examId && 'hover:ring-2 hover:ring-ring/40')}
                    >
                      {c.name.en.replace(' (English medium)', ' · EN').replace(' (Malayalam medium)', ' · ML')}
                      <span className="ml-1 opacity-70">{s.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
