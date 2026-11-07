import { api } from '../../lib/api';

export type Announcement = {
  id: string;
  title: string;
  body: string;
  audience: string;
  status: string;
  publishedAt?: string | null;
  batch?: { id: string; name: string; code: string } | null;
  course?: { id: string; name: string; code: string } | null;
};

export type InboxItem = {
  id: string;
  kind: string;
  title: { en?: string } | string;
  body: { en?: string } | string;
  readAt?: string | null;
  createdAt: string;
};

export function listAnnouncements(orgId: string) {
  return api<Announcement[]>(`/organizations/${orgId}/announcements`);
}

export function createAnnouncement(
  orgId: string,
  body: {
    title: string;
    body: string;
    audience: string;
    batchId?: string;
    roleTarget?: string;
    publishNow?: boolean;
  },
) {
  return api<Announcement>(`/organizations/${orgId}/announcements`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function publishAnnouncement(orgId: string, announcementId: string) {
  return api(
    `/organizations/${orgId}/announcements/${announcementId}/publish`,
    { method: 'POST' },
  );
}

export function dispatchReminders(orgId: string) {
  return api(`/organizations/${orgId}/reminders/dispatch`, { method: 'POST' });
}

export function orgInbox(orgId: string, unreadOnly = false) {
  const q = unreadOnly ? '?filter=unread' : '';
  return api<InboxItem[]>(`/organizations/${orgId}/notifications/inbox${q}`);
}
