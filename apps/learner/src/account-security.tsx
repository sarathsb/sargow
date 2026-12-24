import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Laptop, ShieldCheck, Trash2 } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { segment } from './api';
import { AuthLayout, CodeField } from './auth';
import { dateLabel, dateTime, useData, useProfile, useResource } from './data';
import { Empty, ErrorState, IconTile, PageHeading, PendingState } from './ui';

type Session = { id: string; userAgent: string | null; current: boolean; lastUsedAt: string };

export function SignedInDevices({ onEndSession }: { onEndSession: () => void }) {
  const { api, preview } = useData();
  const location = useLocation();
  const devices = useResource<Session[]>('/auth/sessions', !preview);
  const queries = useQueryClient();
  const revoke = useMutation({
    mutationFn: (id: string | null) => id
      ? api.request(`/auth/sessions/${segment(id)}`, { method: 'DELETE' })
      : api.request('/auth/logout-all', { method: 'POST' }),
    onSuccess: (_, id) => id ? queries.invalidateQueries({ queryKey: ['/auth/sessions'] }) : onEndSession(),
  });
  return <>
    <PageHeading title="Signed-in devices" back={{ label: 'Settings', to: '/settings' }} />
    {preview ? <Empty icon={Laptop} title="Sign in to manage your devices"
      action={<Link className="button" to="/sign-in" state={{ next: location.pathname }}>Sign in</Link>} /> : <>
      <PendingState result={devices} />
      {revoke.error && <ErrorState error={revoke.error} />}
      {devices.data?.length === 0 && <Empty icon={Laptop} title="No active sessions" />}
      {Boolean(devices.data?.length) && <>
        <section className="card list" aria-label="Active sessions">{devices.data!.map((device) =>
          <div className="list-row" key={device.id}>
            <IconTile icon={Laptop} /><div><strong>{deviceName(device.userAgent)}</strong>
              <small>Last active {dateTime(device.lastUsedAt)}</small></div>
            {device.current ? <span className="tag push">This session</span>
              : <button type="button" className="button secondary push" disabled={revoke.isPending} onClick={() => {
                if (window.confirm(`Sign out of ${deviceName(device.userAgent)}?`)) revoke.mutate(device.id);
              }}>Sign out</button>}
          </div>)}</section>
        <button type="button" className="button danger" disabled={revoke.isPending} onClick={() => {
          if (window.confirm('Sign out of all devices, including this one?')) revoke.mutate(null);
        }}>Sign out of all devices</button>
      </>}
    </>}
  </>;
}

function deviceName(agent: string | null) {
  if (!agent) return 'Unknown device';
  if (/Dart/i.test(agent)) return 'Sargow app';
  return ([['Edg', 'Edge'], ['Chrome', 'Chrome'], ['Firefox', 'Firefox'], ['Safari', 'Safari']]
    .find(([name]) => agent.includes(name))?.[1]) ?? 'Browser or app';
}

export function DeleteAccount({ onScheduled }: { onScheduled: (date: string) => void }) {
  const { api, preview } = useData();
  const profile = useProfile();
  const [byCode, setByCode] = useState(false);
  const send = useMutation({
    mutationFn: () => api.request('/users/me/deletion/code', { method: 'POST' }),
    onSuccess: () => setByCode(true),
  });
  const schedule = useMutation({
    mutationFn: (proof: object) => api.request<{ deleteAfter: string }>('/users/me/deletion', {
      method: 'POST', body: proof, preserveSessionOnUnauthorized: true,
    }),
    onSuccess: ({ deleteAfter }) => onScheduled(deleteAfter),
  });
  const busy = send.isPending || schedule.isPending;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    if (window.confirm('Schedule deletion and sign out of all devices?')) {
      schedule.mutate(byCode ? { code: String(fields.get('code')).trim() } : { password: String(fields.get('password')) });
    }
  }
  return <>
    <PageHeading title="Delete account" back={{ label: 'Settings', to: '/settings' }} />
    {preview ? <Empty icon={Trash2} title="Sign in to manage account deletion"
      action={<Link className="button" to="/sign-in" state={{ next: '/delete-account' }}>Sign in</Link>} />
      : <form className="card form-card" onSubmit={submit}>
        <p>After 30 days, your contact details, study history, diary, and family links will be removed. Payment records are kept without your name. Auto-pay stops when you request deletion.</p>
        {byCode ? <><p className="notice" role="status">Check your email for a confirmation code.</p><CodeField /></>
          : <label className="field"><span>Password</span><input type="password" name="password" autoComplete="current-password" maxLength={128} required /></label>}
        {(schedule.error || send.error) && <ErrorState error={schedule.error ?? send.error} />}
        <div className="button-row">
          <button className="button danger" disabled={busy}>Schedule account deletion</button>
          {profile.data?.email && <button type="button" className="button secondary" disabled={busy}
            onClick={() => { schedule.reset(); send.mutate(); }}>{byCode ? 'Send code again' : 'Email me a code'}</button>}
          {byCode && <button type="button" className="button secondary" disabled={busy} onClick={() => {
            schedule.reset(); send.reset(); setByCode(false);
          }}>Use password</button>}
        </div>
      </form>}
  </>;
}

export function PendingDeletion({ date, keep, signOut }: { date: string; keep: () => Promise<void>; signOut: () => Promise<void> }) {
  const restore = useMutation({ mutationFn: keep });
  const leave = useMutation({ mutationFn: signOut });
  const busy = restore.isPending || leave.isPending;
  return <AuthLayout><section className="auth-form" aria-label="Scheduled deletion">
    <IconTile icon={ShieldCheck} />
    <PageHeading title="Your account is scheduled for deletion"
      subtitle={`It will be removed on ${dateLabel(date)}. You can keep it by cancelling the request.`} />
    {(restore.error || leave.error) && <ErrorState error={restore.error ?? leave.error} />}
    <div className="button-row">
      <button className="button" type="button" disabled={busy} onClick={() => restore.mutate()}>Keep my account</button>
      <button className="button secondary" type="button" disabled={busy} onClick={() => leave.mutate()}>Sign out</button>
    </div>
  </section></AuthLayout>;
}
