import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { segment, withQuery } from './api';
import { dateLabel, dateTime, dayKey, rupees, secureUrl, useCopy, useData, useResource } from './data';
import { useGroups } from './groups';
import type { LiveClass, Offering, Page, Tutor, TutorReview } from './types';
import { Empty, ErrorState, FilterGroup, PageHeading, Pagination, PendingState, titleCase } from './ui';

interface Hours { weekday: number; start: string; end: string }
interface StudioProfile {
  id: string; status: string; statusReason: string | null; headline: string; bio: string; experienceYears: number;
  subjects: string[]; languages: string[]; levels: string[];
  qualifications: { title: string; institution?: string; year?: number }[];
  availability: Hours[]; bufferMinutes: number; maxSessionsPerDay: number;
  timeOff: { id: string; date: string; reason?: string | null }[];
  offerings: (Offering & { isActive: boolean })[];
}
const profilePath = '/teacher/me';
const summaryPath = '/teacher/me/summary';
const sessionsPath = '/teacher/me/sessions';
const tabs = [['schedule', 'Schedule'], ['hours', 'Hours'], ['prices', 'Prices'], ['profile', 'Profile'], ['reviews', 'Reviews']] as const;
type Tab = typeof tabs[number][0];
const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function useStudioAction() {
  const { api } = useData();
  const queries = useQueryClient();
  return useMutation({
    mutationFn: ({ path, method, body }: { path: string; method: 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: object }) =>
      api.request(path, { method, body }),
    onSuccess: () => Promise.all([profilePath, summaryPath, sessionsPath, '/live-classes', '/teachers'].map((item) => queries.invalidateQueries({ queryKey: [item] }))),
  });
}

export function TeacherStudio() {
  const { preview } = useData();
  const [params, setParams] = useSearchParams();
  const profile = useResource<StudioProfile | null>(profilePath, !preview);
  const verified = profile.data?.status === 'VERIFIED';
  const summary = useResource<{ upcomingSessions: number; completedSessions: number; earningsInPaise: number }>(summaryPath, verified);
  const tab = tabs.find(([key]) => params.get('tab') === key)?.[0] ?? 'schedule';

  return <><PageHeading title="Teacher Studio" subtitle="Manage your tutoring profile, hours, prices and live sessions." action={<Link className="button secondary" to="/classes">Browse classes</Link>} />
    {preview ? <Empty title="Sign in to teach on Sargow" action={<Link className="button" to="/sign-in">Sign in</Link>} /> : <>
      <PendingState result={profile} />
      {profile.isSuccess && (!profile.data ? <StudioProfileForm profile={null} /> : !verified ? <>
        <section className="card block"><h2>Application {titleCase(profile.data.status)}</h2>
          {profile.data.statusReason && <p>{profile.data.statusReason}</p>}</section>
        <StudioProfileForm profile={profile.data} />
      </> : <>
        <PendingState result={summary} />
        {summary.data && <section className="card block button-row studio-summary" aria-label="Teacher activity">
          <span className="tag">{summary.data.upcomingSessions} upcoming bookings</span><span className="tag">{summary.data.completedSessions} sessions completed</span><span className="tag">Earnings {rupees(summary.data.earningsInPaise)}</span>
        </section>}
        <FilterGroup items={tabs} value={tab} label="Teacher Studio sections" onChange={(value: Tab) => setParams({ tab: value })} />
        {tab === 'profile' && <StudioProfileForm profile={profile.data} />}
        {tab === 'hours' && <StudioHours profile={profile.data} />}
        {tab === 'prices' && <Prices profile={profile.data} />}
        {tab === 'schedule' && <StudioSchedule />}
        {tab === 'reviews' && <StudioReviews teacherId={profile.data.id} />}
      </>)}
    </>}
  </>;
}

function StudioReviews({ teacherId }: { teacherId: string }) {
  const path = `/teachers/${segment(teacherId)}`;
  const profile = useResource<Tutor>(path);
  return <>
    <PendingState result={profile} />
    {profile.data && (profile.data.reviews?.length ? <section className="stack" aria-label="Recent tutor reviews">
      {profile.data.reviews.map((item) => <StudioReview key={item.id} item={item} profilePath={path} />)}
    </section> : <Empty title="No published reviews yet" />)}
  </>;
}

function StudioReview({ item, profilePath }: { item: TutorReview; profilePath: string }) {
  const { api } = useData();
  const queries = useQueryClient();
  const [reply, setReply] = useState(item.teacherReply ?? '');
  const save = useMutation({
    mutationFn: () => api.request(`/teacher/me/reviews/${segment(item.id)}/reply`, { method: 'POST', body: { reply: reply.trim() } }),
    onSuccess: () => queries.invalidateQueries({ queryKey: [profilePath] }),
  });
  return <form className="card form-card" onSubmit={(event) => {
    event.preventDefault();
    if (reply.trim().length >= 2 && !save.isPending) save.mutate();
  }}>
    <div><strong>{item.studentName || 'Learner'} · {item.rating}/5 stars</strong><p className="muted">{dateLabel(item.createdAt)}</p></div>
    {item.comment && <p className="preline">{item.comment}</p>}
    <label className="field"><span>Public reply</span><textarea value={reply} onChange={(event) => { setReply(event.target.value); save.reset(); }}
      required minLength={2} maxLength={600} rows={3} disabled={save.isPending} /></label>
    {save.error && <ErrorState error={save.error} />}
    {save.isSuccess && <p className="success-text" role="status">Reply saved.</p>}
    <div><button className="button" type="submit" disabled={save.isPending || reply.trim().length < 2 || reply.trim() === item.teacherReply}>
      {save.isPending ? 'Saving…' : item.teacherReply ? 'Update reply' : 'Post reply'}
    </button></div>
  </form>;
}

function StudioProfileForm({ profile }: { profile: StudioProfile | null }) {
  const save = useStudioAction();
  const catalog = useGroups();
  const [qualifications, setQualifications] = useState(profile?.qualifications ?? []);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const text = (key: string) => String(fields.get(key) ?? '').trim();
    const list = (key: string) => text(key).split(',').map((word) => word.trim()).filter(Boolean);
    save.mutate({ path: profilePath, method: 'PUT', body: {
      headline: text('headline'), bio: text('bio'), experienceYears: Number(text('experience')),
      subjects: list('subjects'), languages: list('languages'), levels: fields.getAll('level'),
      qualifications: qualifications.map(({ title, institution, year }) => ({ title: title.trim(), institution: institution?.trim() || undefined, year })),
    } });
  }
  return <form className="card form-card" onSubmit={submit}>
    <h2>{profile ? 'Edit teaching profile' : 'Apply to teach'}</h2>
    <label className="field"><span>Headline</span><input name="headline" required minLength={5} maxLength={120} defaultValue={profile?.headline} /></label>
    <label className="field"><span>Bio</span><textarea name="bio" required minLength={20} maxLength={2000} defaultValue={profile?.bio} rows={4} /></label>
    <div className="care-grid">
      <label className="field"><span>Years of experience</span><input name="experience" type="number" required min={0} max={60} defaultValue={profile?.experienceYears ?? 0} /></label>
      <label className="field"><span>Subjects (comma separated)</span><input name="subjects" defaultValue={profile?.subjects.join(', ')} /></label>
      <label className="field"><span>Languages (comma separated)</span><input name="languages" defaultValue={profile?.languages.join(', ')} /></label>
    </div>
    <fieldset className="studio-fields"><legend>Education levels</legend><div className="button-row">
      {[...new Set([...catalog.groups.map((group) => group.code), ...(profile?.levels ?? [])])].map((code) => <label className="check-field" key={code}><input type="checkbox" name="level" value={code} defaultChecked={profile?.levels.includes(code)} />{catalog.label(code)}</label>)}
    </div></fieldset>
    <fieldset className="studio-fields"><legend>Qualifications</legend>
      {qualifications.map((item, index) => <div key={index} className="studio-rule">
        <label className="field"><span>Qualification</span><input value={item.title} required minLength={2} maxLength={120} onChange={(event) => setQualifications(qualifications.map((row, i) => i === index ? { ...row, title: event.target.value } : row))} /></label>
        <label className="field"><span>Institution</span><input value={item.institution ?? ''} maxLength={120} onChange={(event) => setQualifications(qualifications.map((row, i) => i === index ? { ...row, institution: event.target.value } : row))} /></label>
        <label className="field"><span>Year</span><input type="number" min={1950} max={2100} value={item.year ?? ''} onChange={(event) => setQualifications(qualifications.map((row, i) => i === index ? { ...row, year: event.target.value ? Number(event.target.value) : undefined } : row))} /></label>
        <button className="button secondary" type="button" onClick={() => setQualifications(qualifications.filter((_item, i) => i !== index))}>Remove</button>
      </div>)}
      <button className="button secondary" type="button" disabled={qualifications.length >= 10} onClick={() => setQualifications([...qualifications, { title: '' }])}>Add qualification</button>
    </fieldset>
    {save.error && <ErrorState error={save.error} />}
    {save.isSuccess && <p className="success-text" role="status">Teaching profile saved.</p>}
    <div><button className="button" disabled={save.isPending}>{profile ? 'Save profile' : 'Submit application'}</button></div>
  </form>;
}

function StudioHours({ profile }: { profile: StudioProfile }) {
  const [rules, setRules] = useState<Hours[]>(profile.availability.map(({ weekday, start, end }) => ({ weekday, start, end })));
  const hours = useStudioAction();
  const timeOff = useStudioAction();
  function change(index: number, patch: Partial<Hours>) { setRules(rules.map((row, i) => i === index ? { ...row, ...patch } : row)); }
  return <div className="two-column">
    <form className="card form-card" onSubmit={(event) => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      hours.mutate({ path: profilePath + '/availability', method: 'PUT', body: {
        rules, bufferMinutes: Number(fields.get('buffer')), maxSessionsPerDay: Number(fields.get('limit')),
      } });
    }}>
      <h2>Weekly availability (IST)</h2>
      {rules.map((rule, index) => <div className="studio-rule" key={index}>
        <label className="field"><span>Day</span><select value={rule.weekday} onChange={(event) => change(index, { weekday: Number(event.target.value) })}>{weekdays.map((day, value) => <option key={day} value={value}>{day}</option>)}</select></label>
        <label className="field"><span>Start</span><input required type="time" value={rule.start} onChange={(event) => change(index, { start: event.target.value })} /></label>
        <label className="field"><span>End</span><input required type="time" value={rule.end} onChange={(event) => change(index, { end: event.target.value })} /></label>
        <button type="button" className="button secondary" onClick={() => setRules(rules.filter((_row, i) => i !== index))}>Remove</button>
      </div>)}
      <div><button type="button" className="button secondary" disabled={rules.length >= 28} onClick={() => setRules([...rules, { weekday: 1, start: '16:00', end: '18:00' }])}>Add hours</button></div>
      <label className="field"><span>Buffer between sessions (minutes)</span><input required name="buffer" type="number" min={0} max={60} defaultValue={profile.bufferMinutes} /></label>
      <label className="field"><span>Maximum sessions per day</span><input required name="limit" type="number" min={1} max={12} defaultValue={profile.maxSessionsPerDay} /></label>
      {hours.error && <ErrorState error={hours.error} />}{hours.isSuccess && <p className="success-text">Hours saved.</p>}
      <div><button className="button" disabled={hours.isPending}>Save availability</button></div>
    </form>
    <form className="card form-card" onSubmit={(event) => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      timeOff.mutate({ path: profilePath + '/time-off', method: 'POST', body: { date: fields.get('date'), reason: String(fields.get('reason') ?? '').trim() || undefined } });
    }}>
      <h2>Time off</h2>
      <label className="field"><span>Date</span><input name="date" type="date" min={dayKey()} required /></label>
      <label className="field"><span>Reason (optional)</span><input name="reason" maxLength={120} /></label>
      <div><button className="button" disabled={timeOff.isPending}>Block date</button></div>
      {timeOff.error && <ErrorState error={timeOff.error} />}
      {profile.timeOff.map((row) => <div className="list-row" key={row.id}><div><strong>{row.date}</strong>{row.reason && <small>{row.reason}</small>}</div>
        <button className="button secondary push" type="button" disabled={timeOff.isPending}
          onClick={() => timeOff.mutate({ path: profilePath + '/time-off/' + segment(row.id), method: 'DELETE' })}>Remove</button>
      </div>)}
    </form>
  </div>;
}

function Prices({ profile }: { profile: StudioProfile }) {
  return <div className="two-column"><OfferingForm /><div className="stack">
    {!profile.offerings.length && <Empty title="No tutoring prices set" />}
    {profile.offerings.map((offering) => <OfferingForm key={offering.id} offering={offering} />)}
  </div></div>;
}

function OfferingForm({ offering }: { offering?: StudioProfile['offerings'][number] }) {
  const save = useStudioAction();
  return <form className="card form-card" onSubmit={(event) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const title = String(fields.get('title') ?? '').trim();
    const priceInPaise = Math.round(Number(fields.get('price')) * 100);
    save.mutate(offering
      ? { path: profilePath + '/offerings/' + segment(offering.id), method: 'PATCH', body: { title, priceInPaise, isActive: fields.has('active') } }
      : { path: profilePath + '/offerings', method: 'POST', body: {
        title, priceInPaise, subject: String(fields.get('subject') ?? '').trim() || undefined,
        durationMinutes: Number(fields.get('duration')), isTrial: fields.has('trial'),
      } });
  }}>
    <h2>{offering ? offering.title : 'New tutoring session type'}</h2>
    <label className="field"><span>Title</span><input required minLength={3} maxLength={80} name="title" defaultValue={offering?.title} /></label>
    {!offering && <>
      <label className="field"><span>Subject</span><input name="subject" maxLength={60} /></label>
      <label className="field"><span>Duration</span><select name="duration">{[30, 45, 60, 90].map((value) => <option key={value} value={value}>{value} minutes</option>)}</select></label>
      <label className="check-field"><input name="trial" type="checkbox" />Trial session</label>
    </>}
    <label className="field"><span>Price (₹)</span><input required type="number" name="price" step="0.01" min={0} max={10000} defaultValue={(offering?.priceInPaise ?? 0) / 100} /></label>
    {offering && <label className="check-field"><input type="checkbox" name="active" defaultChecked={offering.isActive} />Available to book</label>}
    {save.error && <ErrorState error={save.error} />}{save.isSuccess && <p className="success-text">Session type saved.</p>}
    <div><button className="button" disabled={save.isPending}>{offering ? 'Save price' : 'Add session type'}</button></div>
  </form>;
}

type StudioSession = LiveClass & { students: { bookingId: string; status: string; name: string }[] };
function StudioSchedule() {
  const [scope, setScope] = useState<'upcoming' | 'past'>('upcoming');
  const [page, setPage] = useState(1);
  const sessions = useResource<Page<StudioSession>>(withQuery(sessionsPath, { scope, page }));
  const save = useStudioAction();
  return <div className="two-column">
    <div>
      <FilterGroup items={[[ 'upcoming', 'Upcoming' ], [ 'past', 'Past' ]]} value={scope} label="Session history" onChange={(value) => { setScope(value); setPage(1); }} />
      <PendingState result={sessions} />
      {sessions.data?.items.length === 0 && <Empty title="No sessions in this view" />}
      {sessions.data?.items.map((row) => <HostSession key={row.id} row={row} />)}
      {sessions.data && <Pagination meta={sessions.data.meta} onPage={setPage} />}
    </div>
    <form className="card form-card" onSubmit={(event) => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      const text = (key: string) => String(fields.get(key) ?? '').trim();
      const starts = new Date(`${text('startsAt')}:00+05:30`);
      if (Number.isNaN(starts.getTime())) return;
      save.mutate({ path: sessionsPath, method: 'POST', body: {
        startsAt: starts.toISOString(), title: text('title'), kind: text('kind'), description: text('description') || undefined,
        subject: text('subject') || undefined, durationMinutes: Number(text('duration')), capacity: Number(text('capacity')),
        priceInPaise: Math.round(Number(text('price')) * 100),
      } });
    }}>
      <h2>Schedule a live class</h2>
      <label className="field"><span>Class type</span><select name="kind"><option value="GROUP">Group</option><option value="WEBINAR">Webinar</option></select></label>
      <label className="field"><span>Title</span><input name="title" required minLength={5} maxLength={120} /></label>
      <label className="field"><span>Subject</span><input name="subject" maxLength={60} /></label>
      <label className="field"><span>Description</span><textarea name="description" rows={2} maxLength={1500} /></label>
      <label className="field"><span>Start date and time (IST)</span><input type="datetime-local" name="startsAt" required /></label>
      <label className="field"><span>Duration (minutes)</span><input type="number" required name="duration" min={30} max={180} defaultValue={45} /></label>
      <label className="field"><span>Seats</span><input type="number" required name="capacity" min={2} max={500} defaultValue={10} /></label>
      <label className="field"><span>Price (₹)</span><input type="number" required name="price" min={0} max={10000} step="0.01" defaultValue={0} /></label>
      {save.error && <ErrorState error={save.error} />}{save.isSuccess && <p className="success-text">Class scheduled.</p>}
      <div><button className="button" disabled={save.isPending}>Schedule class</button></div>
    </form>
  </div>;
}

function HostSession({ row }: { row: StudioSession }) {
  const copy = useCopy();
  const { api } = useData();
  const cancel = useStudioAction();
  const join = useMutation({
    mutationFn: async () => {
      const result = await api.request<{ url: string }>(`/live-sessions/${segment(row.id)}/join`, { method: 'POST' });
      const url = secureUrl(result.url);
      if (!url) throw new Error('The classroom link is unavailable.');
      return url;
    },
  });
  return <section className="card block"><h2>{copy(row.title)}</h2>
    <p className="muted">{dateTime(row.startsAt)} · {titleCase(row.status ?? 'SCHEDULED')}</p>
    {row.students.length > 0 && <details><summary>{row.students.length} bookings</summary><ul className="clean-list">{row.students.map((student) => <li key={student.bookingId}>{student.name} · {titleCase(student.status)}</li>)}</ul></details>}
    {(join.error || cancel.error) && <ErrorState error={join.error ?? cancel.error} />}
    {row.status === 'SCHEDULED' && <div className="button-row">
      {join.data ? <a className="button" href={join.data} target="_blank" rel="noreferrer">Open classroom</a>
        : <button type="button" className="button secondary" disabled={join.isPending} onClick={() => join.mutate()}>Join as teacher</button>}
      <button type="button" className="button danger" disabled={cancel.isPending} onClick={() => {
        if (window.confirm('Cancel this session for all attendees?')) cancel.mutate({ method: 'POST', path: sessionsPath + '/' + segment(row.id) + '/cancel', body: {} });
      }}>Cancel session</button>
    </div>}
  </section>;
}
