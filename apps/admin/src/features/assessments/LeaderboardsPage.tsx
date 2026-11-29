import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { EyeIcon, EyeOffIcon, PencilIcon, RefreshCwIcon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { PermissionGate } from '@/components/common/PermissionGate';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/menus';
import { Card, Skeleton } from '@/components/ui/misc';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/overlays';
import { Segmented } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api, toQuery } from '@/lib/api';
import { formatDateTime, localized } from '@/lib/utils';
import { taxonomy } from '../content/api';

type Period = 'daily' | 'weekly' | 'monthly' | 'all_time';
type U = { id: string; displayName: string | null; email: string | null; leaderboardHidden?: boolean };
type Board = { period: Period; periodKey: string; computedAt: string | null; entries: Array<{ rank: number; score: number; metadata: { attempts?: number } | null; user: U }>; hidden: U[] };
const opts = { skipOrgHeader: true } as const;
const ALL = '__all';

/** Public leaderboards: check, recompute, hide a learner or replace an offensive name. */
export function LeaderboardsPage() {
  const qc = useQueryClient();
  const [period, setPeriod] = useState<Period>('weekly');
  const [examId, setExamId] = useState<string>();
  const [rename, setRename] = useState<U | null>(null);
  const [name, setName] = useState('');
  const exams = useQuery({ queryKey: ['admin', 'taxonomy', 'exams'], queryFn: taxonomy.exams, staleTime: 300_000 });
  const key = ['admin', 'leaderboards', period, examId];
  const board = useQuery({ queryKey: key, queryFn: () => api<Board>(`/admin/leaderboards${toQuery({ period, examId })}`, {}, opts) });
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'leaderboards'] });
  const recompute = useMutation({
    mutationFn: () => api<{ count: number }>('/admin/leaderboards/recompute', { method: 'POST', body: JSON.stringify({ period, examId }) }, opts),
    onSuccess: (r) => { toast.success(`Recomputed: ${r.count} learners ranked`); refresh(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not recompute'),
  });
  const moderate = useMutation({
    mutationFn: (v: { userId: string; hidden?: boolean; displayName?: string }) =>
      api(`/admin/leaderboards/users/${v.userId}`, { method: 'PATCH', body: JSON.stringify({ hidden: v.hidden, displayName: v.displayName }) }, opts),
    onSuccess: (_d, v) => { toast.success(v.hidden === undefined ? 'Name updated' : v.hidden ? 'Hidden from leaderboards' : 'Shown on leaderboards again'); refresh(); setRename(null); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not update'),
  });

  return (
    <PermissionGate permission="leaderboard.manage" page>
      <PageHeader
        title="Leaderboards"
        description="Ranks come from submitted quiz and mock scores. Hidden learners are left out; names show as learners set them."
        actions={
          <Button variant="outline" size="sm" disabled={recompute.isPending} onClick={() => recompute.mutate()}>
            <RefreshCwIcon className={recompute.isPending ? 'animate-spin' : ''} /> Recompute now
          </Button>
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented label="Period" value={period} onChange={setPeriod} options={[{ value: 'daily', label: 'Today' }, { value: 'weekly', label: 'This week' }, { value: 'monthly', label: 'This month' }, { value: 'all_time', label: 'All time' }]} />
        <Select value={examId ?? ALL} onValueChange={(v) => setExamId(v === ALL ? undefined : v)}>
          <SelectTrigger className="h-8 w-48" aria-label="Exam"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All exams</SelectItem>
            {(exams.data ?? []).map((e) => <SelectItem key={e.id} value={e.id}>{localized(e.name)}</SelectItem>)}
          </SelectContent>
        </Select>
        {board.data?.computedAt ? <span className="text-xs text-muted-foreground">Updated {formatDateTime(board.data.computedAt)}</span> : null}
      </div>
      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <Card className="overflow-hidden">
          {board.isError ? (
            <ErrorState error={board.error} onRetry={() => board.refetch()} />
          ) : board.isPending ? (
            <Skeleton className="m-3 h-64" />
          ) : !board.data.entries.length ? (
            <EmptyState title="No ranks for this period yet" description="Ranks appear after learners submit quizzes or mock tests. Recompute if you expect some." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16">Rank</TableHead>
                  <TableHead>Learner</TableHead>
                  <TableHead className="text-right">Score</TableHead>
                  <TableHead className="text-right">Attempts</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {board.data.entries.map((e) => (
                  <TableRow key={e.user.id}>
                    <TableCell className="font-bold tabular">{e.rank}</TableCell>
                    <TableCell>
                      <span className="font-semibold">{e.user.displayName || 'No name'}</span>
                      <span className="block text-xs text-muted-foreground">{e.user.email}</span>
                    </TableCell>
                    <TableCell className="text-right tabular">{e.score.toLocaleString('en-IN')}</TableCell>
                    <TableCell className="text-right tabular">{e.metadata?.attempts ?? '—'}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon-sm" aria-label={`Rename ${e.user.displayName ?? ''}`} onClick={() => { setRename(e.user); setName(e.user.displayName ?? ''); }}><PencilIcon /></Button>
                      <Button variant="ghost" size="icon-sm" aria-label={`Hide ${e.user.displayName ?? ''}`} disabled={moderate.isPending} onClick={() => moderate.mutate({ userId: e.user.id, hidden: true })}><EyeOffIcon /></Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
        <Card className="content-start p-4">
          <p className="mb-2 font-semibold">Hidden learners</p>
          {!board.data?.hidden.length ? (
            <p className="text-sm text-muted-foreground">Nobody is hidden.</p>
          ) : (
            <ul className="divide-y">
              {board.data.hidden.map((u) => (
                <li key={u.id} className="flex items-center gap-2 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">{u.displayName || u.email}</span>
                  <Button variant="ghost" size="sm" disabled={moderate.isPending} onClick={() => moderate.mutate({ userId: u.id, hidden: false })}><EyeIcon /> Show</Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <Dialog open={Boolean(rename)} onOpenChange={(o) => !o && setRename(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Change display name</DialogTitle></DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="lb-name">Name shown on leaderboards</Label>
            <Input id="lb-name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
            <p className="text-xs text-muted-foreground">Use for offensive names. The change is kept in the audit log.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRename(null)}>Cancel</Button>
            <Button disabled={!name.trim() || moderate.isPending} onClick={() => rename && moderate.mutate({ userId: rename.id, displayName: name.trim() })}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PermissionGate>
  );
}
