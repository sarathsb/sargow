import { useState } from 'react';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { PermissionGate } from '@/components/common/PermissionGate';
import { ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { useSaveSettings, useSettings, type Settings } from '../api';

const INTEGRATIONS: Record<string, string> = {
  email: 'Email (SMTP)',
  payments: 'Payments (Razorpay)',
  push: 'Push notifications (FCM)',
  googleSignIn: 'Google sign-in',
  fileStorage: 'File storage (S3)',
};

function SettingsForm({ settings }: { settings: Settings }) {
  const save = useSaveSettings();
  const [en, setEn] = useState(settings.maintenance.message.en);
  const [ml, setMl] = useState(settings.maintenance.message.ml ?? '');
  const [supportEmail, setSupportEmail] = useState(settings.general.supportEmail);
  const [confirm, setConfirm] = useState(false);
  const on = settings.maintenance.enabled;
  const maintenance = (enabled: boolean) => ({ enabled, message: { en, ml } });
  const blocked = save.isPending || en.trim().length < 2;

  return (
    <div className="grid max-w-3xl gap-5">
      <Card className="grid gap-3 p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Maintenance mode</h2>
          <Badge>{on ? 'On: learners are locked out' : 'Off'}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">While on, learners see this message. Staff keep full access.</p>
        <div className="grid gap-1.5">
          <Label htmlFor="msg-en">Message (English)</Label>
          <Textarea id="msg-en" value={en} onChange={(e) => setEn(e.target.value)} maxLength={300} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="msg-ml">Message (Malayalam)</Label>
          <Textarea id="msg-ml" lang="ml" value={ml} onChange={(e) => setMl(e.target.value)} maxLength={300} />
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" disabled={blocked} onClick={() => save.mutate({ maintenance: maintenance(on) })}>
            Save message
          </Button>
          <Button
            variant={on ? 'default' : 'destructive'}
            disabled={blocked}
            onClick={() => (on ? save.mutate({ maintenance: maintenance(false) }) : setConfirm(true))}
          >
            {on ? 'Turn off' : 'Turn on'}
          </Button>
        </div>
      </Card>

      <Card className="grid gap-3 p-4">
        <h2 className="text-lg font-bold">General</h2>
        <div className="grid gap-1.5">
          <Label htmlFor="support-email">Support email</Label>
          <Input id="support-email" type="email" value={supportEmail} onChange={(e) => setSupportEmail(e.target.value)} />
        </div>
        <Button className="justify-self-end" disabled={save.isPending} onClick={() => save.mutate({ general: { supportEmail } })}>
          Save
        </Button>
      </Card>

      <Card className="grid gap-2 p-4">
        <h2 className="text-lg font-bold">Integrations</h2>
        <p className="text-sm text-muted-foreground">Keys are set on the server. This only shows whether they are present.</p>
        {Object.entries(settings.integrations).map(([key, ok]) => (
          <div key={key} className="flex items-center justify-between text-sm">
            <span>{INTEGRATIONS[key] ?? key}</span>
            <Badge>{ok ? 'Configured' : 'Not configured'}</Badge>
          </div>
        ))}
      </Card>

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Turn maintenance mode on?"
        description="Every learner is locked out until you turn it off."
        actionLabel="Turn on"
        onConfirm={() => save.mutate({ maintenance: maintenance(true) })}
      />
    </div>
  );
}

export function SettingsPage() {
  const settings = useSettings();
  return (
    <PermissionGate permission="settings.manage" page>
      <PageHeader title="Settings" description="Platform-wide settings." />
      {settings.isPending ? (
        <Skeleton className="h-64 w-full max-w-3xl" />
      ) : settings.isError ? (
        <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />
      ) : (
        <SettingsForm settings={settings.data} />
      )}
    </PermissionGate>
  );
}
