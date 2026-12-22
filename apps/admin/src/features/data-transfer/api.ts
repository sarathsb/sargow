import { useMutation, useQuery } from '@tanstack/react-query';
import { api, downloadFile } from '@/lib/api';

const opts = { skipOrgHeader: true } as const;

export type DataEntity = { key: string; label: string; help: string; columns: string[]; canImport: boolean };
export type ImportResult = { total: number; created: number; failed: number; errors: Array<{ row: number; message: string }> };

export function useDataEntities() {
  return useQuery({ queryKey: ['admin', 'data', 'entities'], queryFn: () => api<DataEntity[]>('/admin/data', {}, opts) });
}

export const downloadTemplate = (key: string) => downloadFile(`/admin/data/${key}/template`, `${key}-template.csv`);
export const downloadExport = (key: string) => downloadFile(`/admin/data/${key}/export`, `${key}.csv`);

export function useImportRows(key: string) {
  return useMutation({
    mutationFn: (rows: Array<Record<string, string>>) =>
      api<ImportResult>(`/admin/data/${key}/import`, { method: 'POST', body: JSON.stringify({ rows }) }, opts),
  });
}
