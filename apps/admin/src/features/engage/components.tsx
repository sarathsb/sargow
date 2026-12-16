import { useQuery } from '@tanstack/react-query';
import { UsersIcon } from 'lucide-react';
import { LocalizedTabs } from '@/components/common/LocalizedTabs';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/menus';
import { Skeleton } from '@/components/ui/misc';
import { cn, localized } from '@/lib/utils';
import { taxonomy } from '../content/api';
import type { Localized } from '../content-admin/api';
import { useGroups } from '../content-admin/groups';
import { type SegmentRules, useSegmentPreview } from './api';

export type Text3 = { en: string; ml: string; hi: string };
export const text3 = (v?: Localized | null): Text3 => ({ en: v?.en ?? '', ml: v?.ml ?? '', hi: v?.hi ?? '' });
export const compact = (v: Text3) => Object.fromEntries(Object.entries(v).filter(([, t]) => t.trim())) as Localized;

/** Title and body in English, Malayalam and Hindi. {{name}} becomes the learner's name. */
export function MessageFields({
  title,
  body,
  onChange,
  disabled,
  errors,
}: {
  title: Text3;
  body: Text3;
  onChange: (v: { title: Text3; body: Text3 }) => void;
  disabled?: boolean;
  errors?: { title?: string; body?: string };
}) {
  return (
    <LocalizedTabs filled={{ en: Boolean(title.en.trim()), ml: Boolean(title.ml.trim()), hi: Boolean(title.hi.trim()) }}>
      {(l) => (
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor={`msg-title-${l}`}>Title{l === 'en' ? ' (required)' : ''}</Label>
            <Input id={`msg-title-${l}`} maxLength={120} disabled={disabled} value={title[l]} onChange={(e) => onChange({ title: { ...title, [l]: e.target.value }, body })} />
            {l === 'en' && errors?.title ? <p className="text-xs text-destructive">{errors.title}</p> : null}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`msg-body-${l}`}>Message{l === 'en' ? ' (required)' : ''}</Label>
            <Textarea id={`msg-body-${l}`} rows={4} maxLength={2000} disabled={disabled} value={body[l]} onChange={(e) => onChange({ title, body: { ...body, [l]: e.target.value } })} />
            {l === 'en' && errors?.body ? <p className="text-xs text-destructive">{errors.body}</p> : <p className="text-xs text-muted-foreground">Use {'{{name}}'} for the learner's name. Missing languages fall back to English.</p>}
          </div>
        </div>
      )}
    </LocalizedTabs>
  );
}

const ANY = '__any';

function RuleSelect({ id, label, value, options, onChange }: { id: string; label: string; value?: string; options: Array<{ value: string; label: string }>; onChange: (v?: string) => void }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value ?? ANY} onValueChange={(v) => onChange(v === ANY ? undefined : v)}>
        <SelectTrigger id={id}><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={ANY}>Any</SelectItem>
          {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

const days = (s: string) => (s ? Math.min(365, Math.max(1, Number(s.replace(/\D/g, '')) || 1)) : undefined);

/** Audience rule builder; every rule set must match. */
export function RulesEditor({ rules, onChange }: { rules: SegmentRules; onChange: (r: SegmentRules) => void }) {
  const exams = useQuery({ queryKey: ['admin', 'taxonomy', 'exams'], queryFn: taxonomy.exams, staleTime: 300_000 });
  const groups = useGroups();
  const set = (patch: Partial<SegmentRules>) => onChange(Object.fromEntries(Object.entries({ ...rules, ...patch }).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length))) as SegmentRules);
  const toggle = (list: string[] | undefined, v: string) => (list?.includes(v) ? list.filter((x) => x !== v) : [...(list ?? []), v]);
  return (
    <div className="grid gap-3">
      <div className="grid gap-1.5">
        <Label>Group</Label>
        <div className="flex flex-wrap gap-1.5">
          {(groups.data ?? []).map(({ code: l, name }) => (
            <button key={l} type="button" aria-pressed={rules.levels?.includes(l) ?? false} onClick={() => set({ levels: toggle(rules.levels, l) })}
              className={cn('rounded-md border px-2 py-1 text-xs font-semibold', rules.levels?.includes(l) ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted')}>
              {name.en}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-1.5">
        <Label>Classes and exams the learner chose</Label>
        {exams.isPending ? <Skeleton className="h-8" /> : (
          <div className="flex max-h-32 flex-wrap gap-1.5 overflow-auto">
            {(exams.data ?? []).map((e) => (
              <button key={e.id} type="button" aria-pressed={rules.examIds?.includes(e.id) ?? false} onClick={() => set({ examIds: toggle(rules.examIds, e.id) })}
                className={cn('rounded-md border px-2 py-1 text-xs', rules.examIds?.includes(e.id) ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted')}>
                {localized(e.name)}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <RuleSelect id="r-plan" label="Plan" value={rules.plan} onChange={(v) => set({ plan: v as SegmentRules['plan'] })} options={[{ value: 'FREE', label: 'Free' }, { value: 'PREMIUM', label: 'Premium' }]} />
        <RuleSelect id="r-lang" label="Language" value={rules.language} onChange={(v) => set({ language: v as SegmentRules['language'] })} options={[{ value: 'en', label: 'English' }, { value: 'ml', label: 'Malayalam' }, { value: 'hi', label: 'Hindi' }]} />
        <RuleSelect id="r-age" label="Age group" value={rules.ageGroup} onChange={(v) => set({ ageGroup: v as SegmentRules['ageGroup'] })} options={[{ value: 'MINOR', label: 'Under 18' }, { value: 'ADULT', label: '18 and over' }]} />
        <div className="grid gap-1.5">
          <Label htmlFor="r-active">Active in the last (days)</Label>
          <Input id="r-active" inputMode="numeric" placeholder="Any" value={rules.activeWithinDays ?? ''} onChange={(e) => set({ activeWithinDays: days(e.target.value) })} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="r-inactive">Not active for (days)</Label>
          <Input id="r-inactive" inputMode="numeric" placeholder="Any" value={rules.inactiveForDays ?? ''} onChange={(e) => set({ inactiveForDays: days(e.target.value) })} />
        </div>
      </div>
      <AudienceCount rules={rules} />
    </div>
  );
}

export function AudienceCount({ rules }: { rules: SegmentRules }) {
  const p = useSegmentPreview(rules);
  return (
    <div className="flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm" aria-live="polite">
      <UsersIcon className="size-4 text-muted-foreground" />
      {p.isError ? <span className="text-destructive">Could not count the audience</span> : p.data ? (
        <span><span className="font-semibold tabular" data-testid="audience-count">{p.data.count.toLocaleString('en-IN')}</span> learners match{p.isFetching ? '…' : ''}</span>
      ) : <span className="text-muted-foreground">Counting…</span>}
    </div>
  );
}
