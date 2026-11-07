import { useCallback, useEffect, useState } from 'react';
import { comments, text, type BlogComment } from '../api';

export function CommentsPage() {
  const [status, setStatus] = useState<'VISIBLE' | 'HIDDEN'>('VISIBLE');
  const [rows, setRows] = useState<BlogComment[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await comments.list(status));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load comments');
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    void load();
  }, [load]);

  async function moderate(id: string, next: string) {
    try {
      await comments.moderate(id, next);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update comment');
    }
  }

  return (
    <>
      <div className="page-hero">
        <div>
          <div className="chip" style={{ marginBottom: '0.65rem' }}>
            Content · moderation
          </div>
          <h1>Blog comments</h1>
          <p>New comments appear straight away. Hide anything inappropriate here.</p>
        </div>
      </div>
      {error ? <p className="error">{error}</p> : null}
      <div className="pill-tabs" style={{ marginBottom: '1rem' }}>
        {(['VISIBLE', 'HIDDEN'] as const).map((s) => (
          <button
            key={s}
            type="button"
            className={`pill-tab${s === status ? ' active' : ''}`}
            onClick={() => setStatus(s)}
          >
            {s === 'VISIBLE' ? 'Visible' : 'Hidden'}
          </button>
        ))}
      </div>
      <section className="panel table-scroll">
        {loading ? <p className="muted">Loading…</p> : null}
        {!loading && rows.length === 0 ? (
          <p className="muted">No {status.toLowerCase()} comments.</p>
        ) : null}
        {rows.length > 0 ? (
          <table className="data-table">
            <thead>
              <tr>
                <th>Comment</th>
                <th>By</th>
                <th>Article</th>
                <th>Date</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td className="cell-title">{c.body}</td>
                  <td>{c.user.displayName ?? 'Learner'}</td>
                  <td>{text(c.blog.title)}</td>
                  <td>{new Date(c.createdAt).toLocaleDateString('en-IN')}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() =>
                        void moderate(c.id, status === 'VISIBLE' ? 'HIDDEN' : 'VISIBLE')
                      }
                    >
                      {status === 'VISIBLE' ? 'Hide' : 'Show'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </section>
    </>
  );
}
