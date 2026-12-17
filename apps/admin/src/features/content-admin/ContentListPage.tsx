import type { ColumnDef } from '@tanstack/react-table';
import { PlusIcon } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DataTable } from '@/components/common/data-table/DataTable';
import { useListParams } from '@/components/common/data-table/useListParams';
import { PermissionGate } from '@/components/common/PermissionGate';
import { PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/menus';
import { usePermission } from '@/lib/session';
import { formatDateTime, localized, timeAgo } from '@/lib/utils';
import { type ContentItem, type ContentKind, type Localized, useContentList } from './api';
import { ContentStatusBadge, WorkflowActions } from './components';

const ALL = '__all';

export function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string | undefined;
  options: Array<{ value: string; label: string }>;
  onChange: (v: string | null) => void;
}) {
  return (
    <Select value={value ?? ALL} onValueChange={(v) => onChange(v === ALL ? null : v)}>
      <SelectTrigger className="h-8 w-40" aria-label={label}>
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

const STATUSES = [
  { value: 'DRAFT', label: 'Draft' },
  { value: 'REVIEW', label: 'In review' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'PUBLISHED', label: 'Published' },
  { value: 'ARCHIVED', label: 'Archived' },
];
export const LANG_OPTIONS = [
  { value: 'en', label: 'English' },
  { value: 'ml', label: 'Malayalam' },
  { value: 'hi', label: 'Hindi' },
];

/** Dots for which languages have a title. */
export function LangDots({ value }: { value: Localized }) {
  return (
    <span className="inline-flex gap-1 text-[10px] font-bold" aria-label="Languages written">
      {(['en', 'ml', 'hi'] as const).map((l) => (
        <span key={l} className={value?.[l] ? 'text-foreground' : 'text-muted-foreground/40'}>
          {l.toUpperCase()}
        </span>
      ))}
    </span>
  );
}

/**
 * Shared list page for materials, blogs and news/CA/GK: search, status and
 * language filters, workflow actions inline, saved views.
 */
export function ContentListPage<T extends ContentItem>({
  kind,
  title,
  description,
  newPath,
  editPath,
  extraColumns = [],
  extraFilters,
  extraActions,
  tabs,
  showLanguage = true,
  readPermission = 'content.read',
  createPermission = 'content.create',
}: {
  kind: ContentKind;
  title: string;
  description: string;
  newPath?: string;
  editPath: (row: T) => string;
  extraColumns?: ColumnDef<T, unknown>[];
  /** Shown above the heading, for pages that share a section. */
  tabs?: ReactNode;
  extraFilters?: (list: ReturnType<typeof useListParams>) => ReactNode;
  showLanguage?: boolean;
  /** Buttons beside New, for people who may create. */
  extraActions?: ReactNode;
  readPermission?: string;
  createPermission?: string;
}) {
  const navigate = useNavigate();
  const list = useListParams({ limit: 25 });
  const q = useContentList<T>(kind, list.params);
  const canCreate = usePermission(createPermission);

  const columns = useMemo<ColumnDef<T, unknown>[]>(
    () => [
      {
        id: 'title',
        accessorFn: (r) => localized(r.title),
        header: 'Title',
        enableHiding: false,
        meta: { label: 'Title', sortField: kind === 'feed' ? undefined : 'slug' },
        cell: ({ row }) => (
          <span className="block max-w-80">
            <Link to={editPath(row.original)} className="block truncate font-semibold hover:underline" onClick={(e) => e.stopPropagation()}>
              {localized(row.original.title) || 'Untitled'}
            </Link>
            <LangDots value={row.original.title} />
          </span>
        ),
      },
      ...extraColumns,
      {
        id: 'status',
        accessorFn: (r) => r.status,
        header: 'Status',
        meta: { label: 'Status' },
        cell: ({ row }) => <ContentStatusBadge status={row.original.status} scheduledAt={row.original.scheduledAt} />,
      },
      {
        id: 'actions',
        header: '',
        enableHiding: false,
        meta: { label: 'Actions' },
        // Beside the status and wrapped, so the buttons show without scrolling sideways.
        cell: ({ row }) => (
          <div className="w-52 [&>div]:flex-wrap">
            <WorkflowActions kind={kind} item={row.original} />
          </div>
        ),
      },
      {
        id: 'updatedAt',
        accessorFn: (r) => r.updatedAt,
        header: 'Updated',
        meta: { label: 'Updated', sortField: 'updatedAt' },
        cell: ({ row }) => <span title={formatDateTime(row.original.updatedAt)}>{timeAgo(row.original.updatedAt)}</span>,
      },
      {
        id: 'publishedAt',
        accessorFn: (r) => r.publishedAt ?? '',
        header: 'Published',
        meta: { label: 'Published', sortField: 'publishedAt' },
        // The date is kept after unpublishing; only show it while it is live.
        cell: ({ row }) =>
          row.original.status === 'PUBLISHED' && row.original.publishedAt ? formatDateTime(row.original.publishedAt) : <span className="text-muted-foreground">—</span>,
      },
    ],
    [kind, editPath, extraColumns],
  );

  return (
    <PermissionGate permission={readPermission} page>
      {tabs}
      <PageHeader
        title={title}
        description={description}
        actions={
          canCreate ? (
            <>
              {extraActions}
              {newPath ? (
                <Button asChild size="sm">
                  <Link to={newPath}>
                    <PlusIcon /> New
                  </Link>
                </Button>
              ) : null}
            </>
          ) : null
        }
      />
      <DataTable
        tableKey={`content-${kind}`}
        columns={columns}
        data={q.data}
        isPending={q.isPending}
        error={q.error}
        onRetry={() => q.refetch()}
        list={list}
        getRowId={(r) => r.id}
        searchPlaceholder="Search title or slug"
        onRowClick={(r) => navigate(editPath(r))}
        savedViews
        empty={{ title: 'Nothing here yet', description: 'Create the first one to get started.' }}
        filters={
          <>
            <FilterSelect label="Status" value={list.params.filters.status} options={STATUSES} onChange={(v) => list.setFilter('status', v)} />
            {showLanguage ? (
              <FilterSelect label="Language" value={list.params.filters.locale} options={LANG_OPTIONS} onChange={(v) => list.setFilter('locale', v)} />
            ) : null}
            {extraFilters?.(list)}
          </>
        }
      />
    </PermissionGate>
  );
}
