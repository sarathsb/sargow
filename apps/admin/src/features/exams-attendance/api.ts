import { api } from '../../lib/api';

export type ScheduledAssessment = {
  id: string;
  title: string;
  description?: string | null;
  status: string;
  effectiveStatus?: string;
  startsAt: string;
  endsAt: string;
  durationSec: number;
  batch?: { id: string; name: string; code: string };
  quiz?: {
    id: string;
    totalMarks: number;
    negativeMark?: string | number | null;
    _count?: { questions: number };
  };
  _count?: { attempts: number };
};

export type AttendanceSession = {
  id: string;
  sessionDate: string;
  title: string;
  status: string;
  batch?: { id: string; name: string; code: string };
  _count?: { records: number };
  records?: Array<{
    id: string;
    studentProfileId: string;
    mark: string;
    studentProfile: {
      user: { email?: string | null; displayName?: string | null };
    };
  }>;
};

export type BatchAttendanceReport = {
  batch: { id: string; name: string; code: string };
  students: Array<{
    studentProfileId: string;
    user: { email?: string | null; displayName?: string | null };
    totalSessions: number;
    percentage: number;
    lowAttendance: boolean;
  }>;
  lowAttendanceStudents: Array<{ studentProfileId: string; percentage: number }>;
};

function org(orgId: string) {
  return { organizationId: orgId };
}

export function listScheduledAssessments(orgId: string) {
  return api<ScheduledAssessment[]>(
    `/organizations/${orgId}/scheduled-assessments`,
    {},
    org(orgId),
  );
}

export function createScheduledAssessment(
  orgId: string,
  payload: {
    batchId: string;
    courseId?: string;
    title: string;
    description?: string;
    startsAt: string;
    endsAt: string;
    durationSec: number;
    negativeMark?: number;
    questions: Array<{ questionId: string; marks?: number }>;
  },
) {
  return api<ScheduledAssessment>(
    `/organizations/${orgId}/scheduled-assessments`,
    { method: 'POST', body: JSON.stringify(payload) },
    org(orgId),
  );
}

export function scheduleAssessment(orgId: string, assessmentId: string) {
  return api<ScheduledAssessment>(
    `/organizations/${orgId}/scheduled-assessments/${assessmentId}`,
    { method: 'PATCH', body: JSON.stringify({ status: 'SCHEDULED' }) },
    org(orgId),
  );
}

export function getAssessmentResults(orgId: string, assessmentId: string) {
  return api<{
    assessment: { id: string; title: string; totalMarks: number };
    results: Array<{
      rank: number;
      user: { email?: string | null; displayName?: string | null };
      score: number;
      percentage: number;
      status: string;
    }>;
  }>(
    `/organizations/${orgId}/scheduled-assessments/${assessmentId}/results`,
    {},
    org(orgId),
  );
}

export function listAttendanceSessions(orgId: string, batchId?: string) {
  const q = batchId ? `?batchId=${batchId}` : '';
  return api<AttendanceSession[]>(
    `/organizations/${orgId}/attendance/sessions${q}`,
    {},
    org(orgId),
  );
}

export function createAttendanceSession(
  orgId: string,
  payload: { batchId: string; sessionDate: string; title?: string },
) {
  return api<AttendanceSession>(
    `/organizations/${orgId}/attendance/sessions`,
    { method: 'POST', body: JSON.stringify(payload) },
    org(orgId),
  );
}

export function getAttendanceSession(orgId: string, sessionId: string) {
  return api<AttendanceSession>(
    `/organizations/${orgId}/attendance/sessions/${sessionId}`,
    {},
    org(orgId),
  );
}

export function upsertAttendanceRecords(
  orgId: string,
  sessionId: string,
  records: Array<{ studentProfileId: string; mark: string; remarks?: string }>,
) {
  return api(
    `/organizations/${orgId}/attendance/sessions/${sessionId}/records`,
    { method: 'PUT', body: JSON.stringify({ records }) },
    org(orgId),
  );
}

export function batchAttendanceReport(orgId: string, batchId: string, month?: string) {
  const q = month ? `?month=${month}` : '';
  return api<BatchAttendanceReport>(
    `/organizations/${orgId}/attendance/batches/${batchId}/report${q}`,
    {},
    org(orgId),
  );
}
