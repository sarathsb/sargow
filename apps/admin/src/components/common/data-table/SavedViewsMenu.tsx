import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { VisibilityState } from '@tanstack/react-table';
import { BookmarkIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/menus';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/overlays';
import { api } from '@/lib/api';

type ViewState = { query: string; columns: VisibilityState };
type SavedView = { id: string; name: string; state: ViewState };

const opts = { skipOrgHeader: true } as const;

/** Save and re-open a table's filters, sort, page size and visible columns (per staff member). */
export function SavedViewsMenu({
  tableKey,
  columnVisibility,
  onColumnVisibility,
}: {
  tableKey: string;
  columnVisibility: VisibilityState;
  onColumnVisibility: (v: VisibilityState) => void;
}) {
  const qc = useQueryClient();
  const [sp, setSp] = useSearchParams();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const key = ['admin', 'saved-views', tableKey];

  const views = useQuery({
    queryKey: key,
    queryFn: () => api<SavedView[]>(`/admin/saved-views?tableKey=${tableKey}`, {}, opts),
  });
  const save = useMutation({
    mutationFn: (n: string) => {
      const query = new URLSearchParams(sp);
      query.delete('page');
      return api<SavedView>(
        '/admin/saved-views',
        {
          method: 'POST',
          body: JSON.stringify({ tableKey, name: n, state: { query: query.toString(), columns: columnVisibility } }),
        },
        opts,
      );
    },
    onSuccess: (v) => {
      qc.setQueryData<SavedView[]>(key, (p) => [...(p ?? []), v].sort((a, b) => a.name.localeCompare(b.name)));
      toast.success(`Saved view “${v.name}”`);
      setNaming(false);
      setName('');
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not save the view'),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/admin/saved-views/${id}`, { method: 'DELETE' }, opts),
    onSuccess: (_d, id) => qc.setQueryData<SavedView[]>(key, (p) => (p ?? []).filter((v) => v.id !== id)),
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not delete the view'),
  });

  const current = new URLSearchParams(sp);
  current.delete('page');
  const activeId = views.data?.find((v) => v.state.query === current.toString())?.id;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm">
            <BookmarkIcon /> Views
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel>Saved views</DropdownMenuLabel>
          {views.data?.length ? (
            views.data.map((v) => (
              <DropdownMenuItem
                key={v.id}
                onSelect={() => {
                  setSp(new URLSearchParams(v.state.query), { replace: true });
                  onColumnVisibility(v.state.columns ?? {});
                }}
                className={activeId === v.id ? 'font-semibold' : undefined}
              >
                <span className="flex-1 truncate">{v.name}</span>
                <button
                  type="button"
                  aria-label={`Delete view ${v.name}`}
                  className="rounded p-0.5 opacity-60 hover:opacity-100"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    remove.mutate(v.id);
                  }}
                >
                  <Trash2Icon />
                </button>
              </DropdownMenuItem>
            ))
          ) : (
            <p className="px-2 py-1.5 text-xs text-muted-foreground">
              {views.isError ? "Couldn't load views." : 'None yet. Set filters, then save them here.'}
            </p>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setNaming(true)}>
            <PlusIcon /> Save current view…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={naming} onOpenChange={setNaming}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Save view</DialogTitle>
          </DialogHeader>
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) save.mutate(name.trim());
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor="view-name">Name</Label>
              <Input
                id="view-name"
                autoFocus
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Paid Malayalam learners"
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setNaming(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!name.trim() || save.isPending}>
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
