import { useCallback, useEffect, useState } from 'react';
import {
  liveApi,
  rupees,
  when,
  type AdminReview,
  type AdminTeacher,
  type TeacherStatus,
} from '../api';

type Tab = 'PENDING' | 'VERIFIED' | 'REJECTED' | 'SUSPENDED' | 'reviews';

const TABS: Array<[Tab, string]> = [
  ['PENDING', 'Waiting for review'],
  ['VERIFIED', 'Verified'],
  ['REJECTED', 'Needs changes'],
  ['SUSPENDED', 'Suspended'],
  ['reviews', 'Student reviews'],
];

const BADGE: Record<TeacherStatus, string> = {
  PENDING: 'badge-warn',
  VERIFIED: 'badge-ok',
  REJECTED: 'badge-muted',
  SUSPENDED: 'badge-danger',
};

function Decision({
  teacher,
  onDone,
}: {
  teacher: AdminTeacher;
  onDone: (message: string) => void;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function decide(status: TeacherStatus) {
    if (status !== 'VERIFIED' && !reason.trim()) {
      setError('Write a reason the teacher will see.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await liveApi.decide(teacher.id, status, reason.trim() || undefined);
      const name = teacher.user.displayName ?? 'Teacher';
      onDone(
        status === 'VERIFIED'
          ? `${name} is verified and visible to students.`
          : status === 'REJECTED'
            ? `${name} was asked for changes.`
            : `${name} is suspended. ${res.sessionsCancelled} upcoming session(s) cancelled and refunded.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack-form" style={{ marginTop: '0.75rem' }}>
      <label className="field">
        <span>Reason (shown to the teacher; needed to reject or suspend)</span>
        <input
          value={reason}
          maxLength={300}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Please upload your B.Ed certificate"
        />
      </label>
      {error ? <p className="error">{error}</p> : null}
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        {teacher.status !== 'VERIFIED' ? (
          <button className="btn btn-inline" disabled={busy} onClick={() => decide('VERIFIED')}>
            Verify teacher
          </button>
        ) : null}
        {teacher.status === 'PENDING' ? (
          <button className="btn btn-ghost" disabled={busy} onClick={() => decide('REJECTED')}>
            Ask for changes
          </button>
        ) : null}
        {teacher.status === 'VERIFIED' ? (
          <button className="btn btn-ghost" disabled={busy} onClick={() => decide('SUSPENDED')}>
            Suspend and cancel classes
          </button>
        ) : null}
      </div>
    </div>
  );
}

function TeacherRow({ teacher, onDone }: { teacher: AdminTeacher; onDone: (m: string) => void }) {
  const [open, setOpen] = useState(teacher.status === 'PENDING');
  return (
    <article className="panel" style={{ marginBottom: '0.75rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
        <div style={{ minWidth: 0 }}>
          <h3 style={{ margin: 0 }}>
            {teacher.user.displayName ?? 'Unnamed'}{' '}
            <span className={`badge ${BADGE[teacher.status]}`}>{teacher.status}</span>
          </h3>
          <p className="muted" style={{ margin: '0.25rem 0 0' }}>
            {teacher.headline}
          </p>
          <p className="muted" style={{ margin: '0.25rem 0 0', fontSize: '0.85rem' }}>
            {teacher.user.email ?? '—'} · {teacher.user.phone ?? 'no phone'} · applied {when(teacher.createdAt)}
          </p>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div>
            ★ {teacher.ratingCount ? teacher.ratingAvg.toFixed(1) : '—'}{' '}
            <span className="muted">({teacher.ratingCount})</span>
          </div>
          <div className="muted" style={{ fontSize: '0.85rem' }}>
            {teacher._count.sessions} sessions
          </div>
          <button type="button" className="btn btn-ghost" onClick={() => setOpen((v) => !v)}>
            {open ? 'Hide' : 'Review'}
          </button>
        </div>
      </div>
      {open ? (
        <div style={{ marginTop: '0.75rem' }}>
          <p style={{ whiteSpace: 'pre-wrap' }}>{teacher.bio}</p>
          <div className="card-grid">
            <div>
              <h4>Qualifications</h4>
              <ul>
                {teacher.qualifications.map((q, i) => (
                  <li key={i}>
                    {q.title}
                    {q.institution ? `, ${q.institution}` : ''}
                    {q.year ? ` (${q.year})` : ''}
                  </li>
                ))}
              </ul>
              <p className="muted">{teacher.experienceYears} years teaching</p>
            </div>
            <div>
              <h4>Teaches</h4>
              <p>{teacher.subjects.join(', ') || '—'}</p>
              <p className="muted">
                Levels: {teacher.levels.join(', ') || '—'} · Languages: {teacher.languages.join(', ') || '—'}
              </p>
            </div>
            <div>
              <h4>Sessions offered</h4>
              {teacher.offerings.length ? (
                <ul>
                  {teacher.offerings.map((o) => (
                    <li key={o.id}>
                      {o.title} · {o.durationMinutes} min · {rupees(o.priceInPaise)}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">None yet</p>
              )}
              <p className="muted">
                {teacher._count.availability ? `${teacher._count.availability} weekly time ranges` : 'No hours set yet'}
              </p>
            </div>
          </div>
          {teacher.statusReason ? <p className="muted">Last note: {teacher.statusReason}</p> : null}
          <p className="muted" style={{ fontSize: '0.85rem' }}>
            Check identity and certificates before verifying. Document upload and KYC are not built yet.
          </p>
          {teacher.status !== 'REJECTED' ? <Decision teacher={teacher} onDone={onDone} /> : null}
        </div>
      ) : null}
    </article>
  );
}

export function TeachersPage() {
  const [tab, setTab] = useState<Tab>('PENDING');
  const [teachers, setTeachers] = useState<AdminTeacher[]>([]);
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (tab === 'reviews') {
        setReviews((await liveApi.reviews({ limit: 50 })).items);
      } else {
        setTeachers((await liveApi.teachers({ status: tab, search, limit: 50 })).items);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [tab, search]);

  useEffect(() => {
    void load();
  }, [load]);

  async function moderate(review: AdminReview) {
    try {
      await liveApi.moderate(review.id, review.status === 'VISIBLE' ? 'HIDDEN' : 'VISIBLE');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update review');
    }
  }

  return (
    <>
      <div className="page-hero">
        <div>
          <div className="chip" style={{ marginBottom: '0.65rem' }}>
            Online classes
          </div>
          <h1>Teachers</h1>
          <p>Verify independent teachers before students can find and book them.</p>
        </div>
      </div>
      {notice ? <p className="chip chip-accent">{notice}</p> : null}
      {error ? <p className="error">{error}</p> : null}

      <div className="pill-tabs" style={{ margin: '1rem 0' }}>
        {TABS.map(([code, label]) => (
          <button
            key={code}
            type="button"
            className={`pill-tab${code === tab ? ' active' : ''}`}
            onClick={() => {
              setTab(code);
              setNotice('');
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {tab !== 'reviews' ? (
        <form
          className="filters-row"
          onSubmit={(e) => {
            e.preventDefault();
            void load();
          }}
        >
          <input
            type="search"
            aria-label="Search teachers"
            placeholder="Name, email or headline"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button className="btn btn-inline" type="submit">
            Search
          </button>
        </form>
      ) : null}

      {loading ? <p className="muted">Loading…</p> : null}

      {!loading && tab !== 'reviews' ? (
        teachers.length === 0 ? (
          <section className="panel">
            <p className="muted">
              {tab === 'PENDING'
                ? 'No applications waiting. Teachers apply from the app under Me → Teach on Vidhyamithru.'
                : 'No teachers here.'}
            </p>
          </section>
        ) : (
          teachers.map((t) => (
            <TeacherRow
              key={t.id}
              teacher={t}
              onDone={(m) => {
                setNotice(m);
                void load();
              }}
            />
          ))
        )
      ) : null}

      {!loading && tab === 'reviews' ? (
        <section className="panel table-scroll">
          {reviews.length === 0 ? (
            <p className="muted">No reviews yet.</p>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Teacher</th>
                  <th>Student</th>
                  <th>Rating</th>
                  <th>Review</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {reviews.map((r) => (
                  <tr key={r.id}>
                    <td className="cell-title">
                      {r.teacher.user.displayName}
                      <div className="muted" style={{ fontSize: '0.8rem' }}>
                        {r.session.title} · {when(r.session.startsAt)}
                      </div>
                    </td>
                    <td>{r.student.displayName}</td>
                    <td>{'★'.repeat(r.rating)}</td>
                    <td>
                      {r.comment ?? <span className="muted">No comment</span>}
                      {r.teacherReply ? (
                        <div className="muted" style={{ fontSize: '0.8rem' }}>
                          Reply: {r.teacherReply}
                        </div>
                      ) : null}
                    </td>
                    <td>
                      <span className={`badge ${r.status === 'VISIBLE' ? 'badge-ok' : 'badge-muted'}`}>
                        {r.status}
                      </span>
                    </td>
                    <td>
                      <button type="button" className="btn btn-ghost" onClick={() => moderate(r)}>
                        {r.status === 'VISIBLE' ? 'Hide' : 'Show'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ) : null}
    </>
  );
}
