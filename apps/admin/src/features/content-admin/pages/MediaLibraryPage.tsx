import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { ExternalLinkIcon, FileIcon, FileTextIcon, ImageIcon, Loader2Icon, Trash2Icon, UploadIcon, VideoIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { DataTable } from '@/components/common/data-table/DataTable';
import { toApiQuery, useListParams } from '@/components/common/data-table/useListParams';
import { PermissionGate } from '@/components/common/PermissionGate';
import { PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/misc';
import { api, toQuery, type Paged } from '@/lib/api';
import { usePermission } from '@/lib/session';
import { formatDateTime } from '@/lib/utils';
import { uploadPlatformMedia } from '../../content/materials/api';
import { FilterSelect } from '../ContentListPage';

type Asset = {
  id: string;
  originalName: string | null;
  mimeType: string;
  sizeBytes: number;
  type: 'PDF' | 'IMAGE' | 'VIDEO' | 'AUDIO' | 'OTHER';
  url: string | null;
  createdAt: string;
  createdBy: { displayName: string | null; email: string | null } | null;
  usedBy: number;
};

const ICON = { PDF: FileTextIcon, IMAGE: ImageIcon, VIDEO: VideoIcon, AUDIO: FileIcon, OTHER: FileIcon };
const size = (b: number) =>
  b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : b >= 1024 ? `${Math.round(b / 1024)} KB` : `${b} B`;
const opts = { skipOrgHeader: true } as const;

export function MediaLibraryPage() {
  const qc = useQueryClient();
  const list = useListParams({ limit: 25 });
  const q = toApiQuery(list.params);
  const media = useQuery({
    queryKey: ['admin', 'media', q],
    queryFn: () => api<Paged<Asset>>(`/admin/media${toQuery(q)}`, {}, opts),
    placeholderData: keepPreviousData,
  });
  const canDelete = usePermission('content.delete');
  const canUpload = usePermission('content.create');
  const [toDelete, setToDelete] = useState<Asset | null>(null);
  const remove = useMutation({
    mutationFn: (id: string) => api(`/admin/media/${id}`, { method: 'DELETE' }, opts),
    onSuccess: () => {
      toast.success('File deleted');
      qc.invalidateQueries({ queryKey: ['admin', 'media'] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not delete'),
  });
  const upload = useMutation({
    mutationFn: (f: File) => uploadPlatformMedia(f),
    onSuccess: () => {
      toast.success('Uploaded');
      qc.invalidateQueries({ queryKey: ['admin', 'media'] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Upload failed'),
  });

  const columns = useMemo<ColumnDef<Asset, unknown>[]>(
    () => [
      {
        id: 'originalName',
        accessorFn: (r) => r.originalName ?? '',
        header: 'File',
        enableHiding: false,
        meta: { label: 'File', sortField: 'originalName' },
        cell: ({ row }) => {
          const Icon = ICON[row.original.type];
          return (
            <span className="flex max-w-96 items-center gap-2">
              {row.original.type === 'IMAGE' && row.original.url ? (
                <img src={row.original.url} alt="" className="size-8 shrink-0 rounded border object-cover" />
              ) : (
                <Icon className="size-5 shrink-0 text-muted-foreground" />
              )}
              <span className="truncate font-semibold">{row.original.originalName ?? row.original.id}</span>
            </span>
          );
        },
      },
      { id: 'type', accessorFn: (r) => r.type, header: 'Type', meta: { label: 'Type' }, cell: ({ row }) => <Badge variant="secondary">{row.original.type}</Badge> },
      { id: 'sizeBytes', accessorFn: (r) => r.sizeBytes, header: 'Size', meta: { label: 'Size', sortField: 'sizeBytes', align: 'right', csv: (r) => r.sizeBytes }, cell: ({ row }) => size(row.original.sizeBytes) },
      {
        id: 'usedBy',
        accessorFn: (r) => r.usedBy,
        header: 'Used by',
        meta: { label: 'Used by' },
        cell: ({ row }) => (row.original.usedBy ? `${row.original.usedBy} material${row.original.usedBy === 1 ? '' : 's'}` : <span className="text-muted-foreground">Unused</span>),
      },
      { id: 'createdAt', accessorFn: (r) => r.createdAt, header: 'Uploaded', meta: { label: 'Uploaded', sortField: 'createdAt' }, cell: ({ row }) => formatDateTime(row.original.createdAt) },
      {
        id: 'by',
        accessorFn: (r) => r.createdBy?.displayName ?? r.createdBy?.email ?? '',
        header: 'By',
        meta: { label: 'Uploaded by' },
      },
      {
        id: 'actions',
        header: '',
        enableHiding: false,
        meta: { label: 'Actions' },
        cell: ({ row }) => (
          <span className="flex justify-end gap-1">
            {row.original.url ? (
              <Button asChild variant="ghost" size="icon-sm" aria-label="Open file">
                <a href={row.original.url} target="_blank" rel="noreferrer">
                  <ExternalLinkIcon />
                </a>
              </Button>
            ) : null}
            {canDelete ? (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Delete file"
                disabled={row.original.usedBy > 0}
                title={row.original.usedBy ? 'In use; replace it in the material first' : 'Delete'}
                onClick={() => setToDelete(row.original)}
              >
                <Trash2Icon />
              </Button>
            ) : null}
          </span>
        ),
      },
    ],
    [canDelete],
  );

  return (
    <PermissionGate permission="content.read" page>
      <PageHeader
        title="Media library"
        description="Every platform file: PDFs, images and videos used by study materials."
        actions={
          canUpload ? (
            <Button asChild size="sm" disabled={upload.isPending}>
              <label className="cursor-pointer">
                {upload.isPending ? <Loader2Icon className="animate-spin" /> : <UploadIcon />} Upload
                <input
                  type="file"
                  className="sr-only"
                  accept="application/pdf,image/png,image/jpeg,image/webp,video/mp4"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) upload.mutate(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </Button>
          ) : null
        }
      />
      <DataTable
        tableKey="media"
        columns={columns}
        data={media.data}
        isPending={media.isPending}
        error={media.error}
        onRetry={() => media.refetch()}
        list={list}
        getRowId={(r) => r.id}
        searchPlaceholder="Search file name"
        empty={{ title: 'No files yet', description: 'Upload a PDF, image or video to use in materials.' }}
        filters={
          <FilterSelect
            label="Type"
            value={list.params.filters.type}
            options={['PDF', 'IMAGE', 'VIDEO', 'AUDIO', 'OTHER'].map((t) => ({ value: t, label: t }))}
            onChange={(v) => list.setFilter('type', v)}
          />
        }
      />
      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`Delete ${toDelete?.originalName ?? 'this file'}?`}
        description="The file is removed from storage. This can't be undone."
        actionLabel="Delete"
        onConfirm={() => {
          if (toDelete) remove.mutate(toDelete.id);
          setToDelete(null);
        }}
      />
    </PermissionGate>
  );
}
