import { useEffect, useState, type FormEvent } from 'react';
import {
  getActiveOrganizationId,
  setActiveOrganizationId,
} from '../../../lib/api';
import {
  MOCK_ANNOUNCEMENTS,
  MOCK_INBOX,
  MOCK_ORGS,
} from '../../../lib/mockData';
import { isPresentationMode } from '../../../lib/presentationMode';
import {
  listMyOrganizations,
  type Organization,
} from '../../organizations/api';
import { listBatches, type Batch } from '../../organizations/people-academic-api';
import {
  createAnnouncement,
  dispatchReminders,
  listAnnouncements,
  orgInbox,
  publishAnnouncement,
  type Announcement,
  type InboxItem,
} from '../api';

function textOf(value: InboxItem['title']) {
  if (typeof value === 'string') return value;
  return value?.en ?? JSON.stringify(value);
}

export function NotificationsPage() {
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [activeId, setActiveId] = useState(getActiveOrganizationId());
  const [batches, setBatches] = useState<Batch[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [inbox, setInbox] = useState<InboxItem[]>([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [usingMock, setUsingMock] = useState(false);
  const [title, setTitle] = useState('Batch update');
  const [body, setBody] = useState('Please check tomorrow’s schedule.');
  const [audience, setAudience] = useState('ALL_MEMBERS');
  const [batchId, setBatchId] = useState('');

  async function load(orgId: string) {
    setError('');
    if (isPresentationMode()) {
      setAnnouncements(MOCK_ANNOUNCEMENTS as Announcement[]);
      setInbox(MOCK_INBOX as InboxItem[]);
      setBatches([]);
      setUsingMock(true);
      return;
    }
    try {
      const [a, i, b] = await Promise.all([
        listAnnouncements(orgId),
        orgInbox(orgId),
        listBatches(orgId),
      ]);
      setAnnouncements(a);
      setInbox(i);
      setBatches(b);
      setBatchId((id) => id || b[0]?.id || '');
      setUsingMock(false);
    } catch (err) {
      setAnnouncements([]);
      setInbox([]);
      setBatches([]);
      setUsingMock(false);
      setError(err instanceof Error ? err.message : 'Failed to load notifications');
    }
  }

  useEffect(() => {
    if (isPresentationMode()) {
      setOrgs(MOCK_ORGS as Organization[]);
      setActiveId(MOCK_ORGS[0].id);
      void load(MOCK_ORGS[0].id);
      return;
    }
    listMyOrganizations()
      .then((mine) => {
        setOrgs(mine);
        const selected =
          activeId && mine.some((o) => o.id === activeId)
            ? activeId
            : mine[0]?.id ?? null;
        if (selected) {
          setActiveOrganizationId(selected);
          setActiveId(selected);
          return load(selected);
        }
        setAnnouncements([]);
        setInbox([]);
      })
      .catch((err) => {
        setOrgs([]);
        setError(err instanceof Error ? err.message : 'Failed to load orgs');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!activeId || usingMock) {
      setMessage('Presentation mode — connect API to publish live.');
      return;
    }
    setMessage('');
    try {
      await createAnnouncement(activeId, {
        title,
        body,
        audience,
        batchId: audience === 'BATCH' ? batchId : undefined,
        ...(audience === 'ROLE' ? { roleTarget: 'STUDENT' } : {}),
        publishNow: true,
      });
      setMessage('Announcement published');
      await load(activeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create failed');
    }
  }

  async function onDispatch() {
    if (!activeId || usingMock) {
      setMessage('Presentation mode — reminders need a live institute.');
      return;
    }
    setMessage('');
    try {
      const result = await dispatchReminders(activeId);
      setMessage(`Reminders dispatched: ${JSON.stringify(result)}`);
      await load(activeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dispatch failed');
    }
  }

  return (
    <>
      <div className="page-hero">
        <div>
          <div className="chip" style={{ marginBottom: '0.65rem' }}>
            {usingMock ? 'Presentation mode · sample outreach' : 'Live outreach'}
          </div>
          <h1>Announcements</h1>
          <p>Publish institute notices and dispatch fee or exam reminders.</p>
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'end' }}>
          {orgs.length > 0 ? (
            <label className="field" style={{ margin: 0, minWidth: 200 }}>
              <span>Institute</span>
              <select
                value={activeId ?? ''}
                onChange={(e) => {
                  setActiveOrganizationId(e.target.value);
                  setActiveId(e.target.value);
                  void load(e.target.value);
                }}
              >
                {orgs.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <button className="btn btn-inline btn-secondary" type="button" onClick={() => void onDispatch()}>
            Dispatch reminders
          </button>
        </div>
      </div>

      {error ? <div className="error">{error}</div> : null}
      {message ? <p className="chip chip-accent">{message}</p> : null}

      <div className="layout-2">
        <section className="panel">
          <h2>Compose</h2>
          <form onSubmit={onCreate} style={{ display: 'grid', gap: 10, marginTop: 12 }}>
            <label className="field">
              <span>Title</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} required />
            </label>
            <label className="field">
              <span>Body</span>
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={4}
                required
              />
            </label>
            <label className="field">
              <span>Audience</span>
              <select value={audience} onChange={(e) => setAudience(e.target.value)}>
                <option value="ALL_MEMBERS">All members</option>
                <option value="BATCH">Batch</option>
                <option value="ROLE">Students only</option>
              </select>
            </label>
            {audience === 'BATCH' ? (
              <label className="field">
                <span>Batch</span>
                <select value={batchId} onChange={(e) => setBatchId(e.target.value)}>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <button className="btn btn-inline" type="submit">
              Publish now
            </button>
          </form>
        </section>

        <section className="panel">
          <h2>Inbox preview</h2>
          <p className="muted">What members see in this institute.</p>
          <ul className="activity-list">
            {inbox.map((n) => (
              <li key={n.id} className="activity-item">
                <span className={`tone-dot ${n.readAt ? 'tone-ok' : 'tone-warn'}`} />
                <div>
                  <strong>
                    [{n.kind}] {textOf(n.title)}
                  </strong>
                  <div className="muted" style={{ fontSize: '0.85rem' }}>
                    {textOf(n.body)}
                    {n.readAt ? '' : ' · unread'}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="panel" style={{ marginTop: '1rem' }}>
        <h2>Published & drafts</h2>
        <ul className="activity-list">
          {announcements.map((a) => (
            <li key={a.id} className="activity-item">
              <span
                className={`tone-dot ${a.status === 'PUBLISHED' ? 'tone-ok' : 'tone-info'}`}
              />
              <div style={{ width: '100%' }}>
                <strong>{a.title}</strong>
                <div className="muted" style={{ fontSize: '0.85rem' }}>
                  {a.status} · {a.audience}
                </div>
                <div style={{ marginTop: 4 }}>{a.body}</div>
                {a.status !== 'PUBLISHED' && activeId && !usingMock ? (
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ marginTop: 8 }}
                    onClick={() =>
                      void publishAnnouncement(activeId, a.id).then(() =>
                        load(activeId),
                      )
                    }
                  >
                    Publish
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
