import { useState, type FormEvent } from 'react';
import { Download, ShieldCheck, UsersRound } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ApiError, segment } from './api';
import { dateLabel, dateTime, useData, useResource } from './data';
import type { StudyLog, Today } from './types';
import { ChildStudyPlan } from './study-plan';
import { Empty, ErrorState, IconTile, PageHeading, PendingState, SectionHeading, titleCase } from './ui';

type Child = { studentUserId: string; displayName: string | null; className: string | null };
export type Roles = {
  student: boolean; managed?: boolean; limited: boolean; needsBirthYear: boolean; parentOf: Child[];
  pendingConfirmations: { linkId: string; studentDisplayName: string | null }[];
  teacherIn: { orgId: string; orgName: string; batches: { id: string; name: string }[] }[];
};

export function useRoles() {
  const { preview } = useData();
  return useResource<Roles>('/me/roles', !preview);
}

export function FamilyWelcome() {
  const { preview } = useData();
  const roles = useRoles();
  if (preview || !roles.data || roles.data.student) return null;
  if (roles.data.parentOf.length || roles.data.pendingConfirmations.length) return <Navigate to="/parent" replace />;
  if (roles.data.teacherIn.length) return <Navigate to="/teach-today" replace />;
  return null;
}

export function Parent() {
  const { childId } = useParams();
  const { preview } = useData();
  const roles = useRoles();
  const active = roles.data?.parentOf.find((child) => child.studentUserId === childId) ?? (!childId ? roles.data?.parentOf[0] : undefined);
  return <>
    <PageHeading title="Parent overview" subtitle="See study activity and tasks for your linked learners."
      action={<Link className="button secondary" to="/family">Manage family links</Link>} />
    {preview ? <Empty icon={UsersRound} title="Sign in to see your family" action={<Link className="button" to="/sign-in">Sign in</Link>} /> : <>
      <PendingState result={roles} />
      {Boolean(roles.data?.pendingConfirmations.length) && <p className="notice">You have links awaiting confirmation. <Link to="/family">Review family links</Link></p>}
      {roles.data && !active && <Empty icon={UsersRound} title={childId ? 'This learner link is unavailable' : 'No active learner links'} action={<Link className="button secondary" to={childId ? '/parent' : '/family'}>{childId ? 'Back to parent overview' : 'Manage family links'}</Link>} />}
      {active && <>
        {roles.data && roles.data.parentOf.length > 1 && <nav aria-label="Linked learners" className="child-picker button-row">
          {roles.data.parentOf.map((child) => <Link key={child.studentUserId} className={`button ${child.studentUserId === active.studentUserId ? '' : 'secondary'}`}
            to={`/parent/child/${segment(child.studentUserId)}`}>{child.displayName || 'Learner'}</Link>)}
        </nav>}
        <ChildActivity child={active} key={active.studentUserId} />
        <ChildStudyPlan childId={active.studentUserId} />
      </>}
    </>}
  </>;
}

type ChildToday = Today & { weakTopics: { id: string; name: string }[] };
function ChildActivity({ child }: { child: Child }) {
  const base = `/family/children/${segment(child.studentUserId)}`;
  const today = useResource<ChildToday>(`${base}/today`);
  const week = useResource<StudyLog[]>(`${base}/week`);
  return <>
    <SectionHeading title={child.displayName || 'Learner'} action={<Link className="button secondary" to={`/parent/privacy/${segment(child.studentUserId)}`}>
      <ShieldCheck size={16} />Privacy dashboard</Link>} />
    {child.className && <p className="muted">{child.className}</p>}
    <div className="two-column">
      <section className="card block">
        <h2>Today</h2><PendingState result={today} />
        {today.data && <><div className="button-row">
          <span className="tag">{today.data.log.activeMinutes} min studied</span>
          <span className="tag">{today.data.tasks.filter((task) => task.status === 'DONE' && task.kind !== 'SUGGESTED').length}/{today.data.tasks.filter((task) => task.kind !== 'SUGGESTED').length} tasks done</span>
          <span className="tag">{today.data.streak} day streak</span>
        </div>
        {today.data.tasks.length ? <ul className="clean-list">{today.data.tasks.map((task) => (
          <li key={`${task.kind}:${task.id}`}><strong>{task.title}</strong> <span className="tag">{titleCase(task.status)}</span>
            {task.dueAt && <small className="muted">{dateTime(task.dueAt)}</small>}</li>
        ))}</ul> : <p className="muted">No tasks today.</p>}
        {today.data.weakTopics.length > 0 && <p>Topics to revisit · {today.data.weakTopics.map((topic) => topic.name).join(', ')}</p>}
        </>}
      </section>
      <section className="card block">
        <h2>Last seven days</h2><PendingState result={week} />
        {week.data && <div className="week-strip">{week.data.map((day) => <div key={day.date}>
          <small>{dateLabel(`${day.date}T00:00:00+05:30`, { weekday: 'short' })}</small><strong>{day.activeMinutes}</strong><small>min</small>
        </div>)}</div>}
      </section>
    </div>
  </>;
}

interface PrivacyView {
  child: { displayName: string | null };
  consent: { givenAt: string | null; version: string | null; onRecord: boolean };
  holds: { attempts: number; dailyLogs: number; topicProgress: number; plannerItems: number; bookmarks: number; studyPartner: boolean; studyPromise: boolean; diaryPages: number };
}
const privacyLabels: Record<keyof PrivacyView['holds'], string> = {
  attempts: 'Practice attempts', dailyLogs: 'Daily logs', topicProgress: 'Topic progress records', plannerItems: 'Planner items',
  bookmarks: 'Bookmarks', studyPartner: 'Study partner', studyPromise: 'Study Promise', diaryPages: 'Private diary pages',
};

export function ParentPrivacy() {
  const { childId = '' } = useParams();
  const { api, preview } = useData();
  const roles = useRoles();
  const permitted = Boolean(roles.data?.parentOf.some((child) => child.studentUserId === childId));
  const base = `/family/children/${segment(childId)}`;
  const summary = useResource<PrivacyView>(`${base}/privacy`, permitted);
  const queries = useQueryClient();
  const [erasing, setErasing] = useState(false);
  const [confirm, setConfirm] = useState('');
  const exportData = useMutation({
    mutationFn: async () => {
      const data = await api.request<unknown>(`${base}/export`);
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'sargow-learning-data.json';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  });
  const erase = useMutation({
    mutationFn: () => api.request(`${base}/data`, { method: 'DELETE', body: { confirm } }),
    onSuccess: async () => {
      setErasing(false);
      setConfirm('');
      await Promise.all(['privacy', 'today', 'week'].map((path) => queries.invalidateQueries({ queryKey: [`${base}/${path}`] })));
    },
  });
  return <>
    <PageHeading title="Privacy dashboard" subtitle={summary.data?.child.displayName ?? undefined} back={{ label: 'Parent overview', to: `/parent/child/${segment(childId)}` }} />
    {!preview && <PendingState result={roles} />}
    {permitted && <PendingState result={summary} />}
    {(preview || (roles.data && !permitted)) && <Empty title="This learner’s privacy dashboard is unavailable" />}
    {summary.data && permitted && <>
      <section className="card block">
        <IconTile icon={ShieldCheck} tone="teal" /><h2>Learning data on record</h2>
        <p className="muted">{summary.data.consent.givenAt ? `Consent given ${dateTime(summary.data.consent.givenAt)}.` : 'No consent date for this link.'}
          {summary.data.consent.version && ` Version ${summary.data.consent.version}.`}</p>
        <dl className="privacy-counts">{Object.entries(summary.data.holds).map(([key, value]) => (
          <div key={key}><dt>{privacyLabels[key as keyof typeof privacyLabels] ?? titleCase(key)}</dt><dd>{typeof value === 'boolean' ? value ? 'Set' : 'None' : value}</dd></div>
        ))}</dl>
        <p className="muted">Your child’s diary contents are private. Only the page count is shown here.</p>
        <div><button type="button" className="button secondary" onClick={() => exportData.mutate()} disabled={exportData.isPending}><Download size={16} />Download learning data</button></div>
        {exportData.error && <ErrorState error={exportData.error} />}
      </section>
      <section className="card block">
        <h2>Erase learning data</h2><p>Erasing is permanent. This includes your child’s study history, partner, promise and private diary.</p>
        {erase.isSuccess && <p className="success-text" role="status">Learning data erased.</p>}
        {erasing ? <form className="stack" onSubmit={(event) => { event.preventDefault(); if (confirm === 'DELETE' && !erase.isPending) erase.mutate(); }}>
          <label className="field filter-field"><span>Type DELETE to confirm</span><input value={confirm} required autoComplete="off" onChange={(event) => setConfirm(event.target.value)} /></label>
          {erase.error && <ErrorState error={erase.error} />}
          <div className="button-row"><button className="button danger" disabled={confirm !== 'DELETE' || erase.isPending}>{erase.isPending ? 'Erasing…' : 'Permanently erase data'}</button>
            <button className="button secondary" type="button" disabled={erase.isPending} onClick={() => { setErasing(false); setConfirm(''); }}>Cancel</button></div>
        </form> : <div><button className="button danger" type="button" onClick={() => { erase.reset(); setErasing(true); }}>Erase learning data</button></div>}
      </section>
    </>}
  </>;
}

// The mobile app records this version with the same draft consent text.
export const consentVersion = '2026-11-draft';
export const familyConsentText = '[Placeholder text] As parent or guardian I allow my child to use Sargow, and I understand that I can see my child’s learning progress and can remove this link at any time.';
export function FamilyConsent({ linkId, code: inviteCode }: { linkId?: string; code?: string }) {
  const { api } = useData();
  const queries = useQueryClient();
  const [code, setCode] = useState(inviteCode ?? '');
  const [agreed, setAgreed] = useState(false);
  const [matched, setMatched] = useState<{ code: string; name: string | null; className: string | null } | null>(null);
  const lookup = useMutation({
    mutationFn: async (value: string) => {
      const result = await api.request<{ childDisplayName: string | null; className: string | null }>(`/family/invites/${segment(value)}/preview`, { method: 'POST' });
      return { code: value, name: result.childDisplayName, className: result.className };
    },
    onSuccess: setMatched,
  });
  const save = useMutation({
    mutationFn: (path: string) => api.request(path, { method: 'POST', body: { consentVersion } }),
    onSuccess: () => Promise.all(['/me/roles', '/family/links'].map((key) => queries.invalidateQueries({ queryKey: [key] }))),
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (linkId && agreed) save.mutate(`/family/links/${segment(linkId)}/confirm`);
    else if (matched && agreed) save.mutate(`/family/invites/${segment(matched.code)}/accept`);
    else if (!matched && !linkId && code.trim()) lookup.mutate(code.trim().toUpperCase().replace(/\s|-/g, ''));
  }
  if (save.isSuccess) return <p className="notice" role="status">Family link confirmed. <Link to="/parent">Open parent overview</Link></p>;
  return <form className="card form-card" onSubmit={submit}>
    <h2>{linkId ? 'Confirm a pending family link' : 'Join a learner’s family'}</h2>
    {!linkId && !matched && <label className="field"><span>Invite code</span><input value={code} required maxLength={32} onChange={(event) => { setCode(event.target.value); lookup.reset(); }} autoComplete="off" /></label>}
    {matched && <p><strong>{matched.name || 'Learner'}</strong>{matched.className && ` · ${matched.className}`}</p>}
    {(linkId || matched) && <>
      <p className="muted">{familyConsentText}</p>
      <label className="check-field"><input type="checkbox" required checked={agreed} onChange={(event) => setAgreed(event.target.checked)} />
        I am this child’s parent or guardian and I agree to these terms.</label>
    </>}
    {(lookup.error || save.error) && <ErrorState error={lookup.error ?? save.error} />}
    {save.error instanceof ApiError && save.error.code === 'PARENT_MUST_BE_ADULT' && <Link to="/settings">Open birth year settings</Link>}
    <div className="button-row">
      <button className="button" disabled={lookup.isPending || save.isPending || Boolean((linkId || matched) && !agreed)}>{linkId || matched ? 'Confirm consent' : 'Find invite'}</button>
      {matched && <button className="button secondary" type="button" disabled={save.isPending} onClick={() => { setMatched(null); setAgreed(false); save.reset(); }}>Use a different code</button>}
    </div>
  </form>;
}

export function JoinFamily() {
  const { code = '' } = useParams();
  const { preview } = useData();
  return <><PageHeading title="Family invitation" />
    {preview ? <Empty title="Sign in to review this invitation" action={<Link className="button" to="/sign-in" state={{ next: `/join/${segment(code)}` }}>Sign in</Link>} />
      : <FamilyConsent code={code} key={code} />}
  </>;
}
