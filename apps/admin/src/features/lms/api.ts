import { api } from '../../lib/api';

export type LearningMaterial = {
  id: string;
  title: string;
  description?: string | null;
  subject?: string | null;
  topic?: string | null;
  contentType: string;
  bodyText?: string | null;
  status: string;
  targets: Array<{ scope: string; batchId?: string | null }>;
};

export type Assignment = {
  id: string;
  title: string;
  description?: string | null;
  instructions?: string | null;
  dueAt: string;
  maxMarks: number;
  status: string;
  batchId: string;
  batch?: { id: string; name: string; code: string };
  _count?: { submissions: number };
  submissions?: Array<{
    id: string;
    status: string;
    marksAwarded?: number | null;
    remarks?: string | null;
    textAnswer?: string | null;
    studentProfile: {
      id: string;
      user: { email?: string | null; displayName?: string | null };
    };
  }>;
};

function org(orgId: string) {
  return { organizationId: orgId };
}

export function listLearningMaterials(orgId: string) {
  return api<LearningMaterial[]>(
    `/organizations/${orgId}/learning-materials`,
    {},
    org(orgId),
  );
}

export function createLearningMaterial(
  orgId: string,
  payload: {
    title: string;
    description?: string;
    subject?: string;
    topic?: string;
    contentType: string;
    bodyText?: string;
    targets: Array<{ scope: string; batchId?: string }>;
  },
) {
  return api<LearningMaterial>(
    `/organizations/${orgId}/learning-materials`,
    { method: 'POST', body: JSON.stringify(payload) },
    org(orgId),
  );
}

export function publishLearningMaterial(orgId: string, materialId: string) {
  return api<LearningMaterial>(
    `/organizations/${orgId}/learning-materials/${materialId}`,
    { method: 'PATCH', body: JSON.stringify({ status: 'PUBLISHED' }) },
    org(orgId),
  );
}

export function listAssignments(orgId: string) {
  return api<Assignment[]>(
    `/organizations/${orgId}/assignments`,
    {},
    org(orgId),
  );
}

export function getAssignment(orgId: string, assignmentId: string) {
  return api<Assignment>(
    `/organizations/${orgId}/assignments/${assignmentId}`,
    {},
    org(orgId),
  );
}

export function createAssignment(
  orgId: string,
  payload: {
    batchId: string;
    title: string;
    description?: string;
    instructions?: string;
    dueAt: string;
    maxMarks?: number;
  },
) {
  return api<Assignment>(
    `/organizations/${orgId}/assignments`,
    { method: 'POST', body: JSON.stringify(payload) },
    org(orgId),
  );
}

export function publishAssignment(orgId: string, assignmentId: string) {
  return api<Assignment>(
    `/organizations/${orgId}/assignments/${assignmentId}`,
    { method: 'PATCH', body: JSON.stringify({ status: 'PUBLISHED' }) },
    org(orgId),
  );
}

export function gradeSubmission(
  orgId: string,
  assignmentId: string,
  submissionId: string,
  payload: { marksAwarded: number; remarks?: string; status?: string },
) {
  return api(
    `/organizations/${orgId}/assignments/${assignmentId}/submissions/${submissionId}/grade`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    org(orgId),
  );
}
