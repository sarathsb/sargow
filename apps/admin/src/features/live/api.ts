import { api } from '../../lib/api';

export type TeacherStatus = 'PENDING' | 'VERIFIED' | 'REJECTED' | 'SUSPENDED';

export type AdminTeacher = {
  id: string;
  headline: string;
  bio: string;
  qualifications: Array<{ title: string; institution?: string; year?: number }>;
  experienceYears: number;
  subjects: string[];
  levels: string[];
  languages: string[];
  status: TeacherStatus;
  statusReason?: string | null;
  ratingAvg: number;
  ratingCount: number;
  createdAt: string;
  user: { id: string; displayName?: string | null; email?: string | null; phone?: string | null };
  offerings: Array<{ id: string; title: string; durationMinutes: number; priceInPaise: number; isTrial: boolean }>;
  _count: { sessions: number; availability: number };
};

export type LiveSession = {
  id: string;
  kind: 'ONE_TO_ONE' | 'GROUP' | 'WEBINAR';
  title: string;
  subject?: string | null;
  startsAt: string;
  endsAt: string;
  capacity: number;
  priceInPaise: number;
  status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED';
  cancelReason?: string | null;
  teacher?: { id: string; user: { displayName?: string | null } } | null;
  booked?: number;
  attended?: number;
};

export type AdminBooking = {
  id: string;
  status: string;
  priceInPaise: number;
  refundInPaise: number;
  refundStatus: 'NONE' | 'PENDING' | 'PROCESSED';
  refundReference?: string | null;
  cancelReason?: string | null;
  createdAt: string;
  student: { displayName?: string | null; email?: string | null };
  session: LiveSession;
  payment?: { id: string; status: string; providerPaymentId?: string | null } | null;
};

export type AdminReview = {
  id: string;
  rating: number;
  comment?: string | null;
  teacherReply?: string | null;
  status: 'VISIBLE' | 'HIDDEN';
  createdAt: string;
  student: { displayName?: string | null };
  teacher: { user: { displayName?: string | null } };
  session: { title: string; startsAt: string };
};

type Page<T> = { items: T[]; meta: { total: number; page: number; totalPages: number } };

function qs(params: Record<string, string | number | undefined>) {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') search.set(k, String(v));
  }
  const s = search.toString();
  return s ? `?${s}` : '';
}

const platform = { skipOrgHeader: true };
const json = (method: string, body?: unknown) => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
});

export const liveApi = {
  teachers: (params: { status?: string; search?: string; page?: number; limit?: number }) =>
    api<Page<AdminTeacher>>(`/admin/teachers${qs(params)}`, {}, platform),
  decide: (id: string, status: TeacherStatus, reason?: string) =>
    api<{ sessionsCancelled: number }>(
      `/admin/teachers/${id}/status`,
      json('POST', { status, ...(reason ? { reason } : {}) }),
      platform,
    ),
  sessions: (params: { scope?: string; kind?: string; page?: number; limit?: number }) =>
    api<Page<LiveSession>>(`/admin/live-sessions${qs(params)}`, {}, platform),
  schedule: (body: {
    teacherId: string;
    kind: 'GROUP' | 'WEBINAR';
    title: string;
    description?: string;
    subject?: string;
    startsAt: string;
    durationMinutes: number;
    capacity: number;
    priceInPaise: number;
  }) => api<LiveSession>('/admin/live-sessions', json('POST', body), platform),
  cancelSession: (id: string, reason: string) =>
    api<{ bookingsCancelled: number }>(`/admin/live-sessions/${id}/cancel`, json('POST', { reason }), platform),
  bookings: (params: { status?: string; refundStatus?: string; page?: number; limit?: number }) =>
    api<Page<AdminBooking>>(`/admin/live-bookings${qs(params)}`, {}, platform),
  refunded: (id: string, reference: string) =>
    api(`/admin/live-bookings/${id}/refund-processed`, json('POST', { reference }), platform),
  reviews: (params: { status?: string; page?: number; limit?: number }) =>
    api<Page<AdminReview>>(`/admin/teacher-reviews${qs(params)}`, {}, platform),
  moderate: (id: string, status: 'VISIBLE' | 'HIDDEN') =>
    api(`/admin/teacher-reviews/${id}`, json('PATCH', { status }), platform),
};

export function rupees(paise: number) {
  return paise === 0 ? 'Free' : `₹${(paise / 100).toLocaleString('en-IN')}`;
}

export function when(iso: string) {
  return new Date(iso).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export const KIND_LABEL: Record<LiveSession['kind'], string> = {
  ONE_TO_ONE: '1:1',
  GROUP: 'Group',
  WEBINAR: 'Webinar',
};
