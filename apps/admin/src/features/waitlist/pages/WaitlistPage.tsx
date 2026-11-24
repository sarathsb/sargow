import type { ColumnDef } from '@tanstack/react-table';
import { useMemo } from 'react';
import { DataTable } from '@/components/common/data-table/DataTable';
import { useListParams } from '@/components/common/data-table/useListParams';
import { PermissionGate } from '@/components/common/PermissionGate';
import { PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/menus';
import { Badge } from '@/components/ui/misc';
import { formatDateTime } from '@/lib/utils';
import { useSetContacted, useWaitlist, useWaitlistSummary, type WaitlistRow } from '../api';

const ALL = '__all';

const ROLES = ['student', 'parent', 'teacher', 'institution'];
const INTERESTS = ['school', 'higher-secondary', 'college', 'competitive', 'skills'];

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string | undefined;
  options: Array<[string, string]>;
  onChange: (v: string | null) => void;
}) {
  return (
    <Select value={value ?? ALL} onValueChange={(v) => onChange(v === ALL ? null : v)}>
      <SelectTrigger className="h-8 w-40" aria-label={label}>
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>All {label.toLowerCase()}s</SelectItem>
        {options.map(([v, text]) => (
          <SelectItem key={v} value={v}>
            {text}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function WaitlistPage() {
  const list = useListParams({ limit: 25, sort: { field: 'createdAt', dir: 'desc' } });
  const { params } = list;
  const signups = useWaitlist(params);
  const summary = useWaitlistSummary();
  const setContacted = useSetContacted();

  const columns = useMemo<ColumnDef<WaitlistRow, unknown>[]>(
    () => [
      {
        id: 'createdAt',
        accessorFn: (r) => r.createdAt,
        header: 'Signed up',
        meta: { label: 'Signed up', className: 'w-44', csv: (r) => r.createdAt },
        cell: ({ row }) => <span className="tabular whitespace-nowrap">{formatDateTime(row.original.createdAt)}</span>,
      },
      {
        id: 'name',
        accessorFn: (r) => r.name,
        header: 'Name',
        meta: { label: 'Name' },
        cell: ({ row }) => <span className="block max-w-56 truncate font-medium">{row.original.name}</span>,
      },
      {
        id: 'contact',
        accessorFn: (r) => r.phone ?? r.email ?? '',
        header: 'Phone / email',
        meta: { label: 'Phone / email', csv: (r) => r.phone ?? r.email ?? '' },
        cell: ({ row }) => <span className="tabular">{row.original.phone ?? row.original.email ?? '—'}</span>,
      },
      {
        id: 'role',
        accessorFn: (r) => r.role,
        header: 'I am a',
        meta: { label: 'Role' },
        cell: ({ row }) => <Badge variant="secondary">{cap(row.original.role)}</Badge>,
      },
      {
        id: 'interest',
        accessorFn: (r) => r.interest ?? '',
        header: 'Interest',
        meta: { label: 'Interest' },
        cell: ({ row }) => (row.original.interest ? cap(row.original.interest) : '—'),
      },
      {
        id: 'language',
        accessorFn: (r) => r.language,
        header: 'Language',
        meta: { label: 'Language' },
        cell: ({ row }) => (row.original.language === 'ml' ? 'Malayalam' : 'English'),
      },
      {
        id: 'source',
        accessorFn: (r) => r.utmSource ?? 'direct',
        header: 'Source',
        meta: { label: 'Source', csv: (r) => [r.utmSource ?? 'direct', r.utmCampaign].filter(Boolean).join(' / ') },
        cell: ({ row }) => (
          <span className="text-muted-foreground">
            {[row.original.utmSource ?? 'direct', row.original.utmCampaign].filter(Boolean).join(' · ')}
          </span>
        ),
      },
      {
        id: 'contacted',
        accessorFn: (r) => (r.contactedAt ? 'yes' : 'no'),
        header: 'Contacted',
        meta: { label: 'Contacted', csv: (r) => (r.contactedAt ? 'yes' : 'no') },
        cell: ({ row }) => {
          const r = row.original;
          return (
            <Button
              size="sm"
              variant={r.contactedAt ? 'secondary' : 'outline'}
              disabled={setContacted.isPending}
              onClick={(e) => {
                e.stopPropagation();
                setContacted.mutate({ id: r.id, contacted: !r.contactedAt });
              }}
            >
              {r.contactedAt ? 'Contacted ✓' : 'Mark contacted'}
            </Button>
          );
        },
      },
    ],
    [setContacted],
  );

  const s = summary.data;

  return (
    <PermissionGate permission="waitlist.read" page>
      <PageHeader
        title="Waitlist"
        description={
          s
            ? `${s.total} sign-ups from the website · ${s.last7Days} in the last 7 days · ${s.contacted} contacted.`
            : 'People who signed up on the website.'
        }
      />
      <DataTable
        tableKey="waitlist"
        columns={columns}
        data={signups.data}
        isPending={signups.isPending}
        error={signups.error}
        onRetry={() => signups.refetch()}
        list={list}
        getRowId={(r) => r.id}
        searchPlaceholder="Search name, phone or email"
        empty={{ title: 'No sign-ups yet', description: 'People who join the waitlist on sargow.in appear here.' }}
        filters={
          <>
            <FilterSelect
              label="Role"
              value={params.filters.role}
              options={ROLES.map((r): [string, string] => [r, cap(r)])}
              onChange={(v) => list.setFilter('role', v)}
            />
            <FilterSelect
              label="Interest"
              value={params.filters.interest}
              options={INTERESTS.map((r): [string, string] => [r, cap(r)])}
              onChange={(v) => list.setFilter('interest', v)}
            />
            <FilterSelect
              label="Contacted"
              value={params.filters.contacted}
              options={[
                ['no', 'Not yet'],
                ['yes', 'Contacted'],
              ]}
              onChange={(v) => list.setFilter('contacted', v)}
            />
          </>
        }
      />
    </PermissionGate>
  );
}
