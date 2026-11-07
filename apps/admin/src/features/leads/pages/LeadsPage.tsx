import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ORG_CHANGED_EVENT } from '../../../lib/api';
import {
  leads as leadsApi,
  type Lead,
  type LeadActivity,
  type LeadStatus,
} from '../../content/api';

const COLUMNS: Array<[LeadStatus, string]> = [
  ['NEW', 'New'],
  ['CONTACTED', 'Contacted'],
  ['FOLLOW_UP', 'Follow-up'],
  ['DEMO_CLASS', 'Demo class'],
  ['ADMITTED', 'Admitted'],
  ['LOST', 'Lost'],
];

const SOURCES: Array<[string, string]> = [
  ['WALK_IN', 'Walk-in'],
  ['PHONE', 'Phone'],
  ['WHATSAPP', 'WhatsApp'],
  ['WEB_FORM', 'Web form'],
  ['QR', 'QR poster'],
  ['REFERRAL', 'Referral'],
  ['CAMPAIGN', 'Campaign'],
  ['OTHER', 'Other'],
];
const sourceLabel = (code: string) =>
  SOURCES.find(([c]) => c === code)?.[1] ?? code;

const ACTIVITY_LABELS: Record<string, string> = {
  CALL: 'Call',
  NOTE: 'Note',
  WHATSAPP: 'WhatsApp',
  VISIT: 'Visit',
  STATUS_CHANGE: 'Status',
};

function followUp(lead: Lead): { label: string; tone: string } | null {
  if (!lead.nextFollowUpAt) return null;
  const due = new Date(lead.nextFollowUpAt);
  const today = new Date();
  const label = due.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  if (due.toDateString() === today.toDateString()) {
    return { label: 'Today', tone: 'badge-warn' };
  }
  return due < today
    ? { label: `Overdue · ${label}`, tone: 'badge-danger' }
    : { label, tone: 'badge-muted' };
}

const EMPTY_FORM = {
  studentName: '',
  parentName: '',
  phone: '',
  email: '',
  courseInterest: '',
  source: 'WALK_IN',
  nextFollowUpAt: '',
};

export function LeadsPage() {
  const [rows, setRows] = useState<Lead[]>([]);
  const [selected, setSelected] = useState<
    (Lead & { activities: LeadActivity[] }) | null
  >(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [note, setNote] = useState('');
  const [noteType, setNoteType] = useState('CALL');
  const [admitEmail, setAdmitEmail] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setRows(await leadsApi.list());
      setError('');
    } catch (err) {
      setRows([]);
      setError(err instanceof Error ? err.message : 'Failed to load enquiries');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const onOrg = () => {
      setSelected(null);
      void load();
    };
    window.addEventListener(ORG_CHANGED_EVENT, onOrg);
    return () => window.removeEventListener(ORG_CHANGED_EVENT, onOrg);
  }, [load]);

  async function act(work: () => Promise<unknown>, reopen?: string) {
    setError('');
    try {
      await work();
      await load();
      if (reopen) setSelected(await leadsApi.get(reopen));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    }
  }

  async function addLead(e: FormEvent) {
    e.preventDefault();
    await act(async () => {
      await leadsApi.create({
        studentName: form.studentName,
        phone: form.phone,
        source: form.source,
        ...(form.parentName ? { parentName: form.parentName } : {}),
        ...(form.email ? { email: form.email } : {}),
        ...(form.courseInterest ? { courseInterest: form.courseInterest } : {}),
        ...(form.nextFollowUpAt
          ? { nextFollowUpAt: new Date(form.nextFollowUpAt).toISOString() }
          : {}),
      });
      setForm(EMPTY_FORM);
      setAdding(false);
    });
  }

  const open = rows.filter((l) => l.status !== 'ADMITTED' && l.status !== 'LOST');
  const decided = rows.filter((l) => l.status === 'ADMITTED' || l.status === 'LOST');
  const admitted = rows.filter((l) => l.status === 'ADMITTED').length;
  const dueToday = open.filter((l) => {
    const f = followUp(l);
    return f && f.tone !== 'badge-muted';
  }).length;

  return (
    <>
      <div className="page-hero">
        <div>
          <div className="chip" style={{ marginBottom: '0.65rem' }}>
            Institute · CRM
          </div>
          <h1>Enquiries</h1>
          <p>Track every enquiry from first contact to admission.</p>
        </div>
        <button
          type="button"
          className="btn btn-inline"
          onClick={() => setAdding((v) => !v)}
        >
          {adding ? 'Close' : '+ New enquiry'}
        </button>
      </div>
      {error ? <p className="error">{error}</p> : null}

      <div className="card-grid">
        <div className="stat-card">
          <h3>Open</h3>
          <p>{open.length}</p>
        </div>
        <div className="stat-card">
          <h3>Follow-ups due</h3>
          <p>{dueToday}</p>
        </div>
        <div className="stat-card">
          <h3>Admitted</h3>
          <p>{admitted}</p>
        </div>
        <div className="stat-card">
          <h3>Conversion</h3>
          <p>{decided.length ? `${Math.round((admitted / decided.length) * 100)}%` : '—'}</p>
        </div>
      </div>

      {adding ? (
        <section className="panel" style={{ marginBottom: '1rem' }}>
          <h2>New enquiry</h2>
          <form className="form-grid" onSubmit={addLead}>
            <label className="field">
              <span>Student name</span>
              <input
                required
                value={form.studentName}
                onChange={(e) => setForm({ ...form, studentName: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Parent name</span>
              <input
                value={form.parentName}
                onChange={(e) => setForm({ ...form, parentName: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Phone</span>
              <input
                required
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Email</span>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Interested in</span>
              <input
                placeholder="Class 10 · Maths"
                value={form.courseInterest}
                onChange={(e) => setForm({ ...form, courseInterest: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Source</span>
              <select
                value={form.source}
                onChange={(e) => setForm({ ...form, source: e.target.value })}
              >
                {SOURCES.map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Next follow-up</span>
              <input
                type="date"
                value={form.nextFollowUpAt}
                onChange={(e) => setForm({ ...form, nextFollowUpAt: e.target.value })}
              />
            </label>
            <div className="full">
              <button className="btn btn-inline" type="submit">
                Save enquiry
              </button>
            </div>
          </form>
        </section>
      ) : null}

      {loading ? <p className="muted">Loading…</p> : null}

      <div className={`crm-layout${selected ? ' has-drawer' : ''}`}>
        <div className="kanban">
          {COLUMNS.map(([status, label]) => {
            const cards = rows.filter((l) => l.status === status);
            return (
              <section key={status} className="kanban-col" aria-label={label}>
                <header>
                  <h3>{label}</h3>
                  <span className="kanban-count">{cards.length}</span>
                </header>
                {cards.map((lead) => {
                  const due = followUp(lead);
                  return (
                    <button
                      key={lead.id}
                      type="button"
                      className={`kanban-card${selected?.id === lead.id ? ' active' : ''}`}
                      onClick={() =>
                        void act(async () => {
                          setAdmitEmail('');
                          setSelected(await leadsApi.get(lead.id));
                        })
                      }
                    >
                      <strong>{lead.studentName}</strong>
                      <small className="muted">
                        {lead.courseInterest ?? lead.phone}
                      </small>
                      <span className="kanban-meta">
                        <span className="badge badge-muted">
                          {sourceLabel(lead.source)}
                        </span>
                        {due ? (
                          <span className={`badge ${due.tone}`}>{due.label}</span>
                        ) : null}
                      </span>
                    </button>
                  );
                })}
              </section>
            );
          })}
        </div>

        {selected ? (
          <aside className="panel crm-drawer" aria-label="Enquiry details">
            <div className="crm-drawer-head">
              <h2>{selected.studentName}</h2>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setSelected(null)}
              >
                Close
              </button>
            </div>
            {selected.parentName ? (
              <p className="muted">Parent: {selected.parentName}</p>
            ) : null}
            <p>
              <a className="link" href={`tel:${selected.phone}`}>
                {selected.phone}
              </a>
              {selected.email ? ` · ${selected.email}` : ''}
            </p>

            {selected.status === 'ADMITTED' ? (
              <p className="badge badge-ok">Admitted</p>
            ) : (
              <>
                <label className="field">
                  <span>Stage</span>
                  <select
                    value={selected.status}
                    onChange={(e) =>
                      void act(
                        () => leadsApi.update(selected.id, { status: e.target.value }),
                        selected.id,
                      )
                    }
                  >
                    {COLUMNS.filter(([s]) => s !== 'ADMITTED').map(([s, label]) => (
                      <option key={s} value={s}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Next follow-up</span>
                  <input
                    type="date"
                    value={selected.nextFollowUpAt?.slice(0, 10) ?? ''}
                    onChange={(e) =>
                      e.target.value
                        ? void act(
                            () =>
                              leadsApi.update(selected.id, {
                                nextFollowUpAt: new Date(e.target.value).toISOString(),
                              }),
                            selected.id,
                          )
                        : undefined
                    }
                  />
                </label>
                <form
                  className="stack-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!note.trim()) return;
                    void act(async () => {
                      await leadsApi.addActivity(selected.id, noteType, note);
                      setNote('');
                    }, selected.id);
                  }}
                >
                  <label className="field">
                    <span>Log activity</span>
                    <select
                      value={noteType}
                      onChange={(e) => setNoteType(e.target.value)}
                    >
                      {['CALL', 'WHATSAPP', 'VISIT', 'NOTE'].map((t) => (
                        <option key={t} value={t}>
                          {ACTIVITY_LABELS[t]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <textarea
                    aria-label="Activity details"
                    rows={2}
                    placeholder="What happened?"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                  <button className="btn btn-ghost" type="submit">
                    Add to timeline
                  </button>
                </form>
                <form
                  className="stack-form admit-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void act(
                      () => leadsApi.admit(selected.id, admitEmail || undefined),
                      selected.id,
                    );
                  }}
                >
                  {!selected.email ? (
                    <label className="field">
                      <span>Student email (needed to admit)</span>
                      <input
                        required
                        type="email"
                        value={admitEmail}
                        onChange={(e) => setAdmitEmail(e.target.value)}
                      />
                    </label>
                  ) : null}
                  <button className="btn" type="submit">
                    Admit: create student
                  </button>
                </form>
              </>
            )}

            <h3 style={{ marginTop: '1rem' }}>Timeline</h3>
            {selected.activities.length === 0 ? (
              <p className="muted">Nothing logged yet.</p>
            ) : null}
            <ul className="activity-list">
              {selected.activities.map((a) => (
                <li key={a.id} className="activity-item">
                  <span className="tone-dot tone-ok" />
                  <div>
                    <strong>{ACTIVITY_LABELS[a.type] ?? a.type}</strong> · {a.body}
                    <div className="muted" style={{ fontSize: '0.85rem' }}>
                      {new Date(a.createdAt).toLocaleString('en-IN')}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </aside>
        ) : null}
      </div>
    </>
  );
}
