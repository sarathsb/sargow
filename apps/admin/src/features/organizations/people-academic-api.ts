import { api } from '../../lib/api';

export type Course = {
  id: string;
  name: string;
  code: string;
  description?: string | null;
  duration?: string | null;
  examId?: string | null;
  status: string;
};

export type Batch = {
  id: string;
  name: string;
  code: string;
  capacity?: number | null;
  status: string;
  course?: { id: string; name: string; code: string };
  branch?: { id: string; name: string; code: string };
  academicYear?: { id: string; name: string; isCurrent: boolean };
  _count?: { teachers: number; enrollments: number };
};

export type Student = {
  id: string;
  studentCode?: string | null;
  admissionNumber?: string | null;
  status: string;
  user: {
    id: string;
    email?: string | null;
    displayName?: string | null;
  };
  course?: { id: string; name: string; code: string } | null;
  enrollments?: Array<{ batch: { id: string; name: string; code: string } }>;
};

export type Staff = {
  id: string;
  employeeId?: string | null;
  designation?: string | null;
  status: string;
  user: {
    id: string;
    email?: string | null;
    displayName?: string | null;
  };
};

export type ParentLink = {
  id: string;
  relationship?: string | null;
  parentUser: {
    id: string;
    email?: string | null;
    displayName?: string | null;
  };
  student: {
    id: string;
    user: {
      id: string;
      email?: string | null;
      displayName?: string | null;
    };
  };
};

function orgOpts(orgId: string) {
  return { organizationId: orgId };
}

export function listCourses(orgId: string) {
  return api<Course[]>(`/organizations/${orgId}/courses`, {}, orgOpts(orgId));
}

export function createCourse(
  orgId: string,
  payload: {
    name: string;
    code: string;
    description?: string;
    duration?: string;
    examId?: string;
  },
) {
  return api<Course>(
    `/organizations/${orgId}/courses`,
    { method: 'POST', body: JSON.stringify(payload) },
    orgOpts(orgId),
  );
}

export function listBatches(orgId: string) {
  return api<Batch[]>(`/organizations/${orgId}/batches`, {}, orgOpts(orgId));
}

export function createBatch(
  orgId: string,
  payload: {
    name: string;
    code: string;
    branchId: string;
    academicYearId: string;
    courseId: string;
    capacity?: number;
  },
) {
  return api<Batch>(
    `/organizations/${orgId}/batches`,
    { method: 'POST', body: JSON.stringify(payload) },
    orgOpts(orgId),
  );
}

export function assignTeacher(
  orgId: string,
  batchId: string,
  staffProfileId: string,
) {
  return api(
    `/organizations/${orgId}/batches/${batchId}/teachers`,
    { method: 'POST', body: JSON.stringify({ staffProfileId }) },
    orgOpts(orgId),
  );
}

export function enrollStudent(
  orgId: string,
  batchId: string,
  studentProfileId: string,
) {
  return api(
    `/organizations/${orgId}/batches/${batchId}/students`,
    { method: 'POST', body: JSON.stringify({ studentProfileId }) },
    orgOpts(orgId),
  );
}

export function listStudents(orgId: string) {
  return api<Student[]>(`/organizations/${orgId}/students`, {}, orgOpts(orgId));
}

export function createStudent(
  orgId: string,
  payload: {
    email: string;
    displayName?: string;
    studentCode?: string;
    admissionNumber?: string;
    courseId?: string;
    branchId?: string;
    academicYearId?: string;
    batchId?: string;
  },
) {
  return api<Student>(
    `/organizations/${orgId}/students`,
    { method: 'POST', body: JSON.stringify(payload) },
    orgOpts(orgId),
  );
}

export function listStaff(orgId: string) {
  return api<Staff[]>(`/organizations/${orgId}/staff`, {}, orgOpts(orgId));
}

export function createStaff(
  orgId: string,
  payload: {
    email: string;
    displayName?: string;
    employeeId?: string;
    designation?: string;
    membershipRole?: 'TEACHER' | 'STAFF';
    branchId?: string;
  },
) {
  return api<Staff>(
    `/organizations/${orgId}/staff`,
    { method: 'POST', body: JSON.stringify(payload) },
    orgOpts(orgId),
  );
}

export function listParentLinks(orgId: string) {
  return api<ParentLink[]>(
    `/organizations/${orgId}/parents`,
    {},
    orgOpts(orgId),
  );
}

export function linkParent(
  orgId: string,
  payload: {
    email: string;
    displayName?: string;
    studentProfileId: string;
    relationship?: string;
  },
) {
  return api<ParentLink>(
    `/organizations/${orgId}/parents`,
    { method: 'POST', body: JSON.stringify(payload) },
    orgOpts(orgId),
  );
}

export type SyllabusExam = {
  id: string;
  name: Record<string, string> | string;
  level?: string | null;
};

/** Published exams from the shared content tree, for the course Syllabus select. */
export async function listSyllabusExams() {
  // The API caps a page at 100, so page through (up to 500) instead of
  // silently dropping every exam after the first hundred.
  const all: SyllabusExam[] = [];
  for (let page = 1; page <= 5; page += 1) {
    const res = await api<{ items: SyllabusExam[] }>(`/exams?limit=100&page=${page}`);
    all.push(...res.items);
    if (res.items.length < 100) break;
  }
  return all;
}

export function updateCourseSyllabus(
  orgId: string,
  courseId: string,
  patch: { examId: string | null },
) {
  return api<Course>(
    `/organizations/${orgId}/courses/${courseId}`,
    { method: 'PATCH', body: JSON.stringify(patch) },
    orgOpts(orgId),
  );
}
