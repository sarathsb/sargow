import { DownloadIcon, FileSpreadsheetIcon, Loader2Icon, UploadIcon } from 'lucide-react';
import { type ChangeEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { PermissionGate } from '@/components/common/PermissionGate';
import { ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { downloadFile } from '@/lib/api';
import { csvToRows, parseCsv } from '@/lib/csv';
import { usePermission } from '@/lib/session';
import { cn } from '@/lib/utils';
import { type DataEntity, downloadExport, downloadTemplate, type ImportResult, useDataEntities, useImportRows } from './api';

const MAX_ROWS = 2000;

/** Spreadsheets get an apostrophe in front of cells that start like a formula; take it off again. */
const unguard = (v: string) => (/^'[=+\-@]/.test(v) ? v.slice(1) : v);

function ImportBox({ entity }: { entity: DataEntity }) {
  const imp = useImportRows(entity.key);
  const [file, setFile] = useState<{ name: string; rows: Array<Record<string, string>>; missing: string[] } | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState('');

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    setResult(null);
    setError('');
    if (!picked) return;
    const { headers, rows } = csvToRows(parseCsv(await picked.text()));
    // The template's identity columns decide whether this is the right sheet.
    const needed = entity.columns.slice(0, 1);
    const missing = needed.filter((c) => !headers.includes(c));
    if (!rows.length) return setError('The file has a header but no rows.');
    if (rows.length > MAX_ROWS) return setError(`Split the file: at most ${MAX_ROWS} rows at a time (this one has ${rows.length}).`);
    setFile({
      name: picked.name,
      missing,
      rows: rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, unguard(v)]))),
    });
  };

  const run = async () => {
    if (!file) return;
    setError('');
    try {
      const r = await imp.mutateAsync(file.rows);
      setResult(r);
      setFile(null);
      toast[r.failed ? 'warning' : 'success'](`${r.created} added${r.failed ? `, ${r.failed} skipped` : ''}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import failed');
    }
  };

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="outline" size="sm">
          <label htmlFor={`import-${entity.key}`} className="cursor-pointer">
            <UploadIcon /> Choose CSV file
          </label>
        </Button>
        <input id={`import-${entity.key}`} type="file" accept=".csv,text/csv" className="sr-only" onChange={onFile} />
        {file ? (
          <>
            <span className="text-sm text-muted-foreground">
              {file.name}: {file.rows.length} row{file.rows.length === 1 ? '' : 's'}
            </span>
            <Button size="sm" disabled={imp.isPending || file.missing.length > 0} onClick={run}>
              {imp.isPending ? <Loader2Icon className="animate-spin" /> : null} Import {file.rows.length} rows
            </Button>
          </>
        ) : null}
      </div>
      {file?.missing.length ? (
        <p className="text-sm text-destructive">This does not look like the {entity.label.toLowerCase()} sheet: column “{file.missing[0]}” is missing. Download the template and use its header row.</p>
      ) : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {result ? (
        <div className="grid gap-2 rounded-md border p-3 text-sm">
          <p>
            <Badge variant="success">{result.created} added</Badge>{' '}
            {result.failed ? <Badge variant="warning">{result.failed} skipped</Badge> : null}{' '}
            <span className="text-muted-foreground">of {result.total} rows. Added items are drafts: review and publish them in the panel.</span>
          </p>
          {result.errors.length ? (
            <ul className="max-h-56 divide-y overflow-auto">
              {result.errors.map((x) => (
                <li key={x.row} className="py-1.5">
                  <span className="font-semibold tabular">Line {x.row}:</span> {x.message}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function DataTransferPage() {
  const entities = useDataEntities();
  const canExportUsers = usePermission('user.export');
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const list = entities.data ?? [];
  const current = list.find((e) => e.key === key) ?? list[0];

  const wrap = async (id: string, fn: () => Promise<void>) => {
    setBusy(id);
    try {
      await fn();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not download');
    } finally {
      setBusy(null);
    }
  };

  return (
    <PermissionGate permission="content.read" page>
      <PageHeader title="Import & export" description="Download any data as a spreadsheet, or add many items at once from a CSV file." />
      {entities.isError ? (
        <ErrorState error={entities.error} onRetry={() => entities.refetch()} />
      ) : entities.isPending ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
          <Card className="grid content-start gap-1 p-2">
            {list.map((e) => (
              <button
                key={e.key}
                type="button"
                onClick={() => setKey(e.key)}
                className={cn('flex items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-muted', current?.key === e.key && 'bg-muted font-semibold')}
              >
                <FileSpreadsheetIcon className="size-4 shrink-0 text-muted-foreground" />
                <span className="flex-1">{e.label}</span>
                {e.canImport ? <Badge variant="secondary">Import</Badge> : null}
              </button>
            ))}
            {canExportUsers ? (
              <button
                type="button"
                disabled={busy === 'users'}
                onClick={() => wrap('users', () => downloadFile('/admin/users/export', 'users.csv'))}
                className="flex items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-muted"
              >
                <FileSpreadsheetIcon className="size-4 shrink-0 text-muted-foreground" />
                <span className="flex-1">Users and learners</span>
                <DownloadIcon className="size-4 text-muted-foreground" />
              </button>
            ) : null}
          </Card>

          {current ? (
            <Card className="grid content-start gap-4 p-5">
              <div>
                <h2 className="text-lg font-semibold">{current.label}</h2>
                <p className="text-sm text-muted-foreground">{current.help}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" disabled={busy === `x-${current.key}`} onClick={() => wrap(`x-${current.key}`, () => downloadExport(current.key))}>
                  {busy === `x-${current.key}` ? <Loader2Icon className="animate-spin" /> : <DownloadIcon />} Export all (CSV)
                </Button>
                {current.canImport ? (
                  <Button variant="outline" size="sm" disabled={busy === `t-${current.key}`} onClick={() => wrap(`t-${current.key}`, () => downloadTemplate(current.key))}>
                    <DownloadIcon /> Download template
                  </Button>
                ) : null}
              </div>
              {current.canImport ? (
                <div className="grid gap-2 border-t pt-4">
                  <p className="text-sm font-semibold">Import</p>
                  <p className="text-xs text-muted-foreground">
                    Start from the template: its first row shows the columns, the second is an example to replace. Use the English column for every item; Malayalam (ml) and Hindi (hi) are optional.
                    Leave the status, dates and id columns empty. New items are added as drafts.
                  </p>
                  <ImportBox key={current.key} entity={current} />
                </div>
              ) : null}
              <details className="border-t pt-3 text-xs text-muted-foreground">
                <summary className="cursor-pointer font-semibold">Columns in this sheet</summary>
                <p className="mt-2 font-mono">{current.columns.join(', ')}</p>
              </details>
              {current.key === 'materials' || current.key === 'quizzes' ? (
                <p className="text-xs text-muted-foreground">
                  Questions have their own import with answers and options: <Link to="/content/questions/import" className="font-semibold text-primary hover:underline">Question import</Link>.
                </p>
              ) : null}
            </Card>
          ) : null}
        </div>
      )}
    </PermissionGate>
  );
}
