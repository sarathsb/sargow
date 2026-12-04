import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/overlays';
import { api, setReauthPrompt } from '@/lib/api';

/** Asks for the password when the API wants it again (refunds, roles, exports). */
export function ReauthDialog() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const waiting = useRef<Array<(token: string | null) => void>>([]);

  useEffect(() => {
    setReauthPrompt(
      () =>
        new Promise((resolve) => {
          waiting.current.push(resolve);
          setOpen(true);
        }),
    );
    return () => setReauthPrompt(async () => null);
  }, []);

  function finish(token: string | null) {
    waiting.current.splice(0).forEach((resolve) => resolve(token));
    setOpen(false);
    setPassword('');
    setError('');
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await api<{ reauthToken: string }>('/auth/reauth', { method: 'POST', body: JSON.stringify({ password }) });
      finish(res.reauthToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not check the password');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : finish(null))}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Confirm it is you</DialogTitle>
          <DialogDescription>Enter your password to continue.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="reauth-password">Password</Label>
            <Input
              id="reauth-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
              required
            />
          </div>
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          <Button type="submit" disabled={busy || !password}>Continue</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
