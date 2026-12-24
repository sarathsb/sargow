import { useEffect, useState, type FormEvent } from 'react';
import { Bell, Moon } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useData, useResource } from './data';
import { useRoles } from './family-views';
import { Empty, ErrorState, PageHeading, PendingState } from './ui';

const categories = {
  GENERAL: 'General updates', ANNOUNCEMENT: 'Announcements', EXAM_REMINDER: 'Exam reminders',
  RESULT: 'Results', ATTENDANCE: 'Attendance', FEE_REMINDER: 'Fee reminders', LIVE_CLASS: 'Live classes',
};
type Category = keyof typeof categories;
interface PushPreferences {
  mutedPushKinds?: Category[];
  quietFromHour?: number | null;
  quietUntilHour?: number | null;
  weeklyEmailOptOut?: boolean;
}
export const notificationInbox = '/users/me/notifications';
const prefs = '/users/me/preferences';

export function useNotificationUpdates() {
  const { api, preview } = useData();
  const queries = useQueryClient();
  useEffect(() => {
    if (!preview) return api.watchNotifications?.(() => {
      void queries.invalidateQueries({ queryKey: [notificationInbox] });
      void queries.invalidateQueries({ queryKey: [`${notificationInbox}/unread-count`] });
    });
  }, [api, preview, queries]);
}

export function NotificationPreferences() {
  const { preview } = useData();
  const result = useResource<PushPreferences>(prefs, !preview);
  return <>
    <PageHeading title="Notification preferences" subtitle="Choose which notifications can be sent to your phone. All updates still appear in your inbox."
      back={{ label: 'Notifications', to: '/notifications' }} />
    {preview ? <Empty icon={Bell} title="Sign in to set notification preferences" action={<Link className="button" to="/sign-in">Sign in</Link>} /> : <>
      <PendingState result={result} />
      {result.data && <PushSettings preferences={result.data} />}
    </>}
  </>;
}

function PushSettings({ preferences }: { preferences: PushPreferences }) {
  const { api } = useData();
  const queries = useQueryClient();
  const isParent = Boolean(useRoles().data?.parentOf.length);
  const [quiet, setQuiet] = useState(preferences.quietFromHour != null && preferences.quietUntilHour != null && preferences.quietFromHour !== preferences.quietUntilHour);
  const [quietError, setQuietError] = useState('');
  const save = useMutation({
    mutationFn: (body: PushPreferences) => api.request(prefs, { method: 'PATCH', body }),
    onSuccess: () => Promise.all([prefs, '/users/me'].map((key) => queries.invalidateQueries({ queryKey: [key] }))),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const from = quiet ? Number(fields.get('quietFromHour')) : null;
    const until = quiet ? Number(fields.get('quietUntilHour')) : null;
    if (quiet && from === until) {
      setQuietError('Choose different start and end hours.');
      return;
    }
    setQuietError('');
    save.mutate({
      mutedPushKinds: (Object.keys(categories) as Category[]).filter((key) => !fields.has(key)),
      quietFromHour: from,
      quietUntilHour: until,
      ...(isParent ? { weeklyEmailOptOut: !fields.has('weeklyEmail') } : {}),
    });
  }

  return <form className="card form-card" onSubmit={submit} onChange={() => { setQuietError(''); save.reset(); }}>
    <fieldset className="plan-fields">
      <legend>Push categories</legend>
      <div className="plan-input-grid">{Object.entries(categories).map(([key, label]) => <label className="check-field" key={key}>
        <input type="checkbox" name={key} defaultChecked={!preferences.mutedPushKinds?.includes(key as Category)} />{label}
      </label>)}</div>
      <p className="muted">Security notices stay enabled.</p>
    </fieldset>
    <fieldset className="plan-fields">
      <legend>Quiet hours</legend>
      <label className="check-field"><Moon size={17} aria-hidden /><input type="checkbox" checked={quiet} onChange={(event) => setQuiet(event.currentTarget.checked)} />Mute pushes during quiet hours</label>
      {quiet && <div className="plan-input-grid">
        <HourSelect name="quietFromHour" label="From (IST)" hour={preferences.quietFromHour ?? 22} />
        <HourSelect name="quietUntilHour" label="Until (IST)" hour={preferences.quietUntilHour ?? 7} />
      </div>}
      {quietError && <p className="field-error" role="alert">{quietError}</p>}
    </fieldset>
    {isParent && <fieldset className="plan-fields">
      <legend>Email</legend>
      <label className="check-field"><input type="checkbox" name="weeklyEmail" defaultChecked={!preferences.weeklyEmailOptOut} />Send me my child’s Sunday report by email</label>
    </fieldset>}
    {save.error && <ErrorState error={save.error} />}
    {save.isSuccess && <p className="success-text" role="status">Notification preferences saved.</p>}
    <div><button className="button" type="submit" disabled={save.isPending}>Save preferences</button></div>
  </form>;
}

function HourSelect({ name, label, hour }: { name: string; label: string; hour: number }) {
  return <label className="field"><span>{label}</span><select name={name} defaultValue={hour}>
    {Array.from({ length: 24 }, (_, value) => <option key={value} value={value}>{String(value).padStart(2, '0')}:00</option>)}
  </select></label>;
}
