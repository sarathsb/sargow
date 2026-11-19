import { useEffect, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../../components/Icon';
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
      <div className="page-hero">
        <div>
          <h1>Import questions</h1>
          <p>Upload a CSV for one exam. Every row is checked first; nothing is saved until all rows are right.</p>
        </div>
        <div className="page-actions">
          <a className="btn btn-ghost" href="/question-import-template.csv" download>
            <Icon name="book" />
            Download template
          </a>
          <Link className="btn btn-ghost" to="/content/questions">
            Back to question bank
          </Link>
        </div>
      </div>

      <section className="panel">
        <div className="form-grid">
          <label className="field">
            <span>Exam</span>
            <select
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
          </label>
          <label className="field">
            <span>CSV file (UTF-8)</span>
            <input type="file" accept=".csv,text/csv" onChange={onFile} disabled={!examId} />
          </label>
        </div>
        <p className="muted" style={{ margin: 0, fontSize: '0.85rem' }}>
          {examId ? (file ? `${file.fileName} · ${file.rows.length} rows.` : 'Pick a file to check it.') : 'Choose the exam first; subject and topic names are matched inside it.'}
          {' '}Up to {MAX_ROWS} rows. Questions are saved as drafts for review.
        </p>
        {error ? <div className="error" role="alert">{error}</div> : null}
      </section>

      {busy && !report ? <div className="skeleton" style={{ height: 120, marginTop: 16, borderRadius: 16 }} /> : null}

      {report ? (
        <section className="panel" style={{ marginTop: '1rem' }} aria-live="polite">
          {created ? (
            <div className="empty-state">
              <span className="tile-icon"><Icon name="quiz" /></span>
              <strong>{created} questions added as drafts</strong>
              <span>Send them for review, then publish so learners can see them.</span>
              <Link className="btn btn-inline" to="/content/questions?status=DRAFT" style={{ marginTop: '0.75rem' }}>
                Open drafts
              </Link>
            </div>
          ) : (
            <>
              <div className="panel-head">
                <h2 className="panel-title">
                  {report.total} rows · {report.valid} ready · {report.errors.length} need fixing
                </h2>
                <button className="btn btn-inline" type="button" disabled={!canImport || busy} onClick={onImport}>
                  {busy ? 'Importing…' : `Import ${report.valid - dupSkip} questions as drafts`}
                </button>
              </div>
              {report.duplicates?.length ? (
                <div className="table-scroll" style={{ marginBottom: '0.75rem' }}>
                  <p className="muted" style={{ margin: '0 0 0.5rem' }}>
                    {dupSkip} row(s) match a question already in the bank and will be skipped. Near matches are imported; check them after.
                  </p>
                  <table className="data-table">
                    <thead><tr><th>Row</th><th>Question</th><th>Match</th></tr></thead>
                    <tbody>
                      {report.duplicates.map((d) => (
                        <tr key={d.row}>
                          <td>{d.row}</td>
                          <td>{(file?.rows[d.row - 1]?.stem_en ?? '').slice(0, 60)}</td>
                          <td>
                            {d.kind === 'near' ? `${Math.round(d.similarity * 100)}% similar` : 'Same text (skipped)'}
                            {d.questionId ? <> · <a href={`/content/questions/${d.questionId}`} target="_blank" rel="noreferrer">open</a></> : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
              {report.errors.length === 0 ? (
                <p className="muted" style={{ margin: 0 }}>All rows are ready.</p>
              ) : (
                <>
                  <p className="muted" style={{ margin: '0 0 0.5rem' }}>
                    Fix these rows in your sheet, save as CSV UTF-8 and upload again. Row 1 is the first row under the header.
                  </p>
                  <div className="table-scroll">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Row</th>
                          <th>Question</th>
                          <th>What to fix</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.errors.map((e) => (
                          <tr key={e.row}>
                            <td><span className="badge badge-danger">{e.row}</span></td>
                            <td style={{ maxWidth: 280 }}>
                              {(file?.rows[e.row - 1]?.stem_en ?? '').slice(0, 60) || <span className="muted">(empty)</span>}
                            </td>
                            <td>
                              <ul style={{ margin: 0, paddingLeft: '1rem' }}>
                                {e.errors.map((m) => (
                                  <li key={m}>{m}</li>
                                ))}
                              </ul>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </>
          )}
        </section>
      ) : null}
    </>
  );
}
