import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  KIND_LABEL,
  liveApi,
  rupees,
  when,
  type AdminBooking,
  type AdminTeacher,
  type LiveSession,
} from '../api';

type Tab = 'upcoming' | 'past' | 'bookings' | 'refunds';

const TABS: Array<[Tab, string]> = [
  ['upcoming', 'Upcoming classes'],
  ['past', 'Past classes'],
  ['bookings', 'All bookings'],
  ['refunds', 'Refunds to process'],
];

const EMPTY_FORM = {
  teacherId: '',
  kind: 'GROUP' as 'GROUP' | 'WEBINAR',
  title: '',
  subject: '',
  description: '',
  startsAt: '',
  durationMinutes: 60,
  capacity: 10,
  price: 0,
};

function ScheduleForm({ onDone }: { onDone: (message: string) => void }) {
  const [teachers, setTeachers] = useState<AdminTeacher[]>([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    liveApi
      .teachers({ status: 'VERIFIED', limit: 100 })
      .then((res) => setTeachers(res.items))
      .catch((err: Error) => setError(err.message));
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const created = await liveApi.schedule({
        teacherId: form.teacherId,
        kind: form.kind,
        title: form.title.trim(),
        subject: form.subject.trim() || undefined,
        description: form.description.trim() || undefined,
        startsAt: new Date(form.startsAt).toISOString(),
        durationMinutes: Number(form.durationMinutes),
        capacity: Number(form.capacity),
        priceInPaise: Math.round(Number(form.price) * 100),
      });
      setForm(EMPTY_FORM);
      onDone(`Scheduled “${created.title}” for ${when(created.startsAt)}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not schedule');
    } finally {
      setBusy(false);
    }
  }

  const max = form.kind === 'GROUP' ? 10 : 500;
  return (
    <section className="panel" style={{ marginBottom: '1rem' }}>
      <h2>Schedule a class</h2>
      <p className="muted">
        Group classes take up to 10 students, webinars up to 500. Times are in your browser’s time zone.
      </p>
      {teachers.length === 0 && !error ? (
        <p className="muted">Verify a teacher first, then schedule their classes here.</p>
      ) : null}
      <form className="form-grid" onSubmit={submit}>
        <label className="field">
          <span>Teacher</span>
          <select
            required
            value={form.teacherId}
            onChange={(e) => setForm({ ...form, teacherId: e.target.value })}
          >
            <option value="">Choose a verified teacher</option>
            {teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.user.displayName} · {t.subjects.slice(0, 2).join(', ')}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Type</span>
          <select
            value={form.kind}
            onChange={(e) => {
              const kind = e.target.value as 'GROUP' | 'WEBINAR';
              setForm({ ...form, kind, capacity: kind === 'GROUP' ? 10 : 200 });
            }}
          >
            <option value="GROUP">Group class (up to 10)</option>
            <option value="WEBINAR">Webinar (up to 500)</option>
          </select>
        </label>
        <label className="field full">
          <span>Title</span>
          <input
            required
            minLength={5}
            maxLength={120}
            value={form.title}
            placeholder="SSLC Physics: electromagnetic induction revision"
            onChange={(e) => setForm({ ...form, title: e.target.value })}
          />
        </label>
        <label className="field">
          <span>Subject</span>
          <input value={form.subject} maxLength={60} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
        </label>
        <label className="field">
          <span>Starts at</span>
          <input
            required
            type="datetime-local"
            value={form.startsAt}
            onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
          />
        </label>
        <label className="field">
          <span>Length (minutes)</span>
          <input
            required
            type="number"
            min={30}
            max={180}
            step={15}
            value={form.durationMinutes}
            onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) })}
          />
        </label>
        <label className="field">
          <span>Seats (max {max})</span>
          <input
            required
            type="number"
            min={2}
            max={max}
            value={form.capacity}
            onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })}
          />
        </label>
        <label className="field">
          <span>Price per student (₹, 0 for free)</span>
          <input
            required
            type="number"
            min={0}
            step={1}
            value={form.price}
            onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
          />
        </label>
        <label className="field full">
          <span>Description</span>
          <textarea
            rows={3}
            maxLength={1500}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
        </label>
        {error ? <p className="error full">{error}</p> : null}
        <div className="full">
          <button className="btn btn-inline" type="submit" disabled={busy}>
            {busy ? 'Scheduling…' : 'Schedule class'}
          </button>
        </div>
      </form>
    </section>
  );
}

const STATUS_BADGE: Record<string, string> = {
  CONFIRMED: 'badge-ok',
  COMPLETED: 'badge-info',
  HOLD: 'badge-warn',
  CANCELLED: 'badge-muted',
  NO_SHOW: 'badge-danger',
  SCHEDULED: 'badge-ok',
};

export function LiveClassesPage() {
  const [tab, setTab] = useState<Tab>('upcoming');
  const [sessions, setSessions] = useState<LiveSession[]>([]);
  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [scheduling, setScheduling] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [refs, setRefs] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (tab === 'upcoming' || tab === 'past') {
        setSessions((await liveApi.sessions({ scope: tab, limit: 50 })).items);
      } else {
        setBookings(
          (await liveApi.bookings({ refundStatus: tab === 'refunds' ? 'PENDING' : undefined, limit: 50 })).items,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    void load();
  }, [load]);

  async function cancel(session: LiveSession) {
    const reason = window.prompt(`Cancel “${session.title}”? Every student is refunded in full. Reason:`);
    if (!reason) return;
    try {
      const res = await liveApi.cancelSession(session.id, reason);
      setNotice(`Cancelled. ${res.bookingsCancelled} booking(s) refunded.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel');
    }
  }

  async function markRefunded(booking: AdminBooking) {
    const reference = (refs[booking.id] ?? '').trim();
    if (reference.length < 3) {
      setError('Enter the refund reference from Razorpay first.');
      return;
    }
    try {
      await liveApi.refunded(booking.id, reference);
      setNotice('Refund recorded.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record refund');
    }
  }

  return (
    <>
      <div className="page-hero">
        <div>
          <div className="chip" style={{ marginBottom: '0.65rem' }}>
            Online classes
          </div>
          <h1>Classes & bookings</h1>
          <p>Group classes, webinars and 1:1 sessions booked by students.</p>
        </div>
        <button type="button" className="btn btn-inline" onClick={() => setScheduling((v) => !v)}>
          {scheduling ? 'Close' : '+ Schedule class'}
        </button>
      </div>
      {notice ? <p className="chip chip-accent">{notice}</p> : null}
      {error ? <p className="error">{error}</p> : null}
      {scheduling ? (
        <ScheduleForm
          onDone={(m) => {
            setNotice(m);
            setScheduling(false);
            setTab('upcoming');
            void load();
          }}
        />
      ) : null}

      <div className="pill-tabs" style={{ margin: '1rem 0' }}>
        {TABS.map(([code, label]) => (
          <button
            key={code}
            type="button"
            className={`pill-tab${code === tab ? ' active' : ''}`}
            onClick={() => setTab(code)}
          >
            {label}
          </button>
        ))}
      </div>

      <section className="panel table-scroll">
        {loading ? <p className="muted">Loading…</p> : null}

        {!loading && (tab === 'upcoming' || tab === 'past') ? (
          sessions.length === 0 ? (
            <p className="muted">{tab === 'upcoming' ? 'No upcoming classes.' : 'No past classes yet.'}</p>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Class</th>
                  <th>Type</th>
                  <th>Teacher</th>
                  <th>When (IST)</th>
                  <th>Seats</th>
                  <th>Price</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id}>
                    <td className="cell-title">
                      {s.title}
                      {s.subject ? <div className="muted" style={{ fontSize: '0.8rem' }}>{s.subject}</div> : null}
                    </td>
                    <td>{KIND_LABEL[s.kind]}</td>
                    <td>{s.teacher?.user.displayName ?? '—'}</td>
                    <td>{when(s.startsAt)}</td>
                    <td>
                      {s.booked ?? 0}/{s.capacity}
                      {tab === 'past' ? <div className="muted" style={{ fontSize: '0.8rem' }}>{s.attended ?? 0} joined</div> : null}
                    </td>
                    <td>{rupees(s.priceInPaise)}</td>
                    <td>
                      <span className={`badge ${STATUS_BADGE[s.status] ?? 'badge-muted'}`}>{s.status}</span>
                      {s.cancelReason ? <div className="muted" style={{ fontSize: '0.8rem' }}>{s.cancelReason}</div> : null}
                    </td>
                    <td>
                      {tab === 'upcoming' ? (
                        <button type="button" className="btn btn-ghost" onClick={() => cancel(s)}>
                          Cancel
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        ) : null}

        {!loading && (tab === 'bookings' || tab === 'refunds') ? (
          bookings.length === 0 ? (
            <p className="muted">{tab === 'refunds' ? 'No refunds waiting.' : 'No bookings yet.'}</p>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Class</th>
                  <th>When (IST)</th>
                  <th>Paid</th>
                  <th>Status</th>
                  <th>Refund</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((b) => (
                  <tr key={b.id}>
                    <td className="cell-title">
                      {b.student.displayName ?? '—'}
                      <div className="muted" style={{ fontSize: '0.8rem' }}>{b.student.email}</div>
                    </td>
                    <td>
                      {b.session.title}
                      <div className="muted" style={{ fontSize: '0.8rem' }}>
                        {KIND_LABEL[b.session.kind]} · {b.session.teacher?.user.displayName ?? '—'}
                      </div>
                    </td>
                    <td>{when(b.session.startsAt)}</td>
                    <td>
                      {rupees(b.priceInPaise)}
                      {b.payment ? <div className="muted" style={{ fontSize: '0.8rem' }}>{b.payment.status}</div> : null}
                    </td>
                    <td>
                      <span className={`badge ${STATUS_BADGE[b.status] ?? 'badge-muted'}`}>{b.status}</span>
                      {b.cancelReason ? <div className="muted" style={{ fontSize: '0.8rem' }}>{b.cancelReason}</div> : null}
                    </td>
                    <td>
                      {b.refundStatus === 'NONE' ? (
                        '—'
                      ) : b.refundStatus === 'PROCESSED' ? (
                        <>
                          {rupees(b.refundInPaise)} refunded
                          <div className="muted" style={{ fontSize: '0.8rem' }}>{b.refundReference}</div>
                        </>
                      ) : (
                        <div style={{ display: 'grid', gap: '0.35rem', minWidth: 180 }}>
                          <strong>{rupees(b.refundInPaise)} due</strong>
                          <input
                            aria-label="Refund reference"
                            placeholder="Razorpay refund id"
                            value={refs[b.id] ?? ''}
                            onChange={(e) => setRefs({ ...refs, [b.id]: e.target.value })}
                          />
                          <button type="button" className="btn btn-ghost" onClick={() => markRefunded(b)}>
                            Mark refunded
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        ) : null}
      </section>
    </>
  );
}
