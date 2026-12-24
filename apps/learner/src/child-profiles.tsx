import { useState, type FormEvent, type ReactNode } from 'react';
import { Baby, KeyRound, LogOut, Plus, Trash2 } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ApiError, segment, type Tokens } from './api';
import { Avatar } from './avatar';
import { useData, useResource } from './data';
import { consentVersion, familyConsentText, useRoles } from './family-views';
import { Empty, ErrorState, IconTile, PageHeading, PendingState, SectionHeading, SignInPrompt } from './ui';

const maxChildren = 5;
const childAges = { youngest: 2, oldest: 10 };
interface Child { id: string; name: string; birthYear: number | null; avatar?: string | null }
interface PinStatus { set: boolean; lockedMinutes: number }
type SwitchProfile = (tokens: Tokens) => void;

function sessionOf({ accessToken, refreshToken }: Tokens): Tokens {
  return { accessToken, refreshToken };
}

/** Family, account and teaching pages stay with the parent while a child's profile is open. */
export function ParentOnly({ children }: { children: ReactNode }) {
  const roles = useRoles();
  if (!roles.data?.managed) return children;
  return <Empty icon={KeyRound} title="This page is for your parent" detail="Go back to the parent’s profile to open it."
    action={<Link className="button" to="/back-to-parent">Back to parent</Link>} />;
}

export function ChildProfiles({ onSwitch }: { onSwitch: SwitchProfile }) {
  const { api, preview } = useData();
  const queries = useQueryClient();
  const children = useResource<Child[]>('/family/managed-children', !preview);
  const pin = useResource<PinStatus>('/family/pin', !preview);
  const [editingPin, setEditingPin] = useState(false);
  const [adding, setAdding] = useState(false);
  const enter = useMutation({
    mutationFn: (id: string) => api.request<Tokens>(`/family/managed-children/${segment(id)}/switch`, { method: 'POST' }),
    onSuccess: (tokens) => onSwitch(sessionOf(tokens)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.request(`/family/managed-children/${segment(id)}`, { method: 'DELETE' }),
    onSuccess: () => Promise.all(['/family/managed-children', '/me/roles', '/family/links'].map((key) => queries.invalidateQueries({ queryKey: [key] }))),
  });
  const busy = enter.isPending || remove.isPending;
  const needsPin = pin.data?.set === false;

  return <>
    <PageHeading title="Child profiles" back={{ to: '/family', label: 'Family' }}
      subtitle={`For children aged ${childAges.youngest} to ${childAges.oldest}. They study without an account of their own, and only you can open their profile.`} />
    {preview ? <SignInPrompt icon={Baby} title="Sign in to add a child’s profile" /> : <>
      <PendingState result={pin} />
      {pin.data && <section className="card block">
        <div className="section-heading"><h2>Parent PIN</h2>
          {!editingPin && <button className="button secondary" type="button" onClick={() => setEditingPin(true)}>{needsPin ? 'Set PIN' : 'Change PIN'}</button>}</div>
        <p className="muted">{needsPin ? 'Set a PIN before you open a child’s profile. You need it to come back to your own.' : 'You need this PIN to leave a child’s profile.'}</p>
        {pin.data.lockedMinutes > 0 && <p className="notice">Too many wrong PINs. Try again in {pin.data.lockedMinutes} minutes.</p>}
        {editingPin && <PinForm changing={pin.data.set} close={() => setEditingPin(false)} />}
      </section>}
      <SectionHeading title="Children" action={!adding && children.data && children.data.length < maxChildren
        && <button className="button" type="button" onClick={() => setAdding(true)}><Plus size={16} />Add a child</button>} />
      {adding && <AddChild close={() => setAdding(false)} />}
      <PendingState result={children} />
      {(enter.error || remove.error) && <ErrorState error={enter.error ?? remove.error} />}
      {children.data && (children.data.length ? <div className="card list">{children.data.map((child) => (
        <div className="list-row" key={child.id}>
          <Avatar id={child.avatar} fallback={Array.from(child.name)[0]?.toUpperCase()} />
          <div><strong>{child.name}</strong>{child.birthYear && <small>Born in {child.birthYear}</small>}</div>
          <div className="button-row push">
            <button className="button" type="button" disabled={busy || !pin.data?.set} onClick={() => {
              if (window.confirm(`Open ${child.name}’s profile? You will need your PIN to come back to your own.`)) enter.mutate(child.id);
            }}>Open</button>
            <button className="icon-button" type="button" aria-label={`Remove ${child.name}’s profile`} disabled={busy} onClick={() => {
              if (window.confirm(`Remove ${child.name}’s profile? Everything saved in it, such as progress and scores, is erased. This cannot be undone.`)) remove.mutate(child.id);
            }}><Trash2 size={17} /></button>
          </div>
        </div>
      ))}</div> : !adding && <Empty icon={Baby} title="No child profiles yet" detail="Older children sign up themselves and link to you from Family." />)}
      {children.data && children.data.length >= maxChildren && <p className="muted">You can add up to {maxChildren} child profiles.</p>}
    </>}
  </>;
}

function PinInput({ name, label, autoComplete = 'off' }: { name: string; label: string; autoComplete?: string }) {
  return <label className="field"><span>{label}</span>
    <input name={name} type="password" inputMode="numeric" required pattern="[0-9]{4,6}" minLength={4} maxLength={6} title="4 to 6 digits" autoComplete={autoComplete} />
  </label>;
}

function PinForm({ changing, close }: { changing: boolean; close: () => void }) {
  const { api } = useData();
  const queries = useQueryClient();
  const [forgot, setForgot] = useState(false);
  const [mismatch, setMismatch] = useState(false);
  const save = useMutation({
    mutationFn: (body: object) => api.request('/family/pin', { method: 'PUT', body, preserveSessionOnUnauthorized: true }),
    onSuccess: async () => { await queries.invalidateQueries({ queryKey: ['/family/pin'] }); close(); },
    onError: () => queries.invalidateQueries({ queryKey: ['/family/pin'] }),
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const pin = String(fields.get('pin'));
    if (pin !== fields.get('repeat')) { setMismatch(true); return; }
    save.mutate({ pin, ...(changing ? forgot ? { password: String(fields.get('password')) } : { currentPin: String(fields.get('currentPin')) } : {}) });
  }
  return <form className="stack filter-field" onSubmit={submit} onChange={() => { setMismatch(false); save.reset(); }}>
    {changing && (forgot
      ? <label className="field"><span>Your account password</span><input name="password" type="password" required maxLength={200} autoComplete="current-password" /></label>
      : <PinInput name="currentPin" label="Current PIN" />)}
    {changing && <div><button type="button" className="button secondary compact" onClick={() => { setForgot(!forgot); save.reset(); }}>
      {forgot ? 'Use my current PIN' : 'Forgot the PIN? Use my password'}</button></div>}
    <PinInput name="pin" label="New PIN" autoComplete="new-password" />
    <PinInput name="repeat" label="Repeat the PIN" autoComplete="new-password" />
    {mismatch && <p className="field-error" role="alert">The two PINs do not match.</p>}
    {save.error && <ErrorState error={save.error} />}
    <div className="button-row"><button className="button" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save PIN'}</button>
      <button className="button secondary" type="button" disabled={save.isPending} onClick={close}>Cancel</button></div>
  </form>;
}

function AddChild({ close }: { close: () => void }) {
  const { api } = useData();
  const queries = useQueryClient();
  const year = new Date().getFullYear();
  const create = useMutation({
    mutationFn: (body: object) => api.request('/family/managed-children', { method: 'POST', body }),
    onSuccess: async () => {
      await Promise.all(['/family/managed-children', '/me/roles', '/family/links'].map((key) => queries.invalidateQueries({ queryKey: [key] })));
      close();
    },
  });
  return <form className="card form-card" onSubmit={(event) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const name = String(fields.get('name')).trim();
    if (name && !create.isPending) create.mutate({ name, birthYear: Number(fields.get('birthYear')), consentVersion });
  }}>
    <h2>Add a child</h2>
    <label className="field"><span>First name</span><input name="name" required maxLength={30} autoComplete="off" /></label>
    <label className="field"><span>Year of birth</span><select name="birthYear" required defaultValue="">
      <option value="">Choose a year</option>
      {Array.from({ length: childAges.oldest - childAges.youngest + 1 }, (_, index) => year - childAges.youngest - index).map((value) => <option key={value}>{value}</option>)}
    </select></label>
    <p className="muted">{familyConsentText}</p>
    <label className="check-field"><input type="checkbox" required />I am this child’s parent or guardian and I agree to these terms.</label>
    {create.error && <ErrorState error={create.error} />}
    {create.error instanceof ApiError && create.error.code === 'PARENT_MUST_BE_ADULT' && <Link to="/settings">Open birth year settings</Link>}
    <div className="button-row"><button className="button" disabled={create.isPending}>{create.isPending ? 'Creating…' : 'Create profile'}</button>
      <button className="button secondary" type="button" disabled={create.isPending} onClick={close}>Cancel</button></div>
  </form>;
}

export function BackToParent({ onSwitch }: { onSwitch: SwitchProfile }) {
  const { api, preview } = useData();
  const roles = useRoles();
  const leave = useMutation({
    mutationFn: (pin: string) => api.request<Tokens>('/family/managed/leave', { method: 'POST', body: { pin }, preserveSessionOnUnauthorized: true }),
    onSuccess: (tokens) => onSwitch(sessionOf(tokens)),
  });
  return <>
    <PageHeading title="Back to parent" />
    {!preview && <PendingState result={roles} />}
    {(preview || roles.data) && (roles.data?.managed ? <form className="card form-card filter-field" onSubmit={(event) => {
      event.preventDefault();
      if (!leave.isPending) leave.mutate(String(new FormData(event.currentTarget).get('pin')));
    }}>
      <IconTile icon={LogOut} />
      <p>Parents, enter your PIN to go back to your own profile.</p>
      <PinInput name="pin" label="Parent PIN" />
      {leave.error && <ErrorState error={leave.error} />}
      <div><button className="button" disabled={leave.isPending}>{leave.isPending ? 'Checking…' : 'Continue'}</button></div>
    </form> : <Empty icon={KeyRound} title="No child profile is open" action={<Link className="button secondary" to="/">Back to overview</Link>} />)}
  </>;
}
