import { useState, type FormEvent } from 'react';
import { CalendarDays, Check, Circle, Pencil, Plus, Trash2 } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { segment } from './api';
import { dateTime, dayKey, IST, useData, useResource } from './data';
import type { PlannerItem } from './types';
import { Empty, ErrorState, FilterGroup, PageHeading, PendingState, titleCase } from './ui';

const filters = [['all', 'All tasks'], ['PENDING', 'Upcoming'], ['DONE', 'Completed']] as const;
type Filter = typeof filters[number][0];
type Fields = { title: string; notes: string | null; scheduledAt: string | null };

export function Planner() {
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<PlannerItem | null | 'new'>(null);
  const { api } = useData();
  const queries = useQueryClient();
  const list = useResource<PlannerItem[]>('/planner');
  const sync = () => Promise.all([
    queries.invalidateQueries({ queryKey: ['/planner'] }),
    queries.invalidateQueries({ queryKey: ['/me/today'] }),
    ...['/me/study-plan', '/me/study-plan/week', '/me/study-plan/chapters'].map((key) => queries.invalidateQueries({ queryKey: [key] })),
  ]);
  const save = useMutation({
    mutationFn: (fields: Fields) => editing && editing !== 'new'
      ? api.request(`/planner/${segment(editing.id)}`, { method: 'PATCH', body: fields })
      : api.request('/planner', {
        method: 'POST', body: { ...fields, notes: fields.notes ?? undefined, scheduledAt: fields.scheduledAt ?? undefined },
      }),
    onSuccess: async () => { await sync(); setEditing(null); },
  });
  const update = useMutation({
    mutationFn: ({ item, remove }: { item: PlannerItem; remove?: boolean }) => {
      const path = `/planner/${segment(item.id)}`;
      if (remove) return api.request(path, { method: 'DELETE' });
      if (item.status === 'DONE') return api.request(path, { method: 'PATCH', body: { status: 'PENDING' } });
      return api.request(`${path}/done`, { method: 'PATCH' });
    },
    onSuccess: sync,
  });
  const rows = list.data?.filter((item) => filter === 'all' || item.status === filter) ?? [];

  function edit(item: PlannerItem | 'new') {
    save.reset();
    setEditing(item);
  }

  return <>
    <PageHeading title="Study planner" subtitle="Schedule your study sessions and keep track of what you’ve finished."
      action={<div className="button-row"><Link to="/study-plan" className="button secondary"><CalendarDays size={17} />Exam study plan</Link>
        <button type="button" className="button" onClick={() => edit('new')} disabled={save.isPending}><Plus size={17} />Add task</button></div>} />
    {editing && <TaskForm key={editing === 'new' ? 'new' : editing.id} item={editing === 'new' ? null : editing}
      saving={save.isPending} error={save.error} onSave={save.mutate} onCancel={() => { setEditing(null); save.reset(); }} />}
    <FilterGroup items={filters} value={filter} onChange={setFilter} label="Task status" />
    <PendingState result={list} />
    {update.error && <ErrorState error={update.error} />}
    {list.data && (!rows.length ? <Empty icon={CalendarDays} title="No tasks here yet" detail="Add a task to plan what to study next." /> : (
      <div className="card list">{rows.map((item) => (
        <div className={`list-row planner-row ${item.status === 'DONE' ? 'task-done' : ''}`} key={item.id}>
          <button className="task-check" type="button" aria-label={item.status === 'DONE' ? `Reopen ${item.title}` : `Mark ${item.title} done`}
            disabled={update.isPending || item.status === 'CANCELLED'} onClick={() => update.mutate({ item })}>
            {item.status === 'DONE' ? <Check size={21} /> : <Circle size={21} />}
          </button>
          <div className="planner-text"><strong>{item.title}</strong>
            <small>{[item.scheduledAt && dateTime(item.scheduledAt), titleCase(item.status)].filter(Boolean).join(' · ')}</small>
            {item.notes && <p className="muted preline">{item.notes}</p>}
          </div>
          <div className="push row-actions">
            <button className="icon-button" type="button" aria-label={`Edit ${item.title}`} disabled={save.isPending} onClick={() => edit(item)}><Pencil size={17} /></button>
            <button className="icon-button" type="button" aria-label={`Delete ${item.title}`}
              disabled={update.isPending || save.isPending}
              onClick={() => {
                if (!window.confirm(`Delete “${item.title}” from your planner?`)) return;
                if (editing !== 'new' && editing?.id === item.id) setEditing(null);
                update.mutate({ item, remove: true });
              }}><Trash2 size={17} /></button>
          </div>
        </div>
      ))}</div>
    ))}
  </>;
}

function TaskForm({ item, saving, error, onSave, onCancel }: {
  item: PlannerItem | null; saving: boolean; error: unknown; onSave: (fields: Fields) => void; onCancel: () => void;
}) {
  const time = item?.scheduledAt ? new Intl.DateTimeFormat('en-GB', {
    timeZone: IST, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date(item.scheduledAt)) : '';
  const date = time && item?.scheduledAt ? `${dayKey(item.scheduledAt)}T${time}` : '';

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const title = String(fields.get('title') ?? '').trim();
    const input = form.elements.namedItem('title') as HTMLInputElement;
    if (!title) {
      input.setCustomValidity('Enter a task title.');
      input.reportValidity();
      return;
    }
    const time = String(fields.get('schedule') ?? '');
    onSave({
      title,
      notes: String(fields.get('notes') ?? '').trim() || null,
      scheduledAt: time ? new Date(`${time}:00+05:30`).toISOString() : null,
    });
  }

  return <form className="card form-card planner-form" onSubmit={submit}>
    <h2>{item ? 'Edit task' : 'New task'}</h2>
    <label className="field"><span>Task title</span><input name="title" required maxLength={500} defaultValue={item?.title}
      onInput={(event) => event.currentTarget.setCustomValidity('')} /></label>
    <label className="field"><span>Date and time (IST)</span><input name="schedule" type="datetime-local" defaultValue={date} /></label>
    <label className="field"><span>Notes</span><textarea name="notes" rows={2} maxLength={5000} defaultValue={item?.notes ?? ''} /></label>
    {Boolean(error) && <ErrorState error={error} />}
    <div className="button-row">
      <button className="button" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save task'}</button>
      <button className="button secondary" type="button" onClick={onCancel} disabled={saving}>Cancel</button>
    </div>
  </form>;
}
