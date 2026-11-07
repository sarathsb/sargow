import { api } from '../../lib/api';

export type InstituteDashboard = {
  counts: {
    students: number;
    staff: number;
    batches: number;
    openAttendanceSessions: number;
    upcomingExams: number;
    recentAnnouncements: number;
  };
  fees: {
    assignedInPaise: number;
    collectedInPaise: number;
    pendingInPaise: number;
    overdueInPaise: number;
    overdueInstallmentCount: number;
    todayCollectedInPaise: number;
    todayPaymentCount: number;
  };
  recentAssessments: Array<{
    id: string;
    title: string;
    status: string;
    startsAt: string;
    batch?: { name: string; code: string };
    attemptCount: number;
  }>;
  lowAttendanceStudents: Array<{
    studentProfileId: string;
    percentage: number;
    totalSessions: number;
    user?: { email?: string | null; displayName?: string | null } | null;
  }>;
};

export type ExamAnalyticsRow = {
  id: string;
  title: string;
  status: string;
  startsAt: string;
  batch?: { name: string; code: string };
  attemptCount: number;
  uniqueStudents: number;
  averageScore: number | null;
  totalMarks: number;
};

export function getInstituteDashboard(orgId: string) {
  return api<InstituteDashboard>(`/organizations/${orgId}/reports/dashboard`);
}

export function getExamAnalytics(orgId: string) {
  return api<ExamAnalyticsRow[]>(`/organizations/${orgId}/reports/exams`);
}

export function getBatchReport(orgId: string, batchId: string) {
  return api(`/organizations/${orgId}/reports/batches/${batchId}`);
}
