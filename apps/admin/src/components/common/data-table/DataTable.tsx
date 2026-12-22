import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  type RowSelectionState,
  useReactTable,
  type VisibilityState,
} from '@tanstack/react-table';
import {
  ArrowDownIcon,
  ArrowUpDownIcon,
  ArrowUpIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  Columns3Icon,
  DownloadIcon,
  SearchIcon,
  XIcon,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Checkbox,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/menus';
import { Card, Skeleton } from '@/components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { Paged } from '@/lib/api';
import { downloadCsv, toCsv } from '@/lib/csv';
import { cn, readStorage, writeStorage } from '@/lib/utils';
import { EmptyState, ErrorState } from '../states';
import { SavedViewsMenu } from './SavedViewsMenu';
import { PAGE_SIZES, type useListParams } from './useListParams';

declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData, TValue> {
    /** Header text for the column menu and CSV. */
    label?: string;
    /** Server field name when sortable (must be in the API's sort whitelist). */
    sortField?: string;
    /** Value written to CSV; defaults to the accessor value. */
    csv?: (row: TData) => string | number | null | undefined;
    align?: 'left' | 'right';
    className?: string;
  }
}

type ListState = ReturnType<typeof useListParams>;

/**
 * The one table for every admin list: server-side paging, sorting and search
 * (state in the URL), column visibility (remembered per table), row selection
 * with a bulk-action bar, sticky header and CSV export of the current page.
 */
export function DataTable<T>({
  tableKey,
  columns,
  data,
  isPending,
  error,
  onRetry,
  list,
  getRowId,
  searchPlaceholder = 'Search…',
  filters,
  toolbarActions,
  bulkActions,
  onRowClick,
  empty,
  csvFilename,
  savedViews = false,
  onReorder,
}: {
  /** Stable id used to remember column visibility. */
  tableKey: string;
  columns: ColumnDef<T, unknown>[];
  data: Paged<T> | undefined;
  isPending: boolean;
  error: unknown;
  onRetry?: () => void;
  list: ListState;
  getRowId: (row: T) => string;
  searchPlaceholder?: string;
  /** Filter controls rendered in the toolbar. */
  filters?: ReactNode;
  toolbarActions?: ReactNode;
  /** Shown in a bar when rows are selected; enables the selection column. */
  bulkActions?: (rows: T[], clear: () => void) => ReactNode;
  onRowClick?: (row: T) => void;
  empty?: { title: string; description?: string; action?: ReactNode };
  csvFilename?: string;
  /** Show the saved-views menu (filters, sort and columns per staff member). */
  savedViews?: boolean;
  /** Rows can be dragged; called with the ids of the rows on screen in their new order. */
  onReorder?: (ids: string[]) => void;
}) {
  const { params } = list;
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const visKey = `sargow_cols:${tableKey}`;
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>(() => {
    try {
      return JSON.parse(readStorage(visKey) ?? '{}') as VisibilityState;
    } catch {
      return {};
    }
  });
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [searchDraft, setSearchDraft] = useState(params.search);

  useEffect(() => writeStorage(visKey, JSON.stringify(columnVisibility)), [visKey, columnVisibility]);
  useEffect(() => setSearchDraft(params.search), [params.search]);
  // Debounce search into the URL.
  useEffect(() => {
    if (searchDraft === params.search) return;
    const t = window.setTimeout(() => list.setSearch(searchDraft.trim()), 350);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchDraft]);
  // Selection is per page of results.
  const dataKey = data ? `${data.meta.page}:${data.items.map(getRowId).join(',')}` : '';
  useEffect(() => setRowSelection({}), [dataKey]);

  const allColumns = useMemo<ColumnDef<T, unknown>[]>(() => {
    if (!bulkActions) return columns;
    const select: ColumnDef<T, unknown> = {
      id: '_select',
      enableHiding: false,
      header: ({ table }) => (
        <Checkbox
          aria-label="Select all rows on this page"
          checked={table.getIsAllRowsSelected() ? true : table.getIsSomeRowsSelected() ? 'indeterminate' : false}
          onCheckedChange={(v) => table.toggleAllRowsSelected(Boolean(v))}
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          aria-label="Select row"
          checked={row.getIsSelected()}
          onClick={(e) => e.stopPropagation()}
          onCheckedChange={(v) => row.toggleSelected(Boolean(v))}
        />
      ),
      meta: { className: 'w-10' },
    };
    return [select, ...columns];
  }, [columns, bulkActions]);

  const table = useReactTable({
    data: data?.items ?? [],
    columns: allColumns,
    getRowId,
    state: { columnVisibility, rowSelection },
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    enableRowSelection: Boolean(bulkActions),
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    manualSorting: true,
    manualFiltering: true,
  });

  const selected = table.getSelectedRowModel().rows.map((r) => r.original);
  const visibleCols = table.getVisibleLeafColumns().filter((c) => c.id !== '_select');
  const hasFilters = Boolean(params.search) || Object.keys(params.filters).length > 0;
  const meta = data?.meta;

  const exportCsv = () => {
    if (!data) return;
    const header = visibleCols.map((c) => c.columnDef.meta?.label ?? c.id);
    const rows = data.items.map((item) =>
      visibleCols.map((c) => {
        const m = c.columnDef.meta;
        if (m?.csv) return m.csv(item);
        const v = (c.accessorFn as ((r: T, i: number) => unknown) | undefined)?.(item, 0);
        return v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
      }),
    );
    downloadCsv(`${csvFilename ?? tableKey}-page${meta?.page ?? 1}.csv`, toCsv([header, ...rows]));
  };

  const sortIcon = (field?: string) => {
    if (!field) return null;
    if (params.sort?.field !== field) return <ArrowUpDownIcon className="size-3.5 opacity-50" />;
    return params.sort.dir === 'asc' ? <ArrowUpIcon className="size-3.5" /> : <ArrowDownIcon className="size-3.5" />;
  };
  const toggleSort = (field: string) => {
    const cur = params.sort;
    if (cur?.field !== field) list.setSort({ field, dir: 'asc' });
    else if (cur.dir === 'asc') list.setSort({ field, dir: 'desc' });
    else list.setSort(null);
  };

  return (
    <Card className="overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        <div className="relative w-56">
          <SearchIcon className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input
            value={searchDraft}
            onChange={(e) => setSearchDraft(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label="Search"
            className="h-8 pl-8"
          />
        </div>
        {filters}
        {hasFilters ? (
          <Button variant="ghost" size="sm" onClick={list.clearFilters}>
            <XIcon /> Reset
          </Button>
        ) : null}
        <div className="ml-auto flex items-center gap-2">
          {toolbarActions}
          {savedViews ? (
            <SavedViewsMenu tableKey={tableKey} columnVisibility={columnVisibility} onColumnVisibility={setColumnVisibility} />
          ) : null}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <Columns3Icon /> Columns
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Show columns</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {table
                .getAllLeafColumns()
                .filter((c) => c.getCanHide())
                .map((c) => (
                  <DropdownMenuCheckboxItem
                    key={c.id}
                    checked={c.getIsVisible()}
                    onCheckedChange={(v) => c.toggleVisibility(Boolean(v))}
                    onSelect={(e) => e.preventDefault()}
                  >
                    {c.columnDef.meta?.label ?? c.id}
                  </DropdownMenuCheckboxItem>
                ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={!data?.items.length}>
            <DownloadIcon /> CSV
          </Button>
        </div>
      </div>

      {/* Bulk-action bar */}
      {bulkActions && selected.length > 0 ? (
        <div className="flex items-center gap-3 border-b bg-info-soft px-3 py-2 text-sm">
          <span className="font-semibold">{selected.length} selected</span>
          {bulkActions(selected, () => setRowSelection({}))}
          <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setRowSelection({})}>
            Clear selection
          </Button>
        </div>
      ) : null}

      {/* Body */}
      {error ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : (
        <div className="max-h-[calc(100vh-20rem)] overflow-auto">
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((hg) => (
                <TableRow key={hg.id} className="hover:bg-transparent">
                  {hg.headers.map((h) => {
                    const m = h.column.columnDef.meta;
                    const sorted = params.sort?.field === m?.sortField;
                    return (
                      <TableHead
                        key={h.id}
                        className={cn(m?.align === 'right' && 'text-right', m?.className)}
                        aria-sort={m?.sortField && sorted ? (params.sort?.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                      >
                        {h.isPlaceholder ? null : m?.sortField ? (
                          <button
                            type="button"
                            onClick={() => toggleSort(m.sortField!)}
                            className={cn('-mx-1 inline-flex items-center gap-1 rounded px-1 hover:text-foreground', sorted && 'text-foreground')}
                          >
                            {flexRender(h.column.columnDef.header, h.getContext())}
                            {sortIcon(m.sortField)}
                          </button>
                        ) : (
                          flexRender(h.column.columnDef.header, h.getContext())
                        )}
                      </TableHead>
                    );
                  })}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {isPending ? (
                Array.from({ length: Math.min(params.limit, 10) }, (_, i) => (
                  <TableRow key={i} className="hover:bg-transparent">
                    {table.getVisibleLeafColumns().map((c) => (
                      <TableCell key={c.id}>
                        <Skeleton className="h-4 w-full max-w-40" />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : table.getRowModel().rows.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={table.getVisibleLeafColumns().length} className="h-auto">
                    {hasFilters ? (
                      <EmptyState
                        title="No results match"
                        description="Try a different search or clear the filters."
                        action={
                          <Button variant="outline" size="sm" onClick={list.clearFilters}>
                            Clear filters
                          </Button>
                        }
                      />
                    ) : (
                      <EmptyState title={empty?.title ?? 'Nothing here yet'} description={empty?.description} action={empty?.action} />
                    )}
                  </TableCell>
                </TableRow>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <TableRow
                    key={row.id}
                    data-state={row.getIsSelected() ? 'selected' : undefined}
                    className={cn(onRowClick && 'cursor-pointer', onReorder && dragId === row.id && 'opacity-50', onReorder && overId === row.id && dragId !== row.id && 'border-t-2 border-t-primary')}
                    draggable={Boolean(onReorder)}
                    onDragStart={onReorder ? (e) => { setDragId(row.id); e.dataTransfer.effectAllowed = 'move'; } : undefined}
                    onDragOver={onReorder ? (e) => { e.preventDefault(); if (overId !== row.id) setOverId(row.id); } : undefined}
                    onDragEnd={onReorder ? () => { setDragId(null); setOverId(null); } : undefined}
                    onDrop={
                      onReorder
                        ? (e) => {
                            e.preventDefault();
                            const ids = table.getRowModel().rows.map((r) => r.id);
                            if (dragId && dragId !== row.id) {
                              const next = ids.filter((i) => i !== dragId);
                              next.splice(next.indexOf(row.id), 0, dragId);
                              onReorder(next);
                            }
                            setDragId(null);
                            setOverId(null);
                          }
                        : undefined
                    }
                    onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                    onKeyDown={
                      onRowClick
                        ? (e) => {
                            if (e.key === 'Enter') onRowClick(row.original);
                          }
                        : undefined
                    }
                    tabIndex={onRowClick ? 0 : undefined}
                  >
                    {row.getVisibleCells().map((cell) => {
                      const m = cell.column.columnDef.meta;
                      return (
                        <TableCell key={cell.id} className={cn(m?.align === 'right' && 'text-right tabular', m?.className)}>
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Pagination */}
      <div className="flex flex-wrap items-center gap-3 border-t px-3 py-2 text-sm text-muted-foreground">
        <span className="tabular">
          {meta && meta.total > 0
            ? `${(meta.page - 1) * meta.limit + 1}–${Math.min(meta.page * meta.limit, meta.total)} of ${meta.total.toLocaleString('en-IN')}`
            : isPending
              ? 'Loading…'
              : '0 results'}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <span>Rows</span>
          <Select value={String(params.limit)} onValueChange={(v) => list.setLimit(Number(v))}>
            <SelectTrigger className="h-8 w-18" aria-label="Rows per page">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAGE_SIZES.map((s) => (
                <SelectItem key={s} value={String(s)}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="tabular">
            Page {meta?.page ?? params.page} of {Math.max(meta?.totalPages ?? 1, 1)}
          </span>
          <Button variant="outline" size="icon-sm" aria-label="First page" disabled={params.page <= 1} onClick={() => list.setPage(1)}>
            <ChevronsLeftIcon />
          </Button>
          <Button variant="outline" size="icon-sm" aria-label="Previous page" disabled={params.page <= 1} onClick={() => list.setPage(params.page - 1)}>
            <ChevronLeftIcon />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Next page"
            disabled={!meta || params.page >= meta.totalPages}
            onClick={() => list.setPage(params.page + 1)}
          >
            <ChevronRightIcon />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Last page"
            disabled={!meta || params.page >= meta.totalPages}
            onClick={() => meta && list.setPage(meta.totalPages)}
          >
            <ChevronsRightIcon />
          </Button>
        </div>
      </div>
    </Card>
  );
}
