import type { ColumnDef } from '@tanstack/react-table';
import { BanIcon, DownloadIcon, Loader2Icon, PauseCircleIcon, PlayCircleIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { DataTable } from '@/components/common/data-table/DataTable';
import { useListParams } from '@/components/common/data-table/useListParams';
import { PermissionGate } from '@/components/common/PermissionGate';
import { PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/menus';
import { Badge } from '@/components/ui/misc';
import { downloadFile, toQuery } from '@/lib/api';
import { usePermission } from '@/lib/session';
import { formatDateTime, timeAgo } from '@/lib/utils';
import { type UserAction, type UserRow, useBulkUserAction, userListQuery, useUserFilters, useUsers } from '../api';
import { UserActionDialog, UserStatusBadge } from '../components';

const ALL = '__all';
const LANGS: Record<string, string> = { en: 'English', ml: 'Malayalam', hi: 'Hindi' };

function FilterSelect({
  label,
  value,
  options,
  onChange,
  width = 'w-36',
}: {
  label: string;
  value: string | undefined;
  options: Array<{ value: string; label: string }>;
  onChange: (v: string | null) => void;
  width?: string;
}) {
  return (
    <Select value={value ?? ALL} onValueChange={(v) => onChange(v === ALL ? null : v)}>
      <SelectTrigger className={`h-8 ${width}`} aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{label}: all</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function UsersPage() {
  const navigate = useNavigate();
  const list = useListParams({ limit: 25 });
  const { params } = list;
  const users = useUsers(params);
  const filters = useUserFilters();
  const bulk = useBulkUserAction();
  const canAct = usePermission('user.suspend');
  const canExport = usePermission(['user.read', 'user.export']);
  const [pending, setPending] = useState<{ action: UserAction; ids: string[]; clear: () => void } | null>(null);
  const [exporting, setExporting] = useState(false);

  const columns = useMemo<ColumnDef<UserRow, unknown>[]>(
    () => [
      {
        id: 'displayName',
        accessorFn: (r) => r.displayName ?? '',
        header: 'Name',
        enableHiding: false,
        meta: { label: 'Name', sortField: 'displayName' },
        cell: ({ row }) => (
          <span className="block max-w-56">
            <span className="block truncate font-semibold">{row.original.displayName || 'No name'}</span>
            <span className="block truncate text-xs text-muted-foreground">{row.original.phone ?? ''}</span>
          </span>
        ),
      },
      {
        id: 'email',
        accessorFn: (r) => r.email ?? '',
        header: 'Email',
        meta: { label: 'Email', sortField: 'email' },
      },
      {
        id: 'status',
        accessorFn: (r) => r.status,
        header: 'Status',
        meta: { label: 'Status' },
        cell: ({ row }) => <UserStatusBadge status={row.original.status} />,
      },
      {
        id: 'plan',
        accessorFn: (r) => r.planName ?? 'Free',
        header: 'Plan',
        meta: { label: 'Plan' },
        cell: ({ row }) =>
          row.original.planName ? (
            <Badge>{row.original.planName}</Badge>
          ) : (
            <span className="text-muted-foreground">Free</span>
          ),
      },
      {
        id: 'roles',
        accessorFn: (r) => r.roles.map((x) => x.code).join(' '),
        header: 'Role',
        meta: { label: 'Role' },
        cell: ({ row }) => {
          const staff = row.original.roles.filter((r) => r.code !== 'USER' && r.code !== 'PREMIUM_USER');
          return staff.length ? (
            <span className="text-xs font-semibold">{staff.map((r) => r.name).join(', ')}</span>
          ) : (
            <span className="text-xs text-muted-foreground">Learner</span>
          );
        },
      },
      {
        id: 'locale',
        accessorFn: (r) => LANGS[r.locale] ?? r.locale,
        header: 'Language',
        meta: { label: 'Language' },
      },
      {
        id: 'createdAt',
        accessorFn: (r) => r.createdAt,
        header: 'Joined',
        meta: { label: 'Joined', sortField: 'createdAt', csv: (r) => r.createdAt },
        cell: ({ row }) => <span className="whitespace-nowrap tabular">{formatDateTime(row.original.createdAt)}</span>,
      },
      {
        id: 'lastLoginAt',
        accessorFn: (r) => r.lastLoginAt ?? '',
        header: 'Last login',
        meta: { label: 'Last login', sortField: 'lastLoginAt' },
        cell: ({ row }) =>
          row.original.lastLoginAt ? (
            <span className="whitespace-nowrap" title={formatDateTime(row.original.lastLoginAt)}>
              {timeAgo(row.original.lastLoginAt)}
            </span>
          ) : (
            <span className="text-muted-foreground">Never</span>
          ),
      },
    ],
    [],
  );

  const exportAll = async () => {
    setExporting(true);
    try {
      const { page: _p, limit: _l, ...q } = userListQuery(params);
      void _p;
      void _l;
      await downloadFile(`/admin/users/export${toQuery(q)}`, 'users.csv');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  const f = params.filters;
  return (
    <PermissionGate permission="user.read" page>
      <PageHeader
        title="Users & learners"
        description="Search every account, filter by plan or exam, and act on one or many."
        actions={
          canExport ? (
            <Button variant="outline" size="sm" onClick={exportAll} disabled={exporting}>
              {exporting ? <Loader2Icon className="animate-spin" /> : <DownloadIcon />}
              Export all matching
            </Button>
          ) : null
        }
      />
      <DataTable
        tableKey="users"
        columns={columns}
        data={users.data}
        isPending={users.isPending}
        error={users.error}
        onRetry={() => users.refetch()}
        list={list}
        getRowId={(r) => r.id}
        searchPlaceholder="Name, email or phone"
        onRowClick={(r) => navigate(`/users/${r.id}`)}
        savedViews
        empty={{ title: 'No users yet', description: 'Learners appear here as soon as they sign up in the app.' }}
        filters={
          <>
            <FilterSelect
              label="Status"
              value={f.status}
              onChange={(v) => list.setFilter('status', v)}
              options={[
                { value: 'active', label: 'Active' },
                { value: 'suspended', label: 'Suspended' },
                { value: 'banned', label: 'Banned' },
                { value: 'inactive', label: 'Inactive' },
              ]}
            />
            <FilterSelect
              label="Plan"
              value={f.plan}
              onChange={(v) => list.setFilter('plan', v)}
              options={[
                { value: 'paid', label: 'Any paid plan' },
                { value: 'free', label: 'Free' },
                ...(filters.data?.plans ?? []).map((p) => ({ value: p.id, label: p.name })),
              ]}
            />
            <FilterSelect
              label="Exam"
              width="w-40"
              value={f.examCategoryId}
              onChange={(v) => list.setFilter('examCategoryId', v)}
              options={(filters.data?.examCategories ?? []).map((c) => ({ value: c.id, label: c.name }))}
            />
            <FilterSelect
              label="Language"
              value={f.locale}
              onChange={(v) => list.setFilter('locale', v)}
              options={Object.entries(LANGS).map(([value, label]) => ({ value, label }))}
            />
            <FilterSelect
              label="Type"
              width="w-32"
              value={f.kind}
              onChange={(v) => list.setFilter('kind', v)}
              options={[
                { value: 'learner', label: 'Learners' },
                { value: 'staff', label: 'Staff' },
              ]}
            />
            <Input
              type="date"
              aria-label="Joined from"
              title="Joined from"
              className="h-8 w-36"
              value={f.joinedFrom ?? ''}
              max={f.joinedTo}
              onChange={(e) => list.setFilter('joinedFrom', e.target.value || null)}
            />
            <Input
              type="date"
              aria-label="Joined to"
              title="Joined to"
              className="h-8 w-36"
              value={f.joinedTo ?? ''}
              min={f.joinedFrom}
              onChange={(e) => list.setFilter('joinedTo', e.target.value || null)}
            />
          </>
        }
        bulkActions={
          canAct
            ? (rows, clear) => (
                <>
                  <Button size="sm" variant="outline" onClick={() => setPending({ action: 'activate', ids: rows.map((r) => r.id), clear })}>
                    <PlayCircleIcon /> Reactivate
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setPending({ action: 'suspend', ids: rows.map((r) => r.id), clear })}>
                    <PauseCircleIcon /> Suspend
                  </Button>
                  <Button size="sm" variant="outline" className="text-destructive" onClick={() => setPending({ action: 'ban', ids: rows.map((r) => r.id), clear })}>
                    <BanIcon /> Ban
                  </Button>
                </>
              )
            : undefined
        }
      />
      <UserActionDialog
        action={pending?.action ?? null}
        count={pending?.ids.length}
        pending={bulk.isPending}
        onClose={() => setPending(null)}
        onConfirm={(reason) =>
          pending &&
          bulk.mutate(
            { ids: pending.ids, action: pending.action, reason: reason || undefined },
            {
              onSuccess: () => {
                pending.clear();
                setPending(null);
              },
            },
          )
        }
      />
    </PermissionGate>
  );
}
