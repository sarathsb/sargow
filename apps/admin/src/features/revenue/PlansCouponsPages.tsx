import { CheckIcon, CloudUploadIcon, PencilIcon, PlusIcon, TicketPercentIcon } from 'lucide-react';
import { useState } from 'react';
import { PermissionGate } from '@/components/common/PermissionGate';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Checkbox, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/menus';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/overlays';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { usePermission } from '@/lib/session';
import { cn, formatDateTime, localized } from '@/lib/utils';
import { type Coupon, FEATURES, inr, type Plan, useCoupons, usePlanMutations, usePlans, useSaveCoupon } from './api';

const PERIOD = { month: 'month', quarter: '3 months', year: 'year' } as const;
const DAYS = { month: 30, quarter: 90, year: 365 } as const;

type PlanForm = { id?: string; code: string; nameEn: string; nameMl: string; nameHi: string; descEn: string; price: string; interval: Plan['interval']; durationDays: string; features: Record<string, boolean>; allowAutopay: boolean; isActive: boolean; sortOrder: string };

const toForm = (p?: Plan): PlanForm => ({
  id: p?.id,
  code: p?.code ?? '',
  nameEn: p?.name.en ?? '',
  nameMl: p?.name.ml ?? '',
  nameHi: p?.name.hi ?? '',
  descEn: p?.description?.en ?? '',
  price: p ? String(p.priceInPaise / 100) : '',
  interval: p?.interval ?? 'month',
  durationDays: p ? String(p.durationDays) : '30',
  features: p?.features ?? { premiumQuizzes: true, premiumMaterials: true, adFree: true },
  allowAutopay: p?.allowAutopay ?? true,
  isActive: p?.isActive ?? true,
  sortOrder: p ? String(p.sortOrder) : '0',
});

function PlanDialog({ plan, onClose }: { plan: PlanForm; onClose: () => void }) {
  const [f, setF] = useState(plan);
  const { save } = usePlanMutations();
  const price = Number(f.price);
  const errors = {
    code: !/^[a-z0-9_]{2,40}$/.test(f.code) ? 'Lowercase letters, digits or _' : '',
    nameEn: !f.nameEn.trim() ? 'English name is required' : '',
    price: !(price >= 1) ? 'At least ₹1' : '',
    durationDays: !(Number(f.durationDays) >= 1) ? 'At least 1 day' : '',
  };
  const valid = !Object.values(errors).some(Boolean);
  const submit = () =>
    save.mutate(
      {
        id: f.id,
        body: {
          ...(f.id ? {} : { code: f.code }),
          name: Object.fromEntries(Object.entries({ en: f.nameEn, ml: f.nameMl, hi: f.nameHi }).filter(([, v]) => v.trim())),
          description: f.descEn.trim() ? { en: f.descEn.trim() } : f.id ? null : undefined,
          priceInPaise: Math.round(price * 100),
          interval: f.interval,
          durationDays: Number(f.durationDays),
          features: f.features,
          allowAutopay: f.allowAutopay,
          isActive: f.isActive,
          sortOrder: Number(f.sortOrder) || 0,
        },
      },
      { onSuccess: onClose },
    );
  const field = (id: keyof PlanForm, label: string, extra?: Partial<React.ComponentProps<typeof Input>>) => (
    <div className="grid gap-1.5">
      <Label htmlFor={`plan-${id}`}>{label}</Label>
      <Input id={`plan-${id}`} value={f[id] as string} onChange={(e) => setF({ ...f, [id]: e.target.value })} aria-invalid={Boolean(errors[id as keyof typeof errors])} {...extra} />
      {errors[id as keyof typeof errors] ? <p className="text-xs text-destructive">{errors[id as keyof typeof errors]}</p> : null}
    </div>
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{f.id ? 'Edit plan' : 'New plan'}</DialogTitle>
          <DialogDescription>Changing the price or period needs a new Razorpay sync before auto-pay works again. Learners already on auto-pay keep their old price.</DialogDescription>
        </DialogHeader>
        <div className="grid max-h-[65vh] gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
          {field('code', 'Code', { disabled: Boolean(f.id), placeholder: 'e.g. monthly_pro' })}
          {field('price', 'Price (₹)', { inputMode: 'decimal' })}
          {field('nameEn', 'Name (English)')}
          {field('nameMl', 'Name (Malayalam)', { lang: 'ml' })}
          {field('nameHi', 'Name (Hindi)', { lang: 'hi' })}
          <div className="grid gap-1.5">
            <Label htmlFor="plan-interval">Billing period</Label>
            <Select value={f.interval} onValueChange={(v) => setF({ ...f, interval: v as Plan['interval'], durationDays: String(DAYS[v as Plan['interval']]) })}>
              <SelectTrigger id="plan-interval"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="month">Monthly</SelectItem>
                <SelectItem value="quarter">Every 3 months</SelectItem>
                <SelectItem value="year">Yearly</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {field('durationDays', 'Days of access per payment', { inputMode: 'numeric' })}
          {field('sortOrder', 'Order in the app', { inputMode: 'numeric' })}
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="plan-desc">Short description (English)</Label>
            <Textarea id="plan-desc" rows={2} value={f.descEn} onChange={(e) => setF({ ...f, descEn: e.target.value })} />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label>Includes</Label>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {FEATURES.map((x) => (
                <label key={x.key} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={Boolean(f.features[x.key])} onCheckedChange={(c) => setF({ ...f, features: { ...f.features, [x.key]: Boolean(c) } })} />
                  {x.label}
                </label>
              ))}
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold"><Checkbox checked={f.allowAutopay} onCheckedChange={(c) => setF({ ...f, allowAutopay: Boolean(c) })} /> Offer auto-pay</label>
          <label className="flex items-center gap-2 text-sm font-semibold"><Checkbox checked={f.isActive} onCheckedChange={(c) => setF({ ...f, isActive: Boolean(c) })} /> On sale</label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={!valid || save.isPending} onClick={submit}>Save plan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PlansPage() {
  const plans = usePlans();
  const { sync } = usePlanMutations();
  const canManage = usePermission('plan.manage');
  const [edit, setEdit] = useState<PlanForm | null>(null);
  return (
    <PermissionGate permission="subscription.read" page>
      <PageHeader
        title="Plans"
        description="What learners can buy, at what price. Learners choose to pay once or set up auto-pay."
        actions={canManage ? <Button size="sm" onClick={() => setEdit(toForm())}><PlusIcon /> New plan</Button> : null}
      />
      {plans.isError ? (
        <ErrorState error={plans.error} onRetry={() => plans.refetch()} />
      ) : plans.isPending ? (
        <Skeleton className="h-48" />
      ) : !plans.data.length ? (
        <EmptyState title="No plans yet" description="Create the first plan learners can buy." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[...plans.data].sort((a, b) => Number(b.isActive) - Number(a.isActive)).map((p) => (
            <Card key={p.id} className={cn('flex flex-col p-5', !p.isActive && 'opacity-70')}>
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-lg font-bold">{localized(p.name)}</p>
                  <p className="text-xs text-muted-foreground">{p.code}</p>
                </div>
                {!p.isActive ? <Badge variant="secondary">Off sale</Badge> : null}
              </div>
              <p className="mt-3 text-3xl font-bold tabular">
                {inr(p.priceInPaise)}
                <span className="text-sm font-medium text-muted-foreground"> / {PERIOD[p.interval]}</span>
              </p>
              <p className="text-xs text-muted-foreground">{p.durationDays} days of access per payment</p>
              <ul className="mt-3 grid gap-1 text-sm">
                {FEATURES.filter((x) => p.features?.[x.key]).map((x) => (
                  <li key={x.key} className="flex items-center gap-1.5"><CheckIcon className="size-4 text-success" /> {x.label}</li>
                ))}
              </ul>
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-3 text-xs">
                <span className="tabular"><strong>{p.activeSubscribers}</strong> active</span>
                {p.allowAutopay ? (
                  p.razorpayPlanId ? <Badge variant="success">Auto-pay ready</Badge> : <Badge variant="warning">Auto-pay needs sync</Badge>
                ) : (
                  <Badge variant="outline">One-time only</Badge>
                )}
                {canManage ? (
                  <span className="ml-auto flex gap-1">
                    {p.allowAutopay && !p.razorpayPlanId ? (
                      <Button size="sm" variant="outline" disabled={sync.isPending} onClick={() => sync.mutate(p.id)}><CloudUploadIcon /> Sync</Button>
                    ) : null}
                    <Button size="sm" variant="ghost" onClick={() => setEdit(toForm(p))} aria-label={`Edit ${localized(p.name)}`}><PencilIcon /></Button>
                  </span>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      )}
      {edit ? <PlanDialog plan={edit} onClose={() => setEdit(null)} /> : null}
    </PermissionGate>
  );
}

/** "2026-12-25T18:30" in the browser's time zone, for a datetime-local input. */
const toLocalInput = (iso: string | null | undefined) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const fromLocalInput = (s: string) => (s ? new Date(s).toISOString() : null);

type CouponForm = { id?: string; code: string; description: string; discountType: 'PERCENT' | 'FLAT'; value: string; maxUses: string; startsAt: string; endsAt: string; isActive: boolean };

function CouponDialog({ c, onClose }: { c: CouponForm; onClose: () => void }) {
  const [f, setF] = useState(c);
  const save = useSaveCoupon();
  const v = Number(f.value);
  const valueError = f.discountType === 'PERCENT' ? (v >= 1 && v <= 100 ? '' : '1 to 100') : v >= 1 && v <= 999 ? '' : '₹1 to ₹999';
  const codeError = /^[A-Z0-9]{3,20}$/.test(f.code) ? '' : '3–20 capital letters or digits';
  const day = fromLocalInput;
  const rangeError = f.startsAt && f.endsAt && new Date(f.endsAt) <= new Date(f.startsAt) ? 'Valid until must be after valid from' : '';
  /** Quick end dates counted from the start (or now). */
  const endIn = (days: number) => {
    const from = f.startsAt ? new Date(f.startsAt) : new Date();
    const end = new Date(from.getTime() + days * 86_400_000);
    end.setHours(23, 59, 0, 0);
    setF({ ...f, endsAt: toLocalInput(end.toISOString()) });
  };
  const submit = () =>
    save.mutate(
      {
        id: f.id,
        body: f.id
          ? { description: f.description || null, isActive: f.isActive, maxUses: f.maxUses ? Number(f.maxUses) : null, startsAt: day(f.startsAt), endsAt: day(f.endsAt) }
          : {
              code: f.code,
              description: f.description || undefined,
              discountType: f.discountType,
              // Flat discounts are sent in rupees (the API reads values under 1000 as rupees).
              discountValue: v,
              ...(f.maxUses ? { maxUses: Number(f.maxUses) } : {}),
              ...(f.startsAt ? { startsAt: day(f.startsAt) } : {}),
              ...(f.endsAt ? { endsAt: day(f.endsAt) } : {}),
            },
      },
      { onSuccess: onClose },
    );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{f.id ? `Edit ${f.code}` : 'New coupon'}</DialogTitle>
          <DialogDescription>Coupons apply to one-time payments only, not auto-pay.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="cp-code">Code</Label>
            <Input id="cp-code" disabled={Boolean(f.id)} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase().replace(/\s/g, '') })} />
            {!f.id && codeError ? <p className="text-xs text-destructive">{codeError}</p> : null}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="cp-type">Discount</Label>
            <div className="flex gap-2">
              <Select value={f.discountType} onValueChange={(t) => setF({ ...f, discountType: t as CouponForm['discountType'] })} disabled={Boolean(f.id)}>
                <SelectTrigger id="cp-type" className="w-28"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="PERCENT">% off</SelectItem><SelectItem value="FLAT">₹ off</SelectItem></SelectContent>
              </Select>
              <Input aria-label="Discount value" inputMode="numeric" disabled={Boolean(f.id)} value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} />
            </div>
            {!f.id && valueError ? <p className="text-xs text-destructive">{valueError}</p> : null}
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="cp-desc">Note (staff only)</Label>
            <Input id="cp-desc" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
          </div>
          <div className="grid gap-1.5"><Label htmlFor="cp-max">Total uses (empty = unlimited)</Label><Input id="cp-max" inputMode="numeric" value={f.maxUses} onChange={(e) => setF({ ...f, maxUses: e.target.value.replace(/\D/g, '') })} /></div>
          <div className="grid gap-1.5"><Label htmlFor="cp-start">Valid from (empty = starts now)</Label><Input id="cp-start" type="datetime-local" value={f.startsAt} onChange={(e) => setF({ ...f, startsAt: e.target.value })} /></div>
          <div className="grid gap-1.5">
            <Label htmlFor="cp-end">Valid until (empty = never ends)</Label>
            <Input id="cp-end" type="datetime-local" value={f.endsAt} onChange={(e) => setF({ ...f, endsAt: e.target.value })} />
            <div className="flex flex-wrap gap-1.5">
              {[['7 days', 7], ['30 days', 30], ['90 days', 90]].map(([label, n]) => (
                <Button key={label} type="button" size="sm" variant="outline" onClick={() => endIn(n as number)}>{label}</Button>
              ))}
              <Button type="button" size="sm" variant="ghost" onClick={() => setF({ ...f, endsAt: '' })}>No expiry</Button>
            </div>
          </div>
          {rangeError ? <p className="text-xs text-destructive sm:col-span-2">{rangeError}</p> : null}
          <label className="flex items-center gap-2 self-end text-sm font-semibold"><Checkbox checked={f.isActive} onCheckedChange={(x) => setF({ ...f, isActive: Boolean(x) })} disabled={!f.id} /> Active (customers can use it)</label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={save.isPending || Boolean(rangeError) || (!f.id && Boolean(codeError || valueError))} onClick={submit}>Save coupon</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const couponValue = (c: Coupon) => {
  const n = Number(c.discountValue);
  if (c.discountType.toUpperCase().startsWith('PERCENT')) return `${n}% off`;
  return `${inr(n >= 1000 ? n : n * 100)} off`;
};

export function CouponsPage() {
  const coupons = useCoupons();
  const toggle = useSaveCoupon();
  const canManage = usePermission('coupon.manage');
  const [edit, setEdit] = useState<CouponForm | null>(null);
  const blank: CouponForm = { code: '', description: '', discountType: 'PERCENT', value: '10', maxUses: '', startsAt: '', endsAt: '', isActive: true };
  return (
    <PermissionGate permission="coupon.manage" page>
      <PageHeader
        title="Coupons"
        description="Promo codes for one-time plan purchases."
        actions={canManage ? <Button size="sm" onClick={() => setEdit(blank)}><PlusIcon /> New coupon</Button> : null}
      />
      <Card className="overflow-hidden">
        {coupons.isError ? (
          <ErrorState error={coupons.error} onRetry={() => coupons.refetch()} />
        ) : coupons.isPending ? (
          <Skeleton className="m-3 h-40" />
        ) : !coupons.data.length ? (
          <EmptyState icon={TicketPercentIcon} title="No coupons yet" description="Create one for a launch or festival offer." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow><TableHead>Code</TableHead><TableHead>Discount</TableHead><TableHead className="text-right">Used</TableHead><TableHead>Valid</TableHead><TableHead>Status</TableHead><TableHead /></TableRow>
            </TableHeader>
            <TableBody>
              {coupons.data.map((c) => {
                const expired = c.endsAt && new Date(c.endsAt) < new Date();
                const usedUp = c.maxUses !== null && c.usedCount >= c.maxUses;
                return (
                  <TableRow key={c.id}>
                    <TableCell><span className="font-mono font-semibold">{c.code}</span>{c.description ? <span className="block text-xs text-muted-foreground">{c.description}</span> : null}</TableCell>
                    <TableCell>{couponValue(c)}</TableCell>
                    <TableCell className="text-right tabular">{c.usedCount}{c.maxUses !== null ? ` / ${c.maxUses}` : ''}</TableCell>
                    <TableCell className="text-xs">{c.startsAt ? formatDateTime(c.startsAt) : 'Now'} → {c.endsAt ? formatDateTime(c.endsAt) : 'No end'}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                      {canManage ? (
                        <button
                          type="button"
                          role="switch"
                          aria-checked={c.isActive}
                          aria-label={`${c.code} active`}
                          disabled={toggle.isPending}
                          onClick={() => toggle.mutate({ id: c.id, body: { isActive: !c.isActive } })}
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${c.isActive ? 'bg-primary' : 'bg-muted-foreground/30'}`}
                        >
                          <span className={`inline-block size-4 rounded-full bg-background shadow transition-transform ${c.isActive ? 'translate-x-4' : 'translate-x-0.5'}`} />
                        </button>
                      ) : null}
                      <Badge variant={!c.isActive ? 'secondary' : expired || usedUp ? 'warning' : 'success'}>{!c.isActive ? 'Off' : expired ? 'Expired' : usedUp ? 'Used up' : 'Active'}</Badge>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      {canManage ? (
                        <Button variant="ghost" size="icon-sm" aria-label={`Edit ${c.code}`} onClick={() => setEdit({ id: c.id, code: c.code, description: c.description ?? '', discountType: c.discountType.toUpperCase().startsWith('PERCENT') ? 'PERCENT' : 'FLAT', value: String(Number(c.discountValue)), maxUses: c.maxUses ? String(c.maxUses) : '', startsAt: toLocalInput(c.startsAt), endsAt: toLocalInput(c.endsAt), isActive: c.isActive })}>
                          <PencilIcon />
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>
      {edit ? <CouponDialog c={edit} onClose={() => setEdit(null)} /> : null}
    </PermissionGate>
  );
}
