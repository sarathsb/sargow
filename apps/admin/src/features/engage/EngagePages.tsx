import { toast } from 'sonner';
import { uploadPlatformMedia } from '../content/materials/api';
import { BarChart3Icon, ImageIcon, LinkIcon, MegaphoneIcon, PencilIcon, PlusIcon, TrashIcon, UsersIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { PermissionGate } from '@/components/common/PermissionGate';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Checkbox, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/menus';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/overlays';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDateTime, localized } from '@/lib/utils';
import {
  type AdPlacement,
  type Affiliate,
  type Banner,
  describeRules,
  type Segment,
  type SegmentRules,
  type Template,
  useAffiliateClicks,
  useAffiliateCrud,
  useAffiliates,
  useBannerCrud,
  useBanners,
  usePlacementCrud,
  usePlacements,
  useSegmentCrud,
  useSegments,
  useTemplateCrud,
  useTemplates,
} from './api';
import { compact, MessageFields, RulesEditor, text3 } from './components';

/** Card with loading, error and empty states around a table. */
function ListCard<T>({ q, empty, children }: { q: { isPending: boolean; isError: boolean; error: unknown; data?: T[]; refetch: () => unknown }; empty: { icon: typeof UsersIcon; title: string; description: string }; children: (rows: T[]) => ReactNode }) {
  return (
    <Card className="overflow-hidden">
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : q.isPending ? <Skeleton className="m-3 h-40" /> : !q.data?.length ? (
        <EmptyState icon={empty.icon} title={empty.title} description={empty.description} />
      ) : children(q.data)}
    </Card>
  );
}

function RowActions({ label, onEdit, onDelete }: { label: string; onEdit: () => void; onDelete?: () => void }) {
  return (
    <div className="flex justify-end gap-1">
      <Button variant="ghost" size="icon-sm" aria-label={`Edit ${label}`} onClick={onEdit}><PencilIcon /></Button>
      {onDelete ? <Button variant="ghost" size="icon-sm" aria-label={`Delete ${label}`} onClick={onDelete}><TrashIcon /></Button> : null}
    </div>
  );
}

function useDelete(remove: { mutateAsync: (id: string) => Promise<unknown> }) {
  const [target, setTarget] = useState<{ id: string; label: string } | null>(null);
  const dialog = (
    <ConfirmDialog
      open={Boolean(target)}
      onOpenChange={(o) => !o && setTarget(null)}
      title={`Delete ${target?.label ?? ''}?`}
      description="This can't be undone."
      actionLabel="Delete"
      onConfirm={async () => {
        await remove.mutateAsync(target!.id);
        setTarget(null);
      }}
    />
  );
  return { ask: (id: string, label: string) => setTarget({ id, label }), dialog };
}

// ── Segments ───────────────────────────────────────────────────────────────
export function SegmentsPage() {
  const q = useSegments();
  const crud = useSegmentCrud();
  const del = useDelete(crud.remove);
  const [edit, setEdit] = useState<{ id?: string; name: string; rules: SegmentRules } | null>(null);
  return (
    <PermissionGate permission="campaign.manage" page>
      <PageHeader title="Audience segments" description="Saved groups of learners for campaigns, by class, plan, language, activity and age." actions={<Button size="sm" onClick={() => setEdit({ name: '', rules: {} })}><PlusIcon /> New segment</Button>} />
      <ListCard q={q} empty={{ icon: UsersIcon, title: 'No segments yet', description: 'Without one, a campaign goes to every learner.' }}>
        {(rows: Segment[]) => (
          <Table>
            <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Rules</TableHead><TableHead>Created</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {rows.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-semibold">{s.name}</TableCell>
                  <TableCell className="text-sm">{describeRules(s.rules)}</TableCell>
                  <TableCell className="text-xs tabular">{formatDateTime(s.createdAt)}</TableCell>
                  <TableCell><RowActions label={s.name} onEdit={() => setEdit({ id: s.id, name: s.name, rules: s.rules })} onDelete={() => del.ask(s.id, s.name)} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </ListCard>
      {edit ? (
        <Dialog open onOpenChange={(o) => !o && setEdit(null)}>
          <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>{edit.id ? 'Edit segment' : 'New segment'}</DialogTitle>
              <DialogDescription>Every rule you set must match. Learners pick their classes and exams in the app.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="sg-name">Name</Label>
                <Input id="sg-name" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="e.g. Free Plus Two learners, inactive 7 days" />
              </div>
              <RulesEditor rules={edit.rules} onChange={(rules) => setEdit({ ...edit, rules })} />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button>
              <Button disabled={edit.name.trim().length < 2 || crud.save.isPending} onClick={() => crud.save.mutate({ id: edit.id, body: { name: edit.name.trim(), rules: edit.rules } }, { onSuccess: () => setEdit(null) })}>Save segment</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
      {del.dialog}
    </PermissionGate>
  );
}

// ── Templates ──────────────────────────────────────────────────────────────
export function TemplatesPage() {
  const q = useTemplates();
  const crud = useTemplateCrud();
  const del = useDelete(crud.remove);
  const [edit, setEdit] = useState<{ id?: string; name: string; title: ReturnType<typeof text3>; body: ReturnType<typeof text3>; linkUrl: string } | null>(null);
  const linkOk = !edit?.linkUrl || /^https?:\/\//.test(edit.linkUrl);
  return (
    <PermissionGate permission="campaign.manage" page>
      <PageHeader title="Message templates" description="Reusable campaign text in English, Malayalam and Hindi." actions={<Button size="sm" onClick={() => setEdit({ name: '', title: text3(), body: text3(), linkUrl: '' })}><PlusIcon /> New template</Button>} />
      <ListCard q={q} empty={{ icon: MegaphoneIcon, title: 'No templates yet', description: 'Save text you send often, like exam reminders.' }}>
        {(rows: Template[]) => (
          <Table>
            <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Title</TableHead><TableHead>Languages</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {rows.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="font-semibold">{t.name}</TableCell>
                  <TableCell className="max-w-80 truncate text-sm">{localized(t.title)}</TableCell>
                  <TableCell className="text-xs">{Object.keys(t.title).join(' · ').toUpperCase()}</TableCell>
                  <TableCell><RowActions label={t.name} onEdit={() => setEdit({ id: t.id, name: t.name, title: text3(t.title), body: text3(t.body), linkUrl: t.linkUrl ?? '' })} onDelete={() => del.ask(t.id, t.name)} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </ListCard>
      {edit ? (
        <Dialog open onOpenChange={(o) => !o && setEdit(null)}>
          <DialogContent className="sm:max-w-2xl">
            <DialogHeader><DialogTitle>{edit.id ? 'Edit template' : 'New template'}</DialogTitle><DialogDescription>Campaigns copy this text when you pick the template.</DialogDescription></DialogHeader>
            <div className="grid gap-3">
              <div className="grid gap-1.5"><Label htmlFor="tp-name">Name</Label><Input id="tp-name" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
              <MessageFields title={edit.title} body={edit.body} onChange={(v) => setEdit({ ...edit, ...v })} />
              <div className="grid gap-1.5">
                <Label htmlFor="tp-link">Link (optional)</Label>
                <Input id="tp-link" value={edit.linkUrl} onChange={(e) => setEdit({ ...edit, linkUrl: e.target.value.trim() })} placeholder="https://" />
                {!linkOk ? <p className="text-xs text-destructive">Start with https://</p> : null}
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button>
              <Button
                disabled={edit.name.trim().length < 2 || !edit.title.en.trim() || !edit.body.en.trim() || !linkOk || crud.save.isPending}
                onClick={() => crud.save.mutate({ id: edit.id, body: { name: edit.name.trim(), title: compact(edit.title), body: compact(edit.body), linkUrl: edit.linkUrl || null } }, { onSuccess: () => setEdit(null) })}
              >
                Save template
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
      {del.dialog}
    </PermissionGate>
  );
}

// ── Ad placements ──────────────────────────────────────────────────────────
const FORMATS = ['BANNER', 'NATIVE', 'INTERSTITIAL', 'REWARDED'] as const;
type PlacementForm = { id?: string; key: string; name: string; screen: string; format: AdPlacement['format']; androidUnitId: string; iosUnitId: string; dailyCap: string; minIntervalSec: string; isEnabled: boolean };
const UNIT = /^ca-app-pub-\d+\/\d+$/;

export function AdsPage() {
  const q = usePlacements();
  const crud = usePlacementCrud();
  const del = useDelete(crud.remove);
  const [edit, setEdit] = useState<PlacementForm | null>(null);
  const blank: PlacementForm = { key: '', name: '', screen: 'home', format: 'BANNER', androidUnitId: '', iosUnitId: '', dailyCap: '', minIntervalSec: '', isEnabled: false };
  const errs = edit
    ? {
        key: /^[a-z0-9_]{2,40}$/.test(edit.key) ? '' : 'Lowercase letters, digits and _',
        android: UNIT.test(edit.androidUnitId) ? '' : 'Looks like ca-app-pub-123/456',
        ios: !edit.iosUnitId || UNIT.test(edit.iosUnitId) ? '' : 'Looks like ca-app-pub-123/456',
      }
    : {};
  const toBody = (p: PlacementForm) => ({
    key: p.key, name: p.name.trim(), screen: p.screen.trim(), format: p.format, androidUnitId: p.androidUnitId, iosUnitId: p.iosUnitId || null,
    dailyCap: p.dailyCap ? Number(p.dailyCap) : null, minIntervalSec: p.minIntervalSec ? Number(p.minIntervalSec) : null, isEnabled: p.isEnabled,
  });
  return (
    <PermissionGate permission="ads.manage" page>
      <PageHeader
        title="Ads"
        description="AdMob placements in the app. Only free learners see ads; under-18s and learners with no age get child-safe, non-personalised ads."
        actions={<Button size="sm" onClick={() => setEdit(blank)}><PlusIcon /> New placement</Button>}
      />
      <ListCard q={q} empty={{ icon: MegaphoneIcon, title: 'No ad placements', description: 'Add AdMob unit IDs here. New placements start switched off.' }}>
        {(rows: AdPlacement[]) => (
          <Table>
            <TableHeader><TableRow><TableHead>Placement</TableHead><TableHead>Screen</TableHead><TableHead>Format</TableHead><TableHead>Limits</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {rows.map((p) => (
                <TableRow key={p.id}>
                  <TableCell><span className="font-semibold">{p.name}</span><span className="block font-mono text-xs text-muted-foreground">{p.key}</span></TableCell>
                  <TableCell>{p.screen}</TableCell>
                  <TableCell>{p.format.toLowerCase()}</TableCell>
                  <TableCell className="text-xs">{p.dailyCap ? `${p.dailyCap}/day` : 'No daily cap'}{p.minIntervalSec ? ` · every ${p.minIntervalSec}s` : ''}</TableCell>
                  <TableCell>
                    <button type="button" className="cursor-pointer" aria-label={`${p.isEnabled ? 'Switch off' : 'Switch on'} ${p.name}`} onClick={() => crud.save.mutate({ id: p.id, body: { ...toBody({ ...p, iosUnitId: p.iosUnitId ?? '', dailyCap: p.dailyCap ? String(p.dailyCap) : '', minIntervalSec: p.minIntervalSec ? String(p.minIntervalSec) : '' }), isEnabled: !p.isEnabled } })}>
                      <Badge variant={p.isEnabled ? 'success' : 'secondary'}>{p.isEnabled ? 'On' : 'Off'}</Badge>
                    </button>
                  </TableCell>
                  <TableCell>
                    <RowActions label={p.name} onEdit={() => setEdit({ ...p, iosUnitId: p.iosUnitId ?? '', dailyCap: p.dailyCap ? String(p.dailyCap) : '', minIntervalSec: p.minIntervalSec ? String(p.minIntervalSec) : '' })} onDelete={() => del.ask(p.id, p.name)} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </ListCard>
      {edit ? (
        <Dialog open onOpenChange={(o) => !o && setEdit(null)}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader><DialogTitle>{edit.id ? `Edit ${edit.name}` : 'New ad placement'}</DialogTitle><DialogDescription>Unit IDs come from your AdMob account. Premium learners never see ads.</DialogDescription></DialogHeader>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5"><Label htmlFor="ad-name">Name</Label><Input id="ad-name" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Home banner" /></div>
              <div className="grid gap-1.5"><Label htmlFor="ad-key">Key (used by the app)</Label><Input id="ad-key" className="font-mono" value={edit.key} onChange={(e) => setEdit({ ...edit, key: e.target.value.toLowerCase() })} placeholder="home_banner" />{errs.key ? <p className="text-xs text-destructive">{errs.key}</p> : null}</div>
              <div className="grid gap-1.5"><Label htmlFor="ad-screen">Screen</Label><Input id="ad-screen" value={edit.screen} onChange={(e) => setEdit({ ...edit, screen: e.target.value })} placeholder="home, chapter, quiz_result" /></div>
              <div className="grid gap-1.5">
                <Label htmlFor="ad-format">Format</Label>
                <Select value={edit.format} onValueChange={(v) => setEdit({ ...edit, format: v as PlacementForm['format'] })}>
                  <SelectTrigger id="ad-format"><SelectValue /></SelectTrigger>
                  <SelectContent>{FORMATS.map((f) => <SelectItem key={f} value={f}>{f.toLowerCase()}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5 sm:col-span-2"><Label htmlFor="ad-android">Android unit ID</Label><Input id="ad-android" className="font-mono" value={edit.androidUnitId} onChange={(e) => setEdit({ ...edit, androidUnitId: e.target.value.trim() })} placeholder="ca-app-pub-0000000000000000/0000000000" />{errs.android ? <p className="text-xs text-destructive">{errs.android}</p> : null}</div>
              <div className="grid gap-1.5 sm:col-span-2"><Label htmlFor="ad-ios">iOS unit ID (optional)</Label><Input id="ad-ios" className="font-mono" value={edit.iosUnitId} onChange={(e) => setEdit({ ...edit, iosUnitId: e.target.value.trim() })} />{errs.ios ? <p className="text-xs text-destructive">{errs.ios}</p> : null}</div>
              <div className="grid gap-1.5"><Label htmlFor="ad-cap">Most per learner per day</Label><Input id="ad-cap" inputMode="numeric" placeholder="No cap" value={edit.dailyCap} onChange={(e) => setEdit({ ...edit, dailyCap: e.target.value.replace(/\D/g, '').slice(0, 3) })} /></div>
              <div className="grid gap-1.5"><Label htmlFor="ad-gap">Seconds between showings</Label><Input id="ad-gap" inputMode="numeric" placeholder="None" value={edit.minIntervalSec} onChange={(e) => setEdit({ ...edit, minIntervalSec: e.target.value.replace(/\D/g, '').slice(0, 5) })} /></div>
              <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-2"><Checkbox checked={edit.isEnabled} onCheckedChange={(x) => setEdit({ ...edit, isEnabled: Boolean(x) })} /> Show in the app</label>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button>
              <Button disabled={Object.values(errs).some(Boolean) || edit.name.trim().length < 2 || edit.screen.trim().length < 2 || crud.save.isPending} onClick={() => crud.save.mutate({ id: edit.id, body: toBody(edit) }, { onSuccess: () => setEdit(null) })}>Save placement</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
      {del.dialog}
    </PermissionGate>
  );
}

// ── Banners ────────────────────────────────────────────────────────────────
type BannerForm = { id?: string; title: ReturnType<typeof text3>; imageUrl: string; linkUrl: string; sortOrder: string; startsAt: string; endsAt: string; isActive: boolean };
const toLocalInput = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');

export function BannersPage() {
  const q = useBanners();
  const crud = useBannerCrud();
  const del = useDelete(crud.remove);
  const [edit, setEdit] = useState<BannerForm | null>(null);
  const upload = async (file: File) => {
    try {
      const { url } = await uploadPlatformMedia(file);
      if (!url) throw new Error('The file was stored but has no link');
      // A signed link stops working within the hour, so it must not be saved on a banner.
      if (url.includes('X-Amz-')) throw new Error('The server has no permanent image link. Set PUBLIC_API_URL on the API.');
      setEdit((current) => (current ? { ...current, imageUrl: url } : current));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Upload failed');
    }
  };
  const live = (b: Banner) => b.isActive && (!b.startsAt || new Date(b.startsAt) <= new Date()) && (!b.endsAt || new Date(b.endsAt) >= new Date());
  const errs = edit
    ? {
        title: edit.title.en.trim() ? '' : 'English title is required',
        image: /^https?:\/\//.test(edit.imageUrl) ? '' : 'Image link must start with https://',
        link: !edit.linkUrl || /^(https?:\/\/|\/)/.test(edit.linkUrl) ? '' : 'A web link or an app path like /premium',
        dates: edit.startsAt && edit.endsAt && edit.startsAt >= edit.endsAt ? 'Must end after it starts' : '',
      }
    : {};
  return (
    <PermissionGate permission="banner.manage" page>
      <PageHeader title="Banners" description="Promo banners on the app's home screen, in order." actions={<Button size="sm" onClick={() => setEdit({ title: text3(), imageUrl: '', linkUrl: '', sortOrder: '0', startsAt: '', endsAt: '', isActive: true })}><PlusIcon /> New banner</Button>} />
      <ListCard q={q} empty={{ icon: ImageIcon, title: 'No banners', description: 'Add one for an offer, a new course or an exam date.' }}>
        {(rows: Banner[]) => (
          <Table>
            <TableHeader><TableRow><TableHead>Banner</TableHead><TableHead>Link</TableHead><TableHead>Shows</TableHead><TableHead className="text-right">Order</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {rows.map((b) => (
                <TableRow key={b.id}>
                  <TableCell><div className="flex items-center gap-3"><img src={b.imageUrl} alt="" className="h-10 w-20 rounded-md border object-cover" /><span className="font-semibold">{localized(b.title)}</span></div></TableCell>
                  <TableCell className="max-w-48 truncate text-xs">{b.linkUrl ?? '—'}</TableCell>
                  <TableCell className="text-xs">{b.startsAt ? formatDateTime(b.startsAt) : 'Now'} → {b.endsAt ? formatDateTime(b.endsAt) : 'No end'}</TableCell>
                  <TableCell className="text-right tabular">{b.sortOrder}</TableCell>
                  <TableCell><Badge variant={live(b) ? 'success' : 'secondary'}>{live(b) ? 'Live' : b.isActive ? 'Not in dates' : 'Off'}</Badge></TableCell>
                  <TableCell><RowActions label={localized(b.title)} onEdit={() => setEdit({ id: b.id, title: text3(b.title), imageUrl: b.imageUrl, linkUrl: b.linkUrl ?? '', sortOrder: String(b.sortOrder), startsAt: toLocalInput(b.startsAt), endsAt: toLocalInput(b.endsAt), isActive: b.isActive })} onDelete={() => del.ask(b.id, localized(b.title))} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </ListCard>
      {edit ? (
        <Dialog open onOpenChange={(o) => !o && setEdit(null)}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader><DialogTitle>{edit.id ? 'Edit banner' : 'New banner'}</DialogTitle><DialogDescription>Upload a wide image (about 2.4:1), or paste a link to one.</DialogDescription></DialogHeader>
            <div className="grid gap-3 sm:grid-cols-2">
              {(['en', 'ml', 'hi'] as const).map((l) => (
                <div key={l} className="grid gap-1.5 sm:col-span-2">
                  <Label htmlFor={`bn-title-${l}`}>Title ({l === 'en' ? 'English, required' : l === 'ml' ? 'Malayalam' : 'Hindi'})</Label>
                  <Input id={`bn-title-${l}`} value={edit.title[l]} onChange={(e) => setEdit({ ...edit, title: { ...edit.title, [l]: e.target.value } })} />
                  {l === 'en' && errs.title ? <p className="text-xs text-destructive">{errs.title}</p> : null}
                </div>
              ))}
              <div className="grid gap-1.5 sm:col-span-2"><Label htmlFor="bn-img">Image link</Label><Input id="bn-img" value={edit.imageUrl} onChange={(e) => setEdit({ ...edit, imageUrl: e.target.value.trim() })} placeholder="https://" />
                <Input type="file" accept="image/png,image/jpeg,image/webp" aria-label="Upload banner image" onChange={(e) => { const file = e.target.files?.[0]; if (file) void upload(file); }} />
                {edit.imageUrl && !errs.image ? <img src={edit.imageUrl} alt="Banner preview" className="max-h-32 rounded-md border object-cover" /> : null}
                {errs.image ? <p className="text-xs text-destructive">{errs.image}</p> : null}</div>
              <div className="grid gap-1.5 sm:col-span-2"><Label htmlFor="bn-link">Opens</Label><Input id="bn-link" value={edit.linkUrl} onChange={(e) => setEdit({ ...edit, linkUrl: e.target.value.trim() })} placeholder="/premium or https://" />{errs.link ? <p className="text-xs text-destructive">{errs.link}</p> : null}</div>
              <div className="grid gap-1.5"><Label htmlFor="bn-from">Starts</Label><Input id="bn-from" type="datetime-local" value={edit.startsAt} onChange={(e) => setEdit({ ...edit, startsAt: e.target.value })} /></div>
              <div className="grid gap-1.5"><Label htmlFor="bn-to">Ends</Label><Input id="bn-to" type="datetime-local" value={edit.endsAt} onChange={(e) => setEdit({ ...edit, endsAt: e.target.value })} />{errs.dates ? <p className="text-xs text-destructive">{errs.dates}</p> : null}</div>
              <div className="grid gap-1.5"><Label htmlFor="bn-order">Order</Label><Input id="bn-order" inputMode="numeric" value={edit.sortOrder} onChange={(e) => setEdit({ ...edit, sortOrder: e.target.value.replace(/\D/g, '').slice(0, 3) })} /></div>
              <label className="flex items-center gap-2 self-end text-sm font-semibold"><Checkbox checked={edit.isActive} onCheckedChange={(x) => setEdit({ ...edit, isActive: Boolean(x) })} /> On</label>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button>
              <Button
                disabled={Object.values(errs).some(Boolean) || crud.save.isPending}
                onClick={() => crud.save.mutate({
                  id: edit.id,
                  body: {
                    title: compact(edit.title), imageUrl: edit.imageUrl, linkUrl: edit.linkUrl || null, isActive: edit.isActive, sortOrder: Number(edit.sortOrder || 0),
                    startsAt: edit.startsAt ? new Date(edit.startsAt).toISOString() : null, endsAt: edit.endsAt ? new Date(edit.endsAt).toISOString() : null,
                  },
                }, { onSuccess: () => setEdit(null) })}
              >
                Save banner
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
      {del.dialog}
    </PermissionGate>
  );
}

// ── Affiliates ─────────────────────────────────────────────────────────────
type AffForm = { id?: string; name: string; url: string; partner: string; commissionPct: string; isActive: boolean };

export function AffiliatesPage() {
  const q = useAffiliates();
  const crud = useAffiliateCrud();
  const [edit, setEdit] = useState<AffForm | null>(null);
  const [report, setReport] = useState<Affiliate | null>(null);
  const urlOk = edit ? /^https?:\/\//.test(edit.url) : true;
  return (
    <PermissionGate permission="affiliate.manage" page>
      <PageHeader title="Affiliate links" description="Partner products learners can open from the app, with click reports." actions={<Button size="sm" onClick={() => setEdit({ name: '', url: '', partner: '', commissionPct: '0', isActive: true })}><PlusIcon /> New link</Button>} />
      <ListCard q={q} empty={{ icon: LinkIcon, title: 'No affiliate links', description: 'Add books, courses or tools you earn commission on.' }}>
        {(rows: Affiliate[]) => (
          <Table>
            <TableHeader><TableRow><TableHead>Product</TableHead><TableHead>Partner</TableHead><TableHead className="text-right">Commission</TableHead><TableHead className="text-right">Clicks</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {rows.map((a) => (
                <TableRow key={a.id}>
                  <TableCell><span className="font-semibold">{a.name}</span><span className="block max-w-72 truncate text-xs text-muted-foreground">{a.url}</span></TableCell>
                  <TableCell>{a.partner ?? '—'}</TableCell>
                  <TableCell className="text-right tabular">{Number(a.commissionPct)}%</TableCell>
                  <TableCell className="text-right tabular">{a.clickCount.toLocaleString('en-IN')}</TableCell>
                  <TableCell><Badge variant={a.isActive ? 'success' : 'secondary'}>{a.isActive ? 'Active' : 'Off'}</Badge></TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon-sm" aria-label={`Clicks for ${a.name}`} onClick={() => setReport(a)}><BarChart3Icon /></Button>
                      <Button variant="ghost" size="icon-sm" aria-label={`Edit ${a.name}`} onClick={() => setEdit({ id: a.id, name: a.name, url: a.url, partner: a.partner ?? '', commissionPct: String(Number(a.commissionPct)), isActive: a.isActive })}><PencilIcon /></Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </ListCard>
      {edit ? (
        <Dialog open onOpenChange={(o) => !o && setEdit(null)}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader><DialogTitle>{edit.id ? `Edit ${edit.name}` : 'New affiliate link'}</DialogTitle><DialogDescription>Clicks from the app are counted per day.</DialogDescription></DialogHeader>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5 sm:col-span-2"><Label htmlFor="af-name">Product</Label><Input id="af-name" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
              <div className="grid gap-1.5 sm:col-span-2"><Label htmlFor="af-url">Link</Label><Input id="af-url" value={edit.url} onChange={(e) => setEdit({ ...edit, url: e.target.value.trim() })} placeholder="https://" />{!urlOk ? <p className="text-xs text-destructive">Start with https://</p> : null}</div>
              <div className="grid gap-1.5"><Label htmlFor="af-partner">Partner</Label><Input id="af-partner" value={edit.partner} onChange={(e) => setEdit({ ...edit, partner: e.target.value })} placeholder="e.g. Amazon" /></div>
              <div className="grid gap-1.5"><Label htmlFor="af-pct">Commission %</Label><Input id="af-pct" inputMode="decimal" value={edit.commissionPct} onChange={(e) => setEdit({ ...edit, commissionPct: e.target.value.replace(/[^\d.]/g, '').slice(0, 5) })} /></div>
              <label className="flex items-center gap-2 text-sm font-semibold"><Checkbox checked={edit.isActive} onCheckedChange={(x) => setEdit({ ...edit, isActive: Boolean(x) })} /> Active</label>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button>
              <Button
                disabled={edit.name.trim().length < 2 || !urlOk || !(Number(edit.commissionPct) >= 0 && Number(edit.commissionPct) <= 100) || crud.save.isPending}
                onClick={() => crud.save.mutate({ id: edit.id, method: 'PATCH', body: { name: edit.name.trim(), url: edit.url, partner: edit.partner.trim() || null, commissionPct: Number(edit.commissionPct || 0), isActive: edit.isActive } }, { onSuccess: () => setEdit(null) })}
              >
                Save link
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
      {report ? <ClicksDialog affiliate={report} onClose={() => setReport(null)} /> : null}
    </PermissionGate>
  );
}

function ClicksDialog({ affiliate, onClose }: { affiliate: Affiliate; onClose: () => void }) {
  const today = new Date().toISOString().slice(0, 10);
  const [from, setFrom] = useState(new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10));
  const [to, setTo] = useState(today);
  const r = useAffiliateClicks(affiliate.id, from, to);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader><DialogTitle>Clicks: {affiliate.name}</DialogTitle><DialogDescription>Per day, India time.</DialogDescription></DialogHeader>
        <div className="flex flex-wrap items-end gap-2">
          <div className="grid gap-1"><Label htmlFor="ck-from">From</Label><Input id="ck-from" type="date" className="h-8 w-40" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></div>
          <div className="grid gap-1"><Label htmlFor="ck-to">To</Label><Input id="ck-to" type="date" className="h-8 w-40" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} /></div>
          {r.data ? <p className="ml-auto text-sm"><span className="font-semibold tabular">{r.data.total.toLocaleString('en-IN')}</span> clicks in range · {r.data.affiliate.totalClicks.toLocaleString('en-IN')} all time</p> : null}
        </div>
        {r.isError ? <ErrorState error={r.error} onRetry={() => r.refetch()} /> : r.isPending ? <Skeleton className="h-56" /> : !r.data.days.length ? (
          <EmptyState icon={BarChart3Icon} title="No clicks in this range" description="Try a wider date range." />
        ) : (
          <div className="h-56" role="img" aria-label={`Clicks per day, ${r.data.total} in total`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={r.data.days}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="day" tickFormatter={(d: string) => d.slice(5)} stroke="var(--muted-foreground)" fontSize={12} />
                <YAxis allowDecimals={false} stroke="var(--muted-foreground)" fontSize={12} width={32} />
                <Tooltip contentStyle={{ background: 'var(--popover)', border: '1px solid var(--border)', borderRadius: 8 }} />
                <Bar dataKey="clicks" name="Clicks" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
