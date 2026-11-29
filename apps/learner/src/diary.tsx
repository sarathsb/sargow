import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Heart, Lightbulb, LockKeyhole, NotebookPen, Puzzle, ShieldCheck } from 'lucide-react';
import { segment, withQuery } from './api';
import { dateLabel, dayKey, useData, useProfile } from './data';
import { Empty, ErrorState, IconTile, Loading, PageHeading, PendingState } from './ui';
import journal from './assets/diary-journal.jpg';

const pinKey = 'sargow.learner.diary-lock';
type PinLock = { owner: string; salt: number[]; digest: string; failures: number; until: number };
interface DiaryPage { date: string; learned: string | null; hard: string | null; good: string | null; }
const prompts = [
  ['learned', 'What did I learn?', Lightbulb, 'warm'],
  ['hard', 'What was hard?', Puzzle, 'purple'],
  ['good', 'One good thing', Heart, 'teal'],
] as const;

export function clearDiaryLock() {
  try { sessionStorage.removeItem(pinKey); } catch { /* The browser may disable storage. */ }
}

function readLock(owner: string): PinLock | null {
  const raw = sessionStorage.getItem(pinKey);
  const lock = raw && JSON.parse(raw) as PinLock;
  return lock && lock.owner === owner ? lock : null;
}

async function pinDigest(pin: string, salt: number[]) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const digest = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: Uint8Array.from(salt), iterations: 210_000 }, key, 256);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function Diary() {
  const { preview } = useData();
  const profile = useProfile();
  const [unlocked, setUnlocked] = useState(false);
  return <>
    <PageHeading title="Daily diary" subtitle="A private place to reflect on your learning." action={unlocked && <button type="button" className="button secondary"
      onClick={() => setUnlocked(false)}><LockKeyhole size={16} />Lock diary</button>} />
    {preview ? <div className="diary-welcome"><div className="card diary-guest">
      <IconTile icon={NotebookPen} tone="purple" /><h2>Sign in to open your diary</h2>
      <p className="muted">Your entries are saved to your Sargow account.</p>
      <div><Link className="button" to="/sign-in">Sign in</Link></div>
    </div><DiaryCover /></div>
      : <><PendingState result={profile} />
        {profile.data && (unlocked ? <DiaryPages /> : <DiaryGate owner={profile.data.id} unlock={() => setUnlocked(true)} />)}
      </>}
  </>;
}

function DiaryCover() {
  return <div className="diary-cover"><img src={journal} width="1536" height="1024" alt="" />
    <span><ShieldCheck size={17} aria-hidden />Private to you</span>
  </div>;
}

function DiaryGate({ owner, unlock }: { owner: string; unlock: () => void }) {
  const [pin, setPin] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [{ lock, available }, setState] = useState(() => {
    try { return { lock: readLock(owner), available: Boolean(crypto.subtle) }; }
    catch { return { lock: null, available: false }; }
  });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!/^\d{4}$/.test(pin)) { setError('Enter a 4-digit PIN.'); return; }
    if (!lock && pin !== confirmation) { setError('The PINs don’t match.'); return; }
    if (lock && lock.until > Date.now()) { setError('Too many attempts. Try again in a minute.'); return; }
    setBusy(true);
    setError('');
    try {
      const salt = lock?.salt ?? Array.from(crypto.getRandomValues(new Uint8Array(16)));
      const digest = await pinDigest(pin, salt);
      if (lock && digest !== lock.digest) {
        const failures = lock.failures + 1;
        const next = { ...lock, failures: failures >= 5 ? 0 : failures, until: failures >= 5 ? Date.now() + 60_000 : 0 };
        sessionStorage.setItem(pinKey, JSON.stringify(next));
        setState({ lock: next, available });
        setPin('');
        setError(next.until ? 'Too many attempts. Try again in a minute.' : 'That PIN didn’t match.');
        return;
      }
      sessionStorage.setItem(pinKey, JSON.stringify({ owner, salt, digest, failures: 0, until: 0 } satisfies PinLock));
      unlock();
    } catch {
      setError('The browser couldn’t store the diary PIN.');
    } finally {
      setBusy(false);
    }
  }

  if (!available) return <Empty icon={LockKeyhole} title="Diary lock unavailable"
    detail="Open the panel over HTTPS or localhost with browser session storage enabled." />;
  return <div className="diary-welcome"><form className="card form-card diary-gate" onSubmit={submit}>
    <IconTile icon={LockKeyhole} tone="purple" />
    <h2>{lock ? 'Unlock your diary' : 'Set a diary PIN'}</h2>
    <p className="muted">This PIN locks the diary in this browser tab while you’re signed in.</p>
    <label className="field"><span>4-digit PIN</span><input type="password" autoComplete="off" inputMode="numeric" pattern="[0-9]{4}"
      required maxLength={4} value={pin} onChange={(event) => setPin(event.target.value)} /></label>
    {!lock && <label className="field"><span>Confirm PIN</span><input type="password" autoComplete="off" inputMode="numeric" pattern="[0-9]{4}"
      required maxLength={4} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></label>}
    {error && <ErrorState error={new Error(error)} />}
    <div><button className="button" disabled={busy}><LockKeyhole size={16} />{lock ? 'Unlock diary' : 'Set PIN and open diary'}</button></div>
  </form><DiaryCover /></div>;
}

function DiaryPages() {
  const { api } = useData();
  const [pages, setPages] = useState<DiaryPage[] | null>(null);
  const [date, setDate] = useState(dayKey());
  const [revision, setRevision] = useState(0);
  const [formVersion, setFormVersion] = useState(0);
  const [status, setStatus] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const session = useRef<AbortController | null>(null);
  const today = dayKey();
  const yesterday = dayKey(Date.now() - 86_400_000);
  const editable = date === today || date === yesterday;
  const page = pages?.find((item) => item.date === date);

  useEffect(() => {
    const controller = new AbortController();
    session.current = controller;
    void api.request<DiaryPage[]>(withQuery('/me/diary', { limit: 100 }), { signal: controller.signal })
      .then(setPages).catch((cause: unknown) => { if (!controller.signal.aborted) setError(cause); });
    return () => controller.abort();
  }, [api, revision]);

  function pick(value: string) { setDate(value); setStatus(''); setError(null); }

  async function write(body?: Record<string, string>) {
    const signal = session.current?.signal;
    setBusy(true);
    setError(null);
    setStatus('');
    try {
      const saved = await api.request<DiaryPage>(`/me/diary/${segment(date)}`, body
        ? { method: 'PUT', body, signal } : { method: 'DELETE', signal });
      if (signal?.aborted) return;
      setPages((previous) => [
        ...(body ? [saved] : []), ...(previous ?? []).filter((item) => item.date !== date),
      ].sort((a, b) => b.date.localeCompare(a.date)));
      setFormVersion((version) => version + 1);
      setStatus(body ? 'Page saved. Take a moment to notice what went well today.' : 'Page deleted.');
    } catch (cause) {
      if (!signal?.aborted) setError(cause);
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }

  if (!pages) return error ? <ErrorState error={error} retry={() => { setError(null); setRevision(revision + 1); }} /> : <Loading label="Opening your diary…" />;
  return <div className="two-column diary-editor">
    <section className="card block diary-days"><h2><CalendarDays size={19} aria-hidden /> Diary pages</h2>
      <div className="diary-day-list" role="group" aria-label="Diary pages">
        {[today, yesterday, ...pages.map((item) => item.date).filter((value) => value !== today && value !== yesterday)].map((value) => (
          <button key={value} type="button" aria-pressed={value === date} disabled={busy} onClick={() => pick(value)}>
            {value === today ? 'Today' : value === yesterday ? 'Yesterday' : dateLabel(`${value}T00:00:00+05:30`)}
            {pages.some((item) => item.date === value) && <span className="tag">Saved</span>}
          </button>
        ))}
      </div>
    </section>
    <form className="card form-card diary-sheet" key={`${date}:${formVersion}`} onSubmit={(event) => {
      event.preventDefault();
      if (!editable || busy) return;
      const entries = new FormData(event.currentTarget);
      const body = Object.fromEntries(prompts.map(([key]) => [key, String(entries.get(key) ?? '').trim()]));
      if (!Object.values(body).some(Boolean)) { setError(new Error('Write at least one answer.')); return; }
      if (Object.values(body).some((text) => Array.from(text.normalize('NFC')).length > 300)) { setError(new Error('Keep each answer within 300 letters.')); return; }
      void write(body);
    }}>
      <div className="diary-sheet-heading"><IconTile icon={NotebookPen} tone="purple" /><h2>{dateLabel(`${date}T00:00:00+05:30`, { weekday: 'long', day: 'numeric', month: 'long' })}</h2></div>
      {prompts.map(([key, label, Icon, tone]) => <label className="field diary-prompt" key={key}><span><IconTile icon={Icon} tone={tone} />{label}</span>
        <textarea name={key} rows={3} readOnly={!editable} disabled={busy} maxLength={1200} defaultValue={page?.[key] ?? ''} /></label>)}
      {editable && <p className="muted">Up to 300 letters per answer.</p>}
      {Boolean(error) && <ErrorState error={error} />}
      {status && <p className="success-text" role="status">{status}</p>}
      <div className="button-row">
        {editable && <button type="submit" className="button" disabled={busy}>Save page</button>}
        {page && <button type="button" className="button danger" disabled={busy}
          onClick={() => { if (window.confirm('Permanently delete this diary page?')) void write(); }}>Delete page</button>}
      </div>
    </form>
  </div>;
}
