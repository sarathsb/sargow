import type { ColumnDef } from '@tanstack/react-table';
import { useMemo, useState } from 'react';
import { DataTable } from '@/components/common/data-table/DataTable';
import { useListParams } from '@/components/common/data-table/useListParams';
import { PermissionGate } from '@/components/common/PermissionGate';
import { PageHeader } from '@/components/common/states';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/menus';
import { Badge } from '@/components/ui/misc';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/overlays';
import { formatDateTime } from '@/lib/utils';
import { useAuditFacets, useAuditLogs, type AuditLogRow } from '../api';

const ALL = '__all';

function actorName(r: AuditLogRow) {
  return r.actor?.displayName || r.actor?.email || 'System';
}

function FacetSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string | undefined;
  options: string[];
  onChange: (v: string | null) => void;
}) {
  return (
    <Select value={value ?? ALL} onValueChange={(v) => onChange(v === ALL ? null : v)}>
      <SelectTrigger className="h-8 w-40" aria-label={label}>
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>All {label.toLowerCase()}s</SelectItem>
        {options.map((o) => (
          <SelectItem key={o} value={o}>
            {o}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** ISO date (yyyy-mm-dd) ↔ the API's ISO-8601 from/to bounds, in the admin's local day. */
function dayBound(day: string, end: boolean) {
  return new Date(`${day}T${end ? '23:59:59.999' : '00:00:00'}`).toISOString();
}

export function AuditLogPage() {
  const list = useListParams({ limit: 25, sort: { field: 'createdAt', dir: 'desc' } });
  const { params } = list;
  const logs = useAuditLogs(params);
  const facets = useAuditFacets();
  const [open, setOpen] = useState<AuditLogRow | null>(null);

  const fromDay = params.filters.from ? new Date(params.filters.from).toLocaleDateString('en-CA') : '';
  const toDay = params.filters.to ? new Date(params.filters.to).toLocaleDateString('en-CA') : '';

  const columns = useMemo<ColumnDef<AuditLogRow, unknown>[]>(
    () => [
      {
        id: 'createdAt',
        accessorFn: (r) => r.createdAt,
        header: 'When',
        meta: { label: 'When', sortField: 'createdAt', className: 'w-44', csv: (r) => r.createdAt },
        cell: ({ row }) => <span className="tabular whitespace-nowrap">{formatDateTime(row.original.createdAt)}</span>,
      },
      {
        id: 'actor',
        accessorFn: actorName,
        header: 'Who',
        meta: { label: 'Who', csv: (r) => r.actor?.email ?? 'System' },
        cell: ({ row }) => (
          <span className="block max-w-56 truncate" title={row.original.actor?.email ?? undefined}>
            {actorName(row.original)}
          </span>
        ),
      },
      {
        id: 'action',
        accessorFn: (r) => r.action,
        header: 'Action',
        meta: { label: 'Action', sortField: 'action' },
        cell: ({ row }) => <Badge variant="secondary" className="font-mono">{row.original.action}</Badge>,
      },
      {
        id: 'entityType',
        accessorFn: (r) => r.entityType,
        header: 'Record',
        meta: { label: 'Record type', sortField: 'entityType' },
      },
      {
        id: 'entityId',
        accessorFn: (r) => r.entityId,
        header: 'Record ID',
        meta: { label: 'Record ID' },
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted-foreground" title={row.original.entityId}>
            {row.original.entityId.slice(0, 8)}…
          </span>
        ),
      },
      {
        id: 'organization',
        accessorFn: (r) => r.organization?.name ?? '',
        header: 'Institute',
        meta: { label: 'Institute' },
        cell: ({ row }) => row.original.organization?.name ?? <span className="text-muted-foreground">Platform</span>,
      },
      {
        id: 'ipAddress',
        accessorFn: (r) => r.ipAddress ?? '',
        header: 'IP',
        meta: { label: 'IP address' },
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.ipAddress ?? '—'}</span>,
      },
    ],
    [],
  );

  return (
    <PermissionGate permission="audit.read" page>
      <PageHeader title="Audit log" description="Every change staff make to platform and institute data, newest first." />
      <DataTable
        tableKey="audit-logs"
        columns={columns}
        data={logs.data}
        isPending={logs.isPending}
        error={logs.error}
        onRetry={() => logs.refetch()}
        list={list}
        getRowId={(r) => r.id}
        searchPlaceholder="Search action, record or email"
        onRowClick={setOpen}
        savedViews
        empty={{ title: 'No audit entries yet', description: 'Changes staff make will appear here.' }}
        filters={
          <>
            <FacetSelect
              label="Action"
              value={params.filters.action}
              options={facets.data?.actions ?? []}
              onChange={(v) => list.setFilter('action', v)}
            />
            <FacetSelect
              label="Record type"
              value={params.filters.entityType}
              options={facets.data?.entityTypes ?? []}
              onChange={(v) => list.setFilter('entityType', v)}
            />
            <Input
              type="date"
              aria-label="From date"
              className="h-8 w-36"
              value={fromDay}
              max={toDay || undefined}
              onChange={(e) => list.setFilter('from', e.target.value ? dayBound(e.target.value, false) : null)}
            />
            <span className="text-xs text-muted-foreground">to</span>
            <Input
              type="date"
              aria-label="To date"
              className="h-8 w-36"
              value={toDay}
              min={fromDay || undefined}
              onChange={(e) => list.setFilter('to', e.target.value ? dayBound(e.target.value, true) : null)}
            />
          </>
        }
      />

      <Dialog open={Boolean(open)} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="sm:max-w-3xl">
          {open ? (
            <>
              <DialogHeader>
                <DialogTitle className="font-mono">{open.action}</DialogTitle>
                <DialogDescription>
                  {actorName(open)} · {formatDateTime(open.createdAt)} · {open.entityType} {open.entityId}
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-3 sm:grid-cols-2">
                {(['before', 'after'] as const).map((k) => (
                  <div key={k} className="min-w-0">
                    <p className="mb-1 text-xs font-semibold text-muted-foreground uppercase">{k}</p>
                    <pre className="max-h-80 overflow-auto rounded-md border bg-muted p-3 text-xs">
                      {open[k] === null || open[k] === undefined ? '—' : JSON.stringify(open[k], null, 2)}
                    </pre>
                  </div>
                ))}
              </div>
              {open.userAgent ? <p className="text-xs break-all text-muted-foreground">{open.userAgent}</p> : null}
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </PermissionGate>
  );
}
