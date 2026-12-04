import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Card } from '@/components/ui/misc';
import { api } from '@/lib/api';

const post = (path: string, body: object) =>
  api(path, { method: 'POST', body: JSON.stringify(body) }, { skipOrgHeader: true });

export function ForgotPasswordPage() {
  const [step, setStep] = useState<'email' | 'code' | 'done'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (step === 'email') {
        await post('/auth/password/forgot', { email: email.trim() });
        setStep('code');
      } else {
        await post('/auth/password/reset', { email: email.trim(), code: code.trim(), password });
        setStep('done');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm">
        <h1 className="mb-6 text-center text-xl font-bold">Reset your password</h1>
        <Card className="p-6">
          {step === 'done' ? (
            <p className="text-sm">Password changed. Sign in with the new one.</p>
          ) : (
            <form className="grid gap-4" onSubmit={submit}>
              <div className="grid gap-1.5">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" required autoFocus disabled={step === 'code'} value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              {step === 'code' ? (
                <>
                  <p className="text-sm text-muted-foreground">If that email has an account, a code is on its way.</p>
                  <div className="grid gap-1.5">
                    <Label htmlFor="code">6-digit code</Label>
                    <Input id="code" inputMode="numeric" required pattern="\d{6}" maxLength={6} autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="password">New password</Label>
                    <Input id="password" type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
                  </div>
                </>
              ) : null}
              {error ? (
                <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-destructive">{error}</p>
              ) : null}
              <Button type="submit" disabled={busy} className="w-full">
                {step === 'email' ? 'Send code' : 'Set password'}
              </Button>
            </form>
          )}
        </Card>
        <p className="mt-4 text-center text-sm">
          <Link className="text-primary underline-offset-4 hover:underline" to="/login">Back to sign in</Link>
        </p>
      </div>
    </div>
  );
}
