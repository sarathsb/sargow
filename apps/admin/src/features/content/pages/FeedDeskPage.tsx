import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { feed, text, type FeedItem } from '../api';

const KINDS = [
  ['NEWS', 'News', ['EDUCATION', 'KERALA', 'INDIA', 'WORLD', 'SPORTS', 'SCITECH']],
  ['CURRENT_AFFAIRS', 'Current affairs', ['Economy', 'Polity', 'Science', 'Sports', 'Kerala', 'World']],
  ['GK', 'General knowledge', ['Kerala', 'India', 'World', 'Science']],
] as const;

const EMPTY = {
  category: '',
  title: '',
  titleMl: '',
  summary: '',
  summaryMl: '',
  sourceName: '',
  sourceUrl: '',
  isHighlight: false,
};

const localized = (en: string, ml: string) => ({
  en: en.trim(),
  ...(ml.trim() ? { ml: ml.trim() } : {}),
});

export function FeedDeskPage() {
  const [kind, setKind] = useState<(typeof KINDS)[number][0]>('NEWS');
  const [items, setItems] = useState<FeedItem[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems((await feed.list(kind)).items);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [kind]);

  useEffect(() => {
    void load();
  }, [load]);

  const categories = KINDS.find(([k]) => k === kind)![2];
  const isNews = kind === 'NEWS';

  async function act(work: () => Promise<unknown>) {
    setError('');
    try {
      await work();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    await act(async () => {
      await feed.create({
        kind,
        category: form.category || categories[0],
        title: localized(form.title, form.titleMl),
        ...(form.summary.trim()
          ? { summary: localized(form.summary, form.summaryMl) }
          : {}),
        ...(form.sourceName.trim() ? { sourceName: form.sourceName.trim() } : {}),
        ...(form.sourceUrl.trim() ? { sourceUrl: form.sourceUrl.trim() } : {}),
        isHighlight: form.isHighlight,
      });
      setForm(EMPTY);
    });
  }

  return (
    <>
      <div className="page-hero">
        <div>
          <div className="chip" style={{ marginBottom: '0.65rem' }}>
            Content · today
          </div>
          <h1>News, current affairs & GK</h1>
          <p>Write it, publish it, and it appears in the app’s Today screen.</p>
        </div>
      </div>
      {error ? <p className="error">{error}</p> : null}
      <div className="pill-tabs" style={{ marginBottom: '1rem' }}>
        {KINDS.map(([code, label]) => (
          <button
            key={code}
            type="button"
            className={`pill-tab${code === kind ? ' active' : ''}`}
            onClick={() => setKind(code)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="layout-2">
        <section className="panel table-scroll">
          <h2>Items</h2>
          {loading ? <p className="muted">Loading…</p> : null}
          {!loading && items.length === 0 ? (
            <p className="muted">Nothing here yet.</p>
          ) : null}
          {items.length > 0 ? (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Category</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td className="cell-title">
                      {text(item.title)}
                      {item.isHighlight ? (
                        <span className="badge badge-warn" style={{ marginLeft: 8 }}>
                          Highlight
                        </span>
                      ) : null}
                    </td>
                    <td>{item.category}</td>
                    <td>
                      <span
                        className={`badge ${item.status === 'PUBLISHED' ? 'badge-ok' : 'badge-muted'}`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td>
                      {item.status === 'PUBLISHED' ? (
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={() => void act(() => feed.archive(item.id))}
                        >
                          Archive
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-inline"
                          onClick={() => void act(() => feed.publish(item.id))}
                        >
                          Publish
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </section>
        <section className="panel">
          <h2>New item</h2>
          <form className="stack-form" onSubmit={submit}>
            <label className="field">
              <span>Category</span>
              <select
                value={form.category || categories[0]}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{kind === 'GK' ? 'Fact' : 'Headline'}</span>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </label>
            <label className="field">
              <span>In Malayalam</span>
              <input
                value={form.titleMl}
                onChange={(e) => setForm({ ...form, titleMl: e.target.value })}
              />
            </label>
            {kind !== 'GK' ? (
              <>
                <label className="field">
                  <span>Summary</span>
                  <textarea
                    rows={3}
                    value={form.summary}
                    onChange={(e) => setForm({ ...form, summary: e.target.value })}
                  />
                </label>
                <label className="field">
                  <span>Summary in Malayalam</span>
                  <textarea
                    rows={3}
                    value={form.summaryMl}
                    onChange={(e) => setForm({ ...form, summaryMl: e.target.value })}
                  />
                </label>
              </>
            ) : null}
            {isNews ? (
              <>
                <label className="field">
                  <span>Source name</span>
                  <input
                    required
                    value={form.sourceName}
                    onChange={(e) => setForm({ ...form, sourceName: e.target.value })}
                  />
                </label>
                <label className="field">
                  <span>Source link</span>
                  <input
                    required
                    type="url"
                    placeholder="https://"
                    value={form.sourceUrl}
                    onChange={(e) => setForm({ ...form, sourceUrl: e.target.value })}
                  />
                  <small className="muted">
                    Write your own short summary and link to the original. Don’t
                    copy the full article.
                  </small>
                </label>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={form.isHighlight}
                    onChange={(e) => setForm({ ...form, isHighlight: e.target.checked })}
                  />
                  Show first, as a highlight
                </label>
              </>
            ) : null}
            <button className="btn btn-inline" type="submit">
              Save draft
            </button>
          </form>
        </section>
      </div>
    </>
  );
}
