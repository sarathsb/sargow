import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { XIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Card, Skeleton } from '@/components/ui/misc';
import { getActiveOrganizationId } from '@/lib/api';
import { createTimetableSlot, deleteTimetableSlot, listTimetable, type TimetableSlot } from '../../ops/api';
import { ExportButton } from '../../ops/ExportButton';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function TimetablePage() {
  const client = useQueryClient();
  const key = ['institute', getActiveOrganizationId(), 'timetable'];
  const slots = useQuery({ queryKey: key, queryFn: listTimetable });
  const [form, setForm] = useState({ dayOfWeek: 1, startTime: '09:00', endTime: '10:00', title: '' });
  const [removing, setRemoving] = useState<TimetableSlot | null>(null);
  const refresh = () => client.invalidateQueries({ queryKey: key });
  const onError = (e: Error) => toast.error(e.message);
  const add = useMutation({
    mutationFn: () => createTimetableSlot({ ...form, title: form.title.trim() }),
    onSuccess: () => {
      setForm((f) => ({ ...f, title: '' }));
      void refresh();
    },
    onError,
  });
  const remove = useMutation({ mutationFn: deleteTimetableSlot, onSuccess: refresh, onError });

  return (
    <>
      <PageHeader
        title="Weekly timetable"
        description="Class schedule shared with students and parents."
        actions={<ExportButton type="students" label="Export students CSV" />}
      />
      <div className="grid gap-4">
        <Card className="p-4">
          <form
            className="grid items-end gap-3 sm:grid-cols-[1fr_auto_auto_2fr_auto]"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              add.mutate();
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor="slot-day">Day</Label>
              <select
                id="slot-day"
                className="h-9 rounded-md border border-input bg-card px-3 text-sm"
                value={form.dayOfWeek}
                onChange={(e) => setForm({ ...form, dayOfWeek: Number(e.target.value) })}
              >
                {DAYS.map((day, i) => (
                  <option key={day} value={i}>
                    {day}
                  </option>
                ))}
              </select>
            </div>
            {(['startTime', 'endTime'] as const).map((field) => (
              <div key={field} className="grid gap-1.5">
                <Label htmlFor={`slot-${field}`}>{field === 'startTime' ? 'Starts' : 'Ends'}</Label>
                <Input
                  id={`slot-${field}`}
                  type="time"
                  required
                  value={form[field]}
                  onChange={(e) => setForm({ ...form, [field]: e.target.value })}
                />
              </div>
            ))}
            <div className="grid gap-1.5">
              <Label htmlFor="slot-title">Class title</Label>
              <Input id="slot-title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </div>
            <Button type="submit" disabled={add.isPending || !form.title.trim()}>
              Add slot
            </Button>
          </form>
        </Card>
        {slots.isPending ? (
          <Skeleton className="h-48 w-full" />
        ) : slots.isError ? (
          <ErrorState error={slots.error} onRetry={() => void slots.refetch()} />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {DAYS.map((day, i) => {
              const list = slots.data.filter((s) => s.dayOfWeek === i);
              return (
                <Card key={day} className="p-3">
                  <h2 className="font-bold">{day}</h2>
                  {!list.length ? <p className="text-sm text-muted-foreground">No classes</p> : null}
                  <ul className="mt-1 grid gap-1 text-sm">
                    {list.map((s) => (
                      <li key={s.id} className="flex items-center justify-between gap-2">
                        <span>
                          <span className="tabular text-muted-foreground">
                            {s.startTime}–{s.endTime}
                          </span>{' '}
                          {s.title}
                        </span>
                        <Button variant="ghost" size="icon-sm" aria-label={`Delete ${s.title}`} onClick={() => setRemoving(s)}>
                          <XIcon />
                        </Button>
                      </li>
                    ))}
                  </ul>
                </Card>
              );
            })}
          </div>
        )}
      </div>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={`Delete ${removing?.title ?? 'slot'}?`}
        actionLabel="Delete"
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </>
  );
}
