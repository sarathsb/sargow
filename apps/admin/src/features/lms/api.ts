import { api } from "../../lib/api";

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

type Localized = { en: string; ml?: string };

/** The written question of an assignment; staff always get the key. */
export type AssignmentQuestion = {
  id: string;
  type: "SHORT_ANSWER" | "LONG_ANSWER";
  stem: Localized;
  maxLength: number;
  pointCount: number;
  modelAnswer?: Localized;
  points?: Localized[];
  topic?: { id: string; name: string } | null;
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
  question?: AssignmentQuestion | { id: string; type: string } | null;
  submissions?: Array<{
    id: string;
    status: string;
    marksAwarded?: number | null;
    remarks?: string | null;
    pointsHit?: number[];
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
    { method: "POST", body: JSON.stringify(payload) },
    org(orgId),
  );
}

export function publishLearningMaterial(orgId: string, materialId: string) {
  return api<LearningMaterial>(
    `/organizations/${orgId}/learning-materials/${materialId}`,
    { method: "PATCH", body: JSON.stringify({ status: "PUBLISHED" }) },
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
    questionId?: string;
  },
) {
  return api<Assignment>(
    `/organizations/${orgId}/assignments`,
    { method: "POST", body: JSON.stringify(payload) },
    org(orgId),
  );
}

export function publishAssignment(orgId: string, assignmentId: string) {
  return api<Assignment>(
    `/organizations/${orgId}/assignments/${assignmentId}`,
    { method: "PATCH", body: JSON.stringify({ status: "PUBLISHED" }) },
    org(orgId),
  );
}

export function gradeSubmission(
  orgId: string,
  assignmentId: string,
  submissionId: string,
  payload: {
    marksAwarded?: number;
    pointsHit?: number[];
    remarks?: string;
    status?: string;
  },
) {
  return api(
    `/organizations/${orgId}/assignments/${assignmentId}/submissions/${submissionId}/grade`,
    { method: "PATCH", body: JSON.stringify(payload) },
    org(orgId),
  );
}

/** Published short/long answer questions to set as homework (max 50). */
export function listWrittenQuestions(orgId: string, search: string) {
  const q = new URLSearchParams();
  if (search.trim()) q.set("search", search.trim());
  return api<AssignmentQuestion[]>(
    `/organizations/${orgId}/assignments/written-questions?${q}`,
    {},
    org(orgId),
  );
}

/** Marks from ticked points, the same rounding the API uses. */
export function marksFromPoints(
  ticked: number,
  total: number,
  maxMarks: number,
) {
  return total ? Math.round((maxMarks * ticked) / total) : 0;
}

export function hasKey(
  q: Assignment["question"],
): q is AssignmentQuestion & { points: Localized[]; modelAnswer: Localized } {
  return Boolean(
    q &&
    "points" in q &&
    q.points?.length &&
    "modelAnswer" in q &&
    q.modelAnswer,
  );
}
