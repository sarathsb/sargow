import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { apiConfigured, authenticate, type Tokens } from './api';
import { Brand, ErrorState, FilterGroup, PageHeading } from './ui';
import books from './assets/study-books.jpg';

const identifiers = [['email', 'Email'], ['phone', 'Phone']] as const;
type Identifier = typeof identifiers[number][0];

export function AuthPage({ mode, onSuccess }: {
  mode: 'login' | 'register'; onSuccess: (tokens: Tokens, mode: 'login' | 'register') => void;
}) {
  const [params] = useSearchParams();
  const [identifier, setIdentifier] = useState<Identifier>('email');
  const creating = mode === 'register';
  const auth = useMutation({
    mutationFn: (body: object) => authenticate(mode, body),
    onSuccess: (tokens) => onSuccess(tokens, mode),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const account = String(fields.get('identifier') ?? '').trim();
    const password = String(fields.get('password') ?? '');
    const displayName = String(fields.get('displayName') ?? '').trim();
    auth.mutate({ [identifier]: account, password, ...(creating && displayName ? { displayName } : {}) });
  }

  return <main className="auth-layout">
    <div className="auth-panel">
      <Brand />
      <form className="auth-form" onSubmit={submit}>
        <PageHeading title={creating ? 'Create a Sargow account' : 'Sign in to Sargow'} subtitle={creating
          ? 'Use this account to study on the web and in the Sargow app.'
          : 'Use the same account you use in the Sargow app.'} />
        {params.get('expired') === '1' && <p className="notice" role="status">Your session expired. Sign in to continue.</p>}
        {!apiConfigured && <p className="notice">Accounts are unavailable in this preview build. You can still explore the study space.</p>}
        <FilterGroup items={identifiers} value={identifier} label="Account identifier" onChange={(value: Identifier) => {
          setIdentifier(value);
          auth.reset();
        }} />
        {creating && <label className="field"><span>Display name</span><input name="displayName" autoComplete="nickname" maxLength={80} required /></label>}
        <label className="field" key={identifier}>
          <span>{identifier === 'email' ? 'Email address' : 'Phone number'}</span>
          <input name="identifier" type={identifier === 'email' ? 'email' : 'tel'} required autoComplete="username"
            placeholder={identifier === 'email' ? 'you@example.com' : '+91'} />
        </label>
        <label className="field"><span>Password</span>
          <input name="password" type="password" autoComplete={creating ? 'new-password' : 'current-password'} required minLength={creating ? 8 : undefined} />
          {creating && <small className="muted">Use at least 8 characters.</small>}
        </label>
        {auth.error && <ErrorState error={auth.error} />}
        <button className="button" type="submit" disabled={!apiConfigured || auth.isPending}>
          {auth.isPending ? 'Connecting…' : creating ? 'Create account' : 'Sign in'}
        </button>
        <p className="auth-switch">{creating ? 'Already have an account? ' : 'New to Sargow? '}
          <Link to={creating ? '/sign-in' : '/register'}>{creating ? 'Sign in' : 'Create an account'}</Link></p>
        <Link className="button secondary" to="/">Explore the preview</Link>
      </form>
    </div>
    <div className="auth-art">
      <img src={books} alt="" width="1672" height="941" />
      <h2>Where minds grow bright.</h2>
      <p>Pick up a lesson, make time to practise and see how far you’ve come.</p>
    </div>
  </main>;
}
