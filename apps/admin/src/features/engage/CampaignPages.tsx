import type { ColumnDef } from '@tanstack/react-table';
import { ArrowLeftIcon, BanIcon, CalendarClockIcon, PlusIcon, SaveIcon, SendIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { DataTable } from '@/components/common/data-table/DataTable';
import { useListParams } from '@/components/common/data-table/useListParams';
import { PermissionGate } from '@/components/common/PermissionGate';
import { ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Checkbox, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/menus';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDateTime } from '@/lib/utils';
import { FilterSelect } from '../content-admin/ContentListPage';
import {
  type Campaign,
  type CampaignStatus,
  CHANNELS,
  type Channel,
  describeRules,
  useCampaign,
  useCampaignActions,
  useCampaigns,
  useCampaignStats,
  useSegments,
  useTemplates,
} from './api';
import { AudienceCount, compact, MessageFields, text3, type Text3 } from './components';

export const CAMPAIGN_STATUS: Record<CampaignStatus, { label: string; v: 'success' | 'destructive' | 'warning' | 'secondary' | 'outline' }> = {
  DRAFT: { label: 'Draft', v: 'secondary' },
  SCHEDULED: { label: 'Scheduled', v: 'outline' },
  SENDING: { label: 'Sending', v: 'warning' },
  SENT: { label: 'Sent', v: 'success' },
  FAILED: { label: 'Failed', v: 'destructive' },
  CANCELLED: { label: 'Cancelled', v: 'secondary' },
};
const channelLabel = (c: string) => CHANNELS.find((x) => x.value === c)?.label ?? c;

export function CampaignsPage() {
  const list = useListParams({ limit: 25 });
  const campaigns = useCampaigns(list.params);
  const navigate = useNavigate();
  const f = list.params.filters;
  const columns = useMemo<ColumnDef<Campaign, unknown>[]>(
    () => [
      { id: 'name', accessorFn: (r) => r.name, header: 'Campaign', meta: { label: 'Campaign', sortField: 'name', csv: (r) => r.name }, cell: ({ row }) => <span className="font-semibold">{row.original.name}</span> },
      { id: 'status', accessorFn: (r) => r.status, header: 'Status', meta: { label: 'Status', csv: (r) => r.status }, cell: ({ row }) => { const s = CAMPAIGN_STATUS[row.original.status]; return <Badge variant={s.v}>{s.label}</Badge>; } },
      { id: 'channels', accessorFn: (r) => r.channels.join(', '), header: 'Channels', meta: { label: 'Channels', csv: (r) => r.channels.join(' ') }, cell: ({ row }) => <span className="text-xs">{row.original.channels.map(channelLabel).join(' · ')}</span> },
      { id: 'segment', accessorFn: (r) => r.segment?.name ?? 'Everyone', header: 'Audience', meta: { label: 'Audience' } },
      { id: 'scheduledAt', accessorFn: (r) => r.sentAt ?? r.scheduledAt ?? '', header: 'When', meta: { label: 'When', sortField: 'scheduledAt' }, cell: ({ row }) => <span className="whitespace-nowrap text-xs tabular">{row.original.sentAt ? formatDateTime(row.original.sentAt) : row.original.scheduledAt ? formatDateTime(row.original.scheduledAt) : '—'}</span> },
      { id: 'reachCount', accessorFn: (r) => r.reachCount, header: 'Delivered', meta: { label: 'Delivered', sortField: 'reachCount', csv: (r) => String(r.reachCount) }, cell: ({ row }) => <span className="tabular">{row.original.reachCount.toLocaleString('en-IN')}</span> },
      { id: 'openCount', accessorFn: (r) => r.openCount, header: 'Opened', meta: { label: 'Opened', csv: (r) => String(r.openCount) }, cell: ({ row }) => <span className="tabular">{row.original.openCount.toLocaleString('en-IN')}</span> },
    ],
    [],
  );
  return (
    <PermissionGate permission="campaign.manage" page>
      <PageHeader
        title="Campaigns"
        description="Push, in-app and email messages to a chosen audience, now or on a schedule."
        actions={<Button size="sm" asChild><Link to="/engage/campaigns/new"><PlusIcon /> New campaign</Link></Button>}
      />
      <DataTable
        tableKey="campaigns"
        columns={columns}
        data={campaigns.data}
        isPending={campaigns.isPending}
        error={campaigns.error}
        onRetry={() => campaigns.refetch()}
        list={list}
        getRowId={(r) => r.id}
        searchPlaceholder="Campaign name"
        onRowClick={(r) => navigate(`/engage/campaigns/${r.id}`)}
        empty={{ title: 'No campaigns yet', description: 'Send your first exam reminder or offer.' }}
        filters={<FilterSelect label="Status" value={f.status} onChange={(v) => list.setFilter('status', v)} options={Object.entries(CAMPAIGN_STATUS).map(([value, s]) => ({ value, label: s.label }))} />}
      />
    </PermissionGate>
  );
}

type Form = { name: string; channels: Channel[]; segmentId: string; templateId: string; title: Text3; body: Text3; linkUrl: string };
const EVERYONE = '__all';
const NONE = '__none';

export function CampaignEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const c = useCampaign(id);
  const segments = useSegments();
  const templates = useTemplates();
  const actions = useCampaignActions();
  const [f, setF] = useState<Form>({ name: '', channels: ['PUSH', 'IN_APP'], segmentId: '', templateId: '', title: text3(), body: text3(), linkUrl: '' });
  const [when, setWhen] = useState('');
  const [confirm, setConfirm] = useState<'send' | 'cancel' | null>(null);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    const d = c.data;
    if (!d) return;
    setF({
      name: d.name,
      channels: d.channels,
      segmentId: d.segmentId ?? '',
      templateId: d.templateId ?? '',
      title: text3(d.content?.title),
      body: text3(d.content?.body),
      linkUrl: d.linkUrl ?? '',
    });
  }, [c.data]);

  if (id && c.isPending) return <Skeleton className="h-96" />;
  if (id && c.isError) return <ErrorState error={c.error} onRetry={() => c.refetch()} />;
  const status = c.data?.status ?? 'DRAFT';
  const editable = status === 'DRAFT' || status === 'SCHEDULED';
  const segment = segments.data?.find((s) => s.id === f.segmentId);
  const errors = {
    name: f.name.trim().length < 2 ? 'Give it a name' : '',
    channels: f.channels.length ? '' : 'Pick at least one channel',
    title: f.title.en.trim() ? '' : 'English title is required',
    body: f.body.en.trim() ? '' : 'English message is required',
    linkUrl: !f.linkUrl || /^https?:\/\//.test(f.linkUrl) ? '' : 'Start with https://',
  };
  const invalid = Object.values(errors).some(Boolean);

  const save = async () => {
    setTouched(true);
    if (invalid) return null;
    const body = {
      name: f.name.trim(),
      channels: f.channels,
      segmentId: f.segmentId || null,
      templateId: f.templateId || null,
      title: compact(f.title),
      body: compact(f.body),
      linkUrl: f.linkUrl || null,
    };
    const saved = await actions.save.mutateAsync({ id, body });
    if (!id) navigate(`/engage/campaigns/${saved.id}`, { replace: true });
    return saved;
  };

  const applyTemplate = (tid: string) => {
    const t = templates.data?.find((x) => x.id === tid);
    if (!t) return setF({ ...f, templateId: '' });
    setF({ ...f, templateId: tid, title: text3(t.title), body: text3(t.body), linkUrl: t.linkUrl ?? f.linkUrl });
  };

  return (
    <PermissionGate permission="campaign.manage" page>
      <Link to="/engage/campaigns" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" /> All campaigns
      </Link>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{id ? c.data?.name : 'New campaign'}</h1>
        {id ? <Badge variant={CAMPAIGN_STATUS[status].v}>{CAMPAIGN_STATUS[status].label}</Badge> : null}
        {c.data?.scheduledAt && status === 'SCHEDULED' ? <span className="text-sm text-muted-foreground">Sends {formatDateTime(c.data.scheduledAt)}</span> : null}
        {id && ['DRAFT', 'SCHEDULED', 'SENDING'].includes(status) ? (
          <Button variant="outline" size="sm" className="ml-auto" onClick={() => setConfirm('cancel')}><BanIcon /> Cancel campaign</Button>
        ) : null}
      </div>
      {id && !editable ? <CampaignStatsCard id={id} live={status === 'SENDING'} /> : null}
      <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
        <Card className="grid content-start gap-4 p-5">
          <div className="grid gap-1.5">
            <Label htmlFor="cm-name">Name (staff only)</Label>
            <Input id="cm-name" disabled={!editable} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Plus Two exam week reminder" />
            {touched && errors.name ? <p className="text-xs text-destructive">{errors.name}</p> : null}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="cm-template">Start from a template</Label>
            <Select value={f.templateId || NONE} onValueChange={(v) => applyTemplate(v === NONE ? '' : v)} disabled={!editable}>
              <SelectTrigger id="cm-template"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>No template</SelectItem>
                {(templates.data ?? []).map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <MessageFields title={f.title} body={f.body} disabled={!editable} onChange={(v) => setF({ ...f, ...v })} errors={touched ? errors : undefined} />
          <div className="grid gap-1.5">
            <Label htmlFor="cm-link">Link (optional)</Label>
            <Input id="cm-link" disabled={!editable} value={f.linkUrl} onChange={(e) => setF({ ...f, linkUrl: e.target.value.trim() })} placeholder="https://" />
            {errors.linkUrl ? <p className="text-xs text-destructive">{errors.linkUrl}</p> : null}
          </div>
        </Card>
        <div className="grid content-start gap-4">
          <Card className="grid gap-3 p-5">
            <p className="font-semibold">Channels</p>
            {CHANNELS.map((ch) => (
              <label key={ch.value} className="flex items-center gap-2 text-sm">
                <Checkbox disabled={!editable} checked={f.channels.includes(ch.value)} onCheckedChange={(on) => setF({ ...f, channels: on ? [...f.channels, ch.value] : f.channels.filter((x) => x !== ch.value) })} />
                {ch.label}
                {ch.value === 'EMAIL' ? <span className="text-xs text-muted-foreground">(daily limit applies; the rest send the next day)</span> : null}
              </label>
            ))}
            {touched && errors.channels ? <p className="text-xs text-destructive">{errors.channels}</p> : null}
          </Card>
          <Card className="grid gap-3 p-5">
            <Label htmlFor="cm-seg" className="font-semibold">Audience</Label>
            <Select value={f.segmentId || EVERYONE} onValueChange={(v) => setF({ ...f, segmentId: v === EVERYONE ? '' : v })} disabled={!editable}>
              <SelectTrigger id="cm-seg"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={EVERYONE}>Every learner</SelectItem>
                {(segments.data ?? []).map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{describeRules(segment?.rules)} · <Link to="/engage/segments" className="underline">Manage segments</Link></p>
            <AudienceCount rules={segment?.rules ?? {}} />
          </Card>
          {editable ? (
            <Card className="grid gap-3 p-5">
              <Button variant="outline" disabled={actions.save.isPending} onClick={async () => { if (await save()) toast.success('Draft saved'); }}><SaveIcon /> Save draft</Button>
              <div className="grid gap-1.5">
                <Label htmlFor="cm-when">Send at</Label>
                <div className="flex gap-2">
                  <Input id="cm-when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
                  <Button variant="outline" disabled={!when || actions.schedule.isPending} onClick={async () => {
                    const saved = await save();
                    if (saved) actions.schedule.mutate({ id: saved.id, scheduledAt: new Date(when).toISOString() });
                  }}><CalendarClockIcon /> Schedule</Button>
                </div>
              </div>
              <Button disabled={actions.schedule.isPending} onClick={() => { setTouched(true); if (!invalid) setConfirm('send'); }}><SendIcon /> Send now</Button>
            </Card>
          ) : null}
        </div>
      </div>
      <ConfirmDialog
        open={confirm === 'send'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Send this campaign now?"
        description="Learners in the audience get it right away. This can't be undone."
        actionLabel="Send now"
        destructive={false}
        onConfirm={async () => {
          const saved = await save();
          if (saved) await actions.schedule.mutateAsync({ id: saved.id });
          setConfirm(null);
        }}
      />
      <ConfirmDialog
        open={confirm === 'cancel'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Cancel this campaign?"
        description="Nothing more will be sent. Messages already delivered stay with learners."
        actionLabel="Cancel campaign"
        onConfirm={async () => {
          await actions.cancel.mutateAsync(id!);
          setConfirm(null);
        }}
      />
    </PermissionGate>
  );
}

function CampaignStatsCard({ id, live }: { id: string; live: boolean }) {
  const s = useCampaignStats(id, live);
  if (s.isPending) return <Skeleton className="mb-4 h-32" />;
  if (s.isError) return <ErrorState error={s.error} onRetry={() => s.refetch()} />;
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—');
  return (
    <Card className="mb-4 grid gap-3 p-5">
      <p className="font-semibold">Delivery{live ? ' (updating)' : ''}</p>
      {s.data.lastError ? <p className="text-sm text-amber-700 dark:text-amber-300">{s.data.lastError}</p> : null}
      <Table>
        <TableHeader>
          <TableRow><TableHead>Channel</TableHead><TableHead className="text-right">Sent</TableHead><TableHead className="text-right">Failed</TableHead><TableHead className="text-right">Skipped</TableHead><TableHead className="text-right">Opened</TableHead><TableHead className="text-right">Clicked</TableHead></TableRow>
        </TableHeader>
        <TableBody>
          {s.data.channels.map((c) => (
            <TableRow key={c.channel}>
              <TableCell className="font-semibold">{channelLabel(c.channel)}</TableCell>
              <TableCell className="text-right tabular">{c.sent.toLocaleString('en-IN')}</TableCell>
              <TableCell className="text-right tabular">{c.failed.toLocaleString('en-IN')}</TableCell>
              <TableCell className="text-right tabular">{c.skipped.toLocaleString('en-IN')}</TableCell>
              <TableCell className="text-right tabular">{c.opened.toLocaleString('en-IN')} <span className="text-xs text-muted-foreground">{pct(c.opened, c.sent)}</span></TableCell>
              <TableCell className="text-right tabular">{c.clicked.toLocaleString('en-IN')} <span className="text-xs text-muted-foreground">{pct(c.clicked, c.sent)}</span></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {s.data.failures.length ? (
        <div className="text-xs text-muted-foreground">
          Not delivered: {s.data.failures.map((f) => `${f.reason} (${f.count})`).join(' · ')}
        </div>
      ) : null}
    </Card>
  );
}
