import { useEffect, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { csvToRows, parseCsv } from '../../../lib/csv';
import { importQuestions, listExams, type ImportReport } from '../api';
import { labelOf, type TaxonomyItem } from '../types';

const MAX_ROWS = 500;

type Loaded = { fileName: string; rows: Record<string, string>[] };

export function QuestionImportPage() {
  const [exams, setExams] = useState<TaxonomyItem[]>([]);
  const [examId, setExamId] = useState('');
  const [file, setFile] = useState<Loaded | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [created, setCreated] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    listExams()
      .then((items) => {
        const list = Array.isArray(items) ? items : ((items as { items?: TaxonomyItem[] }).items ?? []);
        setExams(list);
      })
      .catch((err: Error) => setError(err.message || 'Could not load exams'));
  }, []);

  async function check(nextExam: string, loaded: Loaded | null) {
    setReport(null);
    setCreated(0);
    setError('');
    if (!nextExam || !loaded) return;
    if (loaded.rows.length > MAX_ROWS) {
      setError(`Split the file: at most ${MAX_ROWS} rows per import (this one has ${loaded.rows.length}).`);
      return;
    }
    if (!loaded.rows.length) {
      setError('The file has a header but no question rows.');
      return;
    }
    setBusy(true);
    try {
      setReport(await importQuestions({ examId: nextExam, dryRun: true, rows: loaded.rows }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not check the file');
    } finally {
      setBusy(false);
    }
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    const { rows } = csvToRows(parseCsv(await picked.text()));
    const loaded = { fileName: picked.name, rows };
    setFile(loaded);
    void check(examId, loaded);
  }

  async function onImport() {
    if (!file || !report) return;
    setBusy(true);
    setError('');
    try {
      const result = await importQuestions({ examId, dryRun: false, rows: file.rows });
      setReport(result);
      setCreated(result.created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setBusy(false);
    }
  }

  const dupSkip = report?.duplicates?.filter((d) => d.kind !== 'near').length ?? 0;
  const canImport = Boolean(report && report.errors.length === 0 && report.valid - dupSkip > 0 && !created);

  return (
    <>
      <PageHeader
        title="Import questions"
        description="Upload a CSV for one exam. Every row is checked first; nothing is saved until all rows are right."
        actions={
          <>
            <Button asChild variant="outline">
              <a href="/question-import-template.csv" download>
                Download template
              </a>
            </Button>
            <Button asChild variant="ghost">
              <Link to="/content/questions">Back to question bank</Link>
            </Button>
          </>
        }
      />

      <Card className="grid gap-3 p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="import-exam">Exam</Label>
            <select
              id="import-exam"
              className="h-9 rounded-md border border-input bg-card px-3 text-sm"
              value={examId}
              onChange={(e) => {
                setExamId(e.target.value);
                void check(e.target.value, file);
              }}
            >
              <option value="">Choose an exam…</option>
              {exams.map((x) => (
                <option key={x.id} value={x.id}>
                  {labelOf(x.name)}
                  {x.code ? ` (${x.code})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="import-file">CSV file (UTF-8)</Label>
            <Input id="import-file" type="file" accept=".csv,text/csv" onChange={onFile} disabled={!examId} className="py-1.5" />
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          {examId ? (file ? `${file.fileName} · ${file.rows.length} rows.` : 'Pick a file to check it.') : 'Choose the exam first; subject and topic names are matched inside it.'}
          {' '}Up to {MAX_ROWS} rows. Questions are saved as drafts for review.
        </p>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </Card>

      {busy && !report ? <Skeleton className="mt-4 h-32 w-full" /> : null}

      {report ? (
        <Card className="mt-4 grid gap-3 p-4" aria-live="polite">
          {created ? (
            <EmptyState
              title={`${created} questions added as drafts`}
              description="Send them for review, then publish so learners can see them."
              action={
                <Button asChild>
                  <Link to="/content/questions?status=DRAFT">Open drafts</Link>
                </Button>
              }
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold">
                  {report.total} rows · {report.valid} ready · {report.errors.length} need fixing
                </h2>
                <Button disabled={!canImport || busy} onClick={onImport}>
                  {busy ? 'Importing…' : `Import ${report.valid - dupSkip} questions as drafts`}
                </Button>
              </div>
              {report.duplicates?.length ? (
                <>
                  <p className="text-sm text-muted-foreground">
                    {dupSkip} row(s) match a question already in the bank and will be skipped. Near matches are imported; check them after.
                  </p>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Row</TableHead>
                          <TableHead>Question</TableHead>
                          <TableHead>Match</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {report.duplicates.map((d) => (
                          <TableRow key={d.row}>
                            <TableCell className="tabular">{d.row}</TableCell>
                            <TableCell>{(file?.rows[d.row - 1]?.stem_en ?? '').slice(0, 60)}</TableCell>
                            <TableCell>
                              {d.kind === 'near' ? `${Math.round(d.similarity * 100)}% similar` : 'Same text (skipped)'}
                              {d.questionId ? (
                                <>
                                  {' · '}
                                  <a className="text-primary underline" href={`/content/questions/${d.questionId}`} target="_blank" rel="noreferrer">
                                    open
                                  </a>
                                </>
                              ) : null}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </>
              ) : null}
              {report.errors.length === 0 ? (
                <p className="text-sm text-muted-foreground">All rows are ready.</p>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">
                    Fix these rows in your sheet, save as CSV UTF-8 and upload again. Row 1 is the first row under the header.
                  </p>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Row</TableHead>
                          <TableHead>Question</TableHead>
                          <TableHead>What to fix</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {report.errors.map((e) => (
                          <TableRow key={e.row}>
                            <TableCell>
                              <Badge variant="destructive">{e.row}</Badge>
                            </TableCell>
                            <TableCell className="max-w-72">{(file?.rows[e.row - 1]?.stem_en ?? '').slice(0, 60) || '(empty)'}</TableCell>
                            <TableCell>
                              <ul className="list-disc pl-4">
                                {e.errors.map((m) => (
                                  <li key={m}>{m}</li>
                                ))}
                              </ul>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </>
              )}
            </>
          )}
        </Card>
      ) : null}
    </>
  );
}
