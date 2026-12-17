import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/menus';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/overlays';
import { api } from '@/lib/api';
import { WHAT, type Kind, type Node } from './types';

/** Rename a class, subject or chapter, or change whether learners see it. */
export function EditDialog({ kind, node, onClose }: { kind: Kind; node: Node; onClose: () => void }) {
  const qc = useQueryClient();
  const init = (node.name ?? {}) as Record<string, string>;
  const [name, setName] = useState({ en: init.en ?? '', ml: init.ml ?? '' });
  const [status, setStatus] = useState(node.status);
  const save = useMutation({
    mutationFn: () => {
      const names = Object.fromEntries(Object.entries(name).filter(([, v]) => v.trim()));
      return api(`/admin/taxonomy/${kind}/${node.id}`, { method: 'PATCH', body: JSON.stringify({ name: names, status }) });
    },
    onSuccess: () => {
      toast.success('Saved');
      qc.invalidateQueries({ queryKey: ['admin', 'taxonomy'] });
      onClose();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not save'),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit {WHAT[kind].one}</DialogTitle>
          <DialogDescription>Change the names, or hide it from the app.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="tx-en">Name in English (required)</Label>
            <Input id="tx-en" autoFocus value={name.en} onChange={(e) => setName({ ...name, en: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="tx-ml">Name in Malayalam (optional)</Label>
            <Input id="tx-ml" lang="ml" value={name.ml} onChange={(e) => setName({ ...name, ml: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="tx-status">Shown in the app?</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger id="tx-status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="PUBLISHED">Yes, live</SelectItem>
                <SelectItem value="DRAFT">No, keep as a draft</SelectItem>
                <SelectItem value="ARCHIVED">No, archived</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!name.en.trim() || save.isPending} onClick={() => save.mutate()}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
