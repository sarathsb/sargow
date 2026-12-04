import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { QueryList } from '@/components/common/QueryList';
import { PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input, Label, NativeSelect, Textarea } from '@/components/ui/input';
import { Badge, Card } from '@/components/ui/misc';
import { useInstitute, useInstituteWrite } from '../../organizations/useInstitute';
import {
  createAnnouncement,
  dispatchReminders,
  listAnnouncements,
  orgInbox,
  publishAnnouncement,
  type InboxItem,
} from '../api';

const textOf = (value: InboxItem['title']) => (typeof value === 'string' ? value : (value?.en ?? ''));
const EMPTY = { title: '', body: '', audience: 'ALL_MEMBERS', batchId: '' };

export function NotificationsPage() {
  const { orgId, batches } = useInstitute();
  const announcements = useQuery({ queryKey: ['institute', orgId, 'announcements'], queryFn: () => listAnnouncements(orgId) });
  const inbox = useQuery({ queryKey: ['institute', orgId, 'inbox'], queryFn: () => orgInbox(orgId) });
  const [form, setForm] = useState(EMPTY);
  const [confirm, setConfirm] = useState<'publish' | 'reminders' | null>(null);
  const batchId = form.batchId || batches[0]?.id || '';

  const publishNew = useInstituteWrite(
    () =>
      createAnnouncement(orgId, {
        title: form.title.trim(),
        body: form.body.trim(),
        audience: form.audience,
        batchId: form.audience === 'BATCH' ? batchId : undefined,
        ...(form.audience === 'ROLE' ? { roleTarget: 'STUDENT' } : {}),
        publishNow: true,
      }),
    'Announcement published',
    () => setForm(EMPTY),
  );
  const publishDraft = useInstituteWrite((id: string) => publishAnnouncement(orgId, id), 'Announcement published');
  const remind = useInstituteWrite(() => dispatchReminders(orgId), 'Reminders sent');

  return (
    <>
      <PageHeader
        title="Announcements"
        description="Publish institute notices and send fee or exam reminders."
        actions={
          <Button variant="outline" disabled={remind.isPending} onClick={() => setConfirm('reminders')}>
            Send reminders
          </Button>
        }
      />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="text-lg font-bold">Compose</h2>
          <form
            className="mt-3 grid gap-3"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              setConfirm('publish');
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor="ann-title">Title</Label>
              <Input id="ann-title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="ann-body">Message</Label>
              <Textarea id="ann-body" required rows={4} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="ann-audience">Audience</Label>
              <NativeSelect id="ann-audience" value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })}>
                <option value="ALL_MEMBERS">All members</option>
                <option value="BATCH">One batch</option>
                <option value="ROLE">Students only</option>
              </NativeSelect>
            </div>
            {form.audience === 'BATCH' ? (
              <div className="grid gap-1.5">
                <Label htmlFor="ann-batch">Batch</Label>
                <NativeSelect id="ann-batch" required value={batchId} onChange={(e) => setForm({ ...form, batchId: e.target.value })}>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            ) : null}
            <Button type="submit" className="justify-self-start" disabled={publishNew.isPending}>
              Publish now
            </Button>
          </form>
        </Card>
        <Card className="p-4">
          <h2 className="text-lg font-bold">Inbox preview</h2>
          <QueryList query={inbox} empty="Nothing in the inbox">
            {(rows) => (
              <ul className="mt-2 divide-y text-sm">
                {rows.map((n) => (
                  <li key={n.id} className="py-2">
                    <div className="flex items-center gap-2 font-medium">
                      <Badge variant="secondary">{n.kind}</Badge>
                      {textOf(n.title)}
                      {n.readAt ? null : <Badge variant="warning">Unread</Badge>}
                    </div>
                    <p className="text-muted-foreground">{textOf(n.body)}</p>
                  </li>
                ))}
              </ul>
            )}
          </QueryList>
        </Card>
      </div>
      <Card className="mt-4 p-4">
        <h2 className="text-lg font-bold">Published and drafts</h2>
        <QueryList query={announcements} empty="No announcements yet">
          {(rows) => (
            <ul className="mt-2 divide-y text-sm">
              {rows.map((a) => (
                <li key={a.id} className="flex flex-wrap items-start justify-between gap-3 py-2">
                  <div>
                    <div className="flex items-center gap-2 font-medium">
                      {a.title}
                      <Badge variant={a.status === 'PUBLISHED' ? 'success' : 'secondary'}>{a.status}</Badge>
                      <Badge variant="outline">{a.audience}</Badge>
                    </div>
                    <p className="text-muted-foreground">{a.body}</p>
                  </div>
                  {a.status !== 'PUBLISHED' ? (
                    <Button size="sm" variant="outline" disabled={publishDraft.isPending} onClick={() => publishDraft.mutate(a.id)}>
                      Publish
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </QueryList>
      </Card>
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={confirm === 'reminders' ? 'Send reminders now?' : 'Publish this announcement?'}
        description={confirm === 'reminders' ? 'Fee and exam reminders go to the people due.' : 'Everyone in the audience is notified.'}
        actionLabel={confirm === 'reminders' ? 'Send' : 'Publish'}
        destructive={false}
        onConfirm={() => (confirm === 'reminders' ? remind.mutate() : publishNew.mutate())}
      />
    </>
  );
}
