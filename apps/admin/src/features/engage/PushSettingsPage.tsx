import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { PermissionGate } from '@/components/common/PermissionGate';
import { ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Checkbox, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/menus';
import { Card, Skeleton } from '@/components/ui/misc';
import { api } from '@/lib/api';

type Timed = { enabled: boolean; hour: number };
type Settings = {
  pushEnabled: boolean;
  instantEnabled: boolean;
  examReminders: { enabled: boolean; hours: number[] };
  parentCards: Timed;
  weeklyReport: Timed;
  instituteReminders: { enabled: boolean };
};
type Loaded = { settings: Settings; pushConfigured: boolean };

const KEY = ['admin', 'notification-settings'];
const HOURS = Array.from({ length: 15 }, (_, i) => i + 7);
const hourLabel = (h: number) => `${h % 12 || 12}:00 ${h < 12 ? 'am' : 'pm'}`;

function Toggle({ label, help, checked, onChange }: { label: string; help: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start gap-3">
      <Checkbox checked={checked} onCheckedChange={(v) => onChange(Boolean(v))} aria-label={label} className="mt-0.5" />
      <span>
        <span className="block font-bold">{label}</span>
        <span className="block text-sm text-muted-foreground">{help}</span>
      </span>
    </label>
  );
}

function Hour({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <Select value={String(value)} onValueChange={(v) => onChange(Number(v))}>
      <SelectTrigger aria-label={label} className="w-32">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {HOURS.map((h) => (
          <SelectItem key={h} value={String(h)}>
            {hourLabel(h)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function Form({ initial }: { initial: Settings }) {
  const qc = useQueryClient();
  const [s, setS] = useState(initial);
  const save = useMutation({
    mutationFn: () => api('/admin/notification-settings', { method: 'PUT', body: JSON.stringify(s) }, { skipOrgHeader: true }),
    onSuccess: () => {
      toast.success('Saved. It applies within a minute.');
      qc.invalidateQueries({ queryKey: KEY });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not save'),
  });
  const exam = s.examReminders;
  const duplicate = new Set(exam.hours).size !== exam.hours.length;
  return (
    <div className="grid max-w-2xl gap-4">
      <Card className="grid gap-4 p-4">
        <h2 className="text-xl font-bold">Delivery</h2>
        <Toggle label="Phone push" help="Send automatic notifications to phones. Campaigns are sent from their own page." checked={s.pushEnabled} onChange={(v) => setS({ ...s, pushEnabled: v })} />
        <Toggle label="Instant in-app alerts" help="Open apps update the bell straight away (socket)." checked={s.instantEnabled} onChange={(v) => setS({ ...s, instantEnabled: v })} />
      </Card>
      <Card className="grid gap-4 p-4">
        <h2 className="text-xl font-bold">Automatic notifications</h2>
        <p className="-mt-2 text-sm text-muted-foreground">Times are India time.</p>
        <div className="grid gap-2">
          <Toggle label="Exam reminders" help="Two days before an exam in a learner's study plan." checked={exam.enabled} onChange={(v) => setS({ ...s, examReminders: { ...exam, enabled: v } })} />
          <div className="flex flex-wrap gap-2 pl-7">
            {exam.hours.map((h, i) => (
              <Hour key={i} label={`Exam reminder time ${i + 1}`} value={h} onChange={(v) => setS({ ...s, examReminders: { ...exam, hours: exam.hours.map((x, j) => (j === i ? v : x)) } })} />
            ))}
          </div>
          {duplicate ? <p className="pl-7 text-sm text-destructive">Choose different times.</p> : null}
        </div>
        {(
          [
            ['parentCards', "Parent's daily card", "Each evening, what the child studied today."],
            ['weeklyReport', 'Weekly parent report', 'Every Sunday.'],
          ] as const
        ).map(([key, label, help]) => (
          <div key={key} className="flex flex-wrap items-center justify-between gap-3">
            <Toggle label={label} help={help} checked={s[key].enabled} onChange={(v) => setS({ ...s, [key]: { ...s[key], enabled: v } })} />
            <Hour label={`${label} time`} value={s[key].hour} onChange={(v) => setS({ ...s, [key]: { ...s[key], hour: v } })} />
          </div>
        ))}
        <Toggle label="Institute fee and exam reminders" help="Hourly check for fees due and batch exams." checked={s.instituteReminders.enabled} onChange={(v) => setS({ ...s, instituteReminders: { enabled: v } })} />
      </Card>
      <Button className="justify-self-start" disabled={duplicate || save.isPending} onClick={() => save.mutate()}>
        Save settings
      </Button>
    </div>
  );
}

export function PushSettingsPage() {
  const q = useQuery({ queryKey: KEY, queryFn: () => api<Loaded>('/admin/notification-settings', {}, { skipOrgHeader: true }) });
  return (
    <PermissionGate permission="campaign.manage" page>
      <PageHeader title="Push settings" description="Which notifications go out on their own, and when." />
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : q.isPending ? (
        <Skeleton className="h-96 max-w-2xl" />
      ) : (
        <>
          {q.data.pushConfigured ? null : (
            <p className="mb-4 max-w-2xl rounded-md bg-warning-soft p-3 text-sm font-semibold text-warning">
              Phone push is not set up on this server (Firebase keys are missing), so nothing reaches a closed app.
            </p>
          )}
          <Form initial={q.data.settings} />
        </>
      )}
    </PermissionGate>
  );
}
