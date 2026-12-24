import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { apiConfigured, authenticate, publicRequest, type Tokens } from './api';
import { Brand, ErrorState, FilterGroup, PageHeading } from './ui';
import books from './assets/study-books.jpg';
import { GoogleSignIn } from './google-sign-in';

const identifiers = [['email', 'Email'], ['phone', 'Phone']] as const;
type Identifier = typeof identifiers[number][0];

export function AuthPage({ mode, onSuccess }: {
  mode: 'login' | 'register'; onSuccess: (tokens: Tokens) => void;
}) {
  const [params] = useSearchParams();
  const { state } = useLocation();
  const [identifier, setIdentifier] = useState<Identifier>('email');
  const creating = mode === 'register';
  const auth = useMutation({
    mutationFn: ({ body, provider }: { body: object; provider?: 'google' }) => authenticate(provider ?? mode, body),
    onSuccess,
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const account = String(fields.get('identifier') ?? '').trim();
    const password = String(fields.get('password') ?? '');
    const displayName = String(fields.get('displayName') ?? '').trim();
    auth.mutate({ body: { [identifier]: account, password, ...(creating && displayName ? { displayName } : {}) } });
  }

  return <AuthLayout>
      <form className="auth-form" onSubmit={submit}>
        <PageHeading title={creating ? 'Create a Sargow account' : 'Sign in to Sargow'} subtitle={creating
          ? 'Use this account to study on the web and in the Sargow app.'
          : 'Use the same account you use in the Sargow app.'} />
        {params.get('expired') === '1' && <p className="notice" role="status">Your session expired. Sign in to continue.</p>}
        {params.get('reset') === '1' && <p className="notice" role="status">Password changed. Sign in with your new password.</p>}
        {params.get('deleteAfter') && <p className="notice" role="status">
          Account deletion is scheduled for {params.get('deleteAfter')}. Sign in before that date to cancel it.
        </p>}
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
        {!creating && <div className="button-row">
          <Link to="/email-sign-in" state={state}>Sign in with an email code</Link>
          <Link to="/forgot-password" state={state}>Forgot password?</Link>
        </div>}
        {apiConfigured && <GoogleSignIn disabled={auth.isPending} onToken={(idToken) => auth.mutate({ provider: 'google', body: { idToken } })} />}
        <p className="auth-switch">{creating ? 'Already have an account? ' : 'New to Sargow? '}
          <Link state={state} to={creating ? '/sign-in' : '/register'}>{creating ? 'Sign in' : 'Create an account'}</Link></p>
        <div className="button-row">
          <Link className="button secondary" to="/">Explore the preview</Link>
          {apiConfigured && <Link className="button secondary" to="/try">Try a daily quiz</Link>}
        </div>
      </form>
  </AuthLayout>;
}

export function EmailCodePage({ reset, onSuccess }: { reset: boolean; onSuccess: (tokens: Tokens) => void }) {
  const { state } = useLocation();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const send = useMutation({
    mutationFn: (address: string) => publicRequest(reset ? '/auth/password/forgot' : '/auth/otp/request', {
      method: 'POST', body: reset ? { email: address } : { target: address, channel: 'email' },
    }),
    onSuccess: (_, address) => { setEmail(address); setSent(true); },
  });
  const verify = useMutation({
    mutationFn: ({ code, password }: { code: string; password: string }): Promise<Tokens | { reset: boolean }> => reset
      ? publicRequest<{ reset: boolean }>('/auth/password/reset', { method: 'POST', body: { email, code, password } })
      : authenticate('otp/verify', { target: email, code }),
    onSuccess: (result) => { if (!reset && 'accessToken' in result) onSuccess(result); },
  });
  const busy = send.isPending || verify.isPending;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    if (sent) verify.mutate({ code: String(fields.get('code')).trim(), password: String(fields.get('password') ?? '') });
    else send.mutate(String(fields.get('email')).trim());
  }
  return <AuthLayout>
    <form key={sent ? 'verify' : 'request'} className="auth-form" onSubmit={submit}>
      <PageHeading title={reset ? 'Reset your password' : 'Sign in with an email code'} />
      {!apiConfigured && <p className="notice">Accounts are unavailable in this preview build.</p>}
      {sent ? <>
        <p className="notice" role="status">{reset
          ? `If ${email} belongs to an active account, a reset code was sent.`
          : `Enter the six-digit code sent to ${email}.`}</p>
        {!verify.isSuccess && <>
          <CodeField />
          {reset && <label className="field"><span>New password</span><input name="password" required type="password"
            minLength={8} maxLength={128} autoComplete="new-password" /></label>}
        </>}
      </> : <label className="field"><span>Email address</span><input name="email" type="email" autoComplete="email" required defaultValue={email} /></label>}
      {(send.error || verify.error) && <ErrorState error={verify.error ?? send.error} />}
      {reset && verify.isSuccess
        ? <Link className="button" to="/sign-in?reset=1" state={state}>Continue to sign in</Link>
        : <button className="button" type="submit" disabled={!apiConfigured || busy}>
          {sent ? reset ? 'Change password' : 'Verify and sign in' : 'Send email code'}
        </button>}
      {sent && !verify.isSuccess && <div className="button-row">
        <button className="button secondary" type="button" disabled={busy} onClick={() => { verify.reset(); send.mutate(email); }}>Send again</button>
        <button className="button secondary" type="button" disabled={busy} onClick={() => { send.reset(); verify.reset(); setSent(false); }}>Change email</button>
      </div>}
      <Link to="/sign-in" state={state}>Back to sign in</Link>
    </form>
  </AuthLayout>;
}

export function CodeField() {
  return <label className="field"><span>Six-digit code</span>
    <input name="code" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} />
  </label>;
}

export function AuthLayout({ children }: { children: ReactNode }) {
  return <main className="auth-layout">
    <div className="auth-panel">
      <Brand />
      {children}
    </div>
    <div className="auth-art">
      <img src={books} alt="" width="1672" height="941" />
      <h2>Where minds grow bright.</h2>
      <p>Pick up a lesson, make time to practise and see how far you’ve come.</p>
    </div>
  </main>;
}
