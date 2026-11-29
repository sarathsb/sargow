import { useEffect, useState, type FormEvent } from 'react';
import {
  getActiveOrganizationId,
  setActiveOrganizationId,
} from '../../../lib/api';
import {
  listAcademicYears,
  listBranches,
  listMyOrganizations,
  type AcademicYear,
  type Branch,
  type Organization,
} from '../api';
import {
  assignTeacher,
  createBatch,
  createCourse,
  createStaff,
  createStudent,
  linkParent,
  updateCourseSyllabus,
  listBatches,
  listCourses,
  listParentLinks,
  listStaff,
  listStudents,
  listSyllabusExams,
  type Batch,
  type Course,
  type ParentLink,
  type Staff,
  type SyllabusExam,
  type Student,
} from '../people-academic-api';
import { courseCreatePayload, syllabusPatch } from '../courseSyllabus';
import { text } from '../../content/api';

export function PeopleAcademicPage() {
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [activeId, setActiveId] = useState(getActiveOrganizationId());
  const [branches, setBranches] = useState<Branch[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [parents, setParents] = useState<ParentLink[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const [courseName, setCourseName] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [courseExamId, setCourseExamId] = useState('');
  const [exams, setExams] = useState<SyllabusExam[]>([]);
  const [batchName, setBatchName] = useState('');
  const [batchCode, setBatchCode] = useState('');
  const [batchCourseId, setBatchCourseId] = useState('');
  const [batchBranchId, setBatchBranchId] = useState('');
  const [batchYearId, setBatchYearId] = useState('');
  const [studentEmail, setStudentEmail] = useState('');
  const [studentName, setStudentName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffDesignation, setStaffDesignation] = useState('Teacher');
  const [assignBatchId, setAssignBatchId] = useState('');
  const [assignStaffId, setAssignStaffId] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [parentStudentId, setParentStudentId] = useState('');

  async function load(orgId: string) {
    setLoading(true);
    setError('');
    try {
      const [
        branchList,
        yearList,
        courseList,
        batchList,
        studentList,
        staffList,
        parentList,
        examList,
      ] = await Promise.all([
        listBranches(orgId),
        listAcademicYears(orgId),
        listCourses(orgId),
        listBatches(orgId),
        listStudents(orgId),
        listStaff(orgId),
        listParentLinks(orgId),
        // A failing exam list must not take the whole page down.
        listSyllabusExams().catch(() => [] as SyllabusExam[]),
      ]);
      setBranches(branchList);
      setYears(yearList);
      setCourses(courseList);
      setBatches(batchList);
      setStudents(studentList);
      setStaff(staffList);
      setParents(parentList);
      setExams(examList);
      setBatchCourseId((id) => id || courseList[0]?.id || '');
      setBatchBranchId((id) => id || branchList[0]?.id || '');
      setBatchYearId((id) => id || yearList[0]?.id || '');
      setAssignBatchId((id) => id || batchList[0]?.id || '');
      setAssignStaffId((id) => id || staffList[0]?.id || '');
      setParentStudentId((id) => id || studentList[0]?.id || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load people/academic data');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    listMyOrganizations()
      .then((mine) => {
        setOrgs(mine);
        const selected =
          activeId && mine.some((o) => o.id === activeId)
            ? activeId
            : mine[0]?.id ?? null;
        if (selected) {
          setActiveOrganizationId(selected);
          setActiveId(selected);
          return load(selected);
        }
        setLoading(false);
      })
      .catch((err: Error) => {
        setError(err.message);
        setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onCreateCourse(e: FormEvent) {
    e.preventDefault();
    if (!activeId) return;
    try {
      await createCourse(
        activeId,
        courseCreatePayload({ name: courseName, code: courseCode, examId: courseExamId }),
      );
      setCourseName('');
      setCourseCode('');
      setCourseExamId('');
      await load(activeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create course failed');
    }
  }

  async function onChangeSyllabus(courseId: string, examId: string) {
    if (!activeId) return;
    try {
      await updateCourseSyllabus(activeId, courseId, syllabusPatch(examId));
      await load(activeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update syllabus failed');
    }
  }

  async function onCreateBatch(e: FormEvent) {
    e.preventDefault();
    if (!activeId || !batchCourseId || !batchBranchId || !batchYearId) return;
    try {
      await createBatch(activeId, {
        name: batchName,
        code: batchCode,
        courseId: batchCourseId,
        branchId: batchBranchId,
        academicYearId: batchYearId,
      });
      setBatchName('');
      setBatchCode('');
      await load(activeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create batch failed');
    }
  }

  async function onCreateStudent(e: FormEvent) {
    e.preventDefault();
    if (!activeId) return;
    try {
      await createStudent(activeId, {
        email: studentEmail,
        displayName: studentName || undefined,
        courseId: batchCourseId || undefined,
        branchId: batchBranchId || undefined,
        academicYearId: batchYearId || undefined,
        batchId: assignBatchId || undefined,
      });
      setStudentEmail('');
      setStudentName('');
      await load(activeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create student failed');
    }
  }

  async function onCreateStaff(e: FormEvent) {
    e.preventDefault();
    if (!activeId) return;
    try {
      await createStaff(activeId, {
        email: staffEmail,
        displayName: staffName || undefined,
        designation: staffDesignation,
        membershipRole: 'TEACHER',
        branchId: batchBranchId || undefined,
      });
      setStaffEmail('');
      setStaffName('');
      await load(activeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create staff failed');
    }
  }

  async function onAssignTeacher(e: FormEvent) {
    e.preventDefault();
    if (!activeId || !assignBatchId || !assignStaffId) return;
    try {
      await assignTeacher(activeId, assignBatchId, assignStaffId);
      await load(activeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assign teacher failed');
    }
  }

  async function onLinkParent(e: FormEvent) {
    e.preventDefault();
    if (!activeId || !parentStudentId) return;
    try {
      await linkParent(activeId, {
        email: parentEmail,
        studentProfileId: parentStudentId,
        relationship: 'Guardian',
      });
      setParentEmail('');
      await load(activeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Link parent failed');
    }
  }

  if (!activeId && !loading) {
    return (
      <div className="panel">
        <h2>People & academic</h2>
        <p className="muted">Select or create an institute first.</p>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="panel">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0 }}>People & academic structure</h2>
          <select
            value={activeId ?? ''}
            onChange={(e) => {
              const id = e.target.value;
              setActiveOrganizationId(id);
              setActiveId(id);
              void load(id);
            }}
          >
            {orgs.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
          </select>
        </div>
        {error ? <p className="error">{error}</p> : null}
        {loading ? <p className="muted">Loading…</p> : null}
      </div>

      <div className="panel">
        <h3>Courses</h3>
        <ul>
          {courses.map((c) => (
            <li key={c.id}>
              {c.name} ({c.code}) — {c.status}
              {' · '}
              <label>
                Syllabus{' '}
                <select
                  aria-label={`Syllabus for ${c.name}`}
                  value={c.examId ?? ''}
                  onChange={(e) => void onChangeSyllabus(c.id, e.target.value)}
                >
                  <option value="">None</option>
                  {c.examId && !exams.some((x) => x.id === c.examId) ? (
                    <option value={c.examId}>Current syllabus</option>
                  ) : null}
                  {exams.map((x) => (
                    <option key={x.id} value={x.id}>
                      {text(x.name)}
                    </option>
                  ))}
                </select>
              </label>
            </li>
          ))}
        </ul>
        <form className="stack" onSubmit={onCreateCourse}>
          <div className="row">
            <label className="field">
              Name
              <input value={courseName} onChange={(e) => setCourseName(e.target.value)} required />
            </label>
            <label className="field">
              Code
              <input value={courseCode} onChange={(e) => setCourseCode(e.target.value)} required />
            </label>
            <label className="field">
              Syllabus (optional)
              <select value={courseExamId} onChange={(e) => setCourseExamId(e.target.value)}>
                <option value="">None</option>
                {exams.map((x) => (
                  <option key={x.id} value={x.id}>
                    {text(x.name)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button className="btn" type="submit">
            Add course
          </button>
        </form>
      </div>

      <div className="panel">
        <h3>Batches</h3>
        <ul>
          {batches.map((b) => (
            <li key={b.id}>
              {b.name} ({b.code}) — {b.course?.name ?? '—'} · teachers{' '}
              {b._count?.teachers ?? 0} · students {b._count?.enrollments ?? 0}
            </li>
          ))}
        </ul>
        <form className="stack" onSubmit={onCreateBatch}>
          <div className="row">
            <label className="field">
              Name
              <input value={batchName} onChange={(e) => setBatchName(e.target.value)} required />
            </label>
            <label className="field">
              Code
              <input value={batchCode} onChange={(e) => setBatchCode(e.target.value)} required />
            </label>
          </div>
          <div className="row">
            <label className="field">
              Course
              <select value={batchCourseId} onChange={(e) => setBatchCourseId(e.target.value)} required>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Branch
              <select value={batchBranchId} onChange={(e) => setBatchBranchId(e.target.value)} required>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Academic year
              <select value={batchYearId} onChange={(e) => setBatchYearId(e.target.value)} required>
                {years.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button className="btn" type="submit">
            Add batch
          </button>
        </form>
        <form className="stack" onSubmit={onAssignTeacher} style={{ marginTop: '1rem' }}>
          <h4>Assign teacher to batch</h4>
          <div className="row">
            <label className="field">
              Batch
              <select value={assignBatchId} onChange={(e) => setAssignBatchId(e.target.value)}>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Staff
              <select value={assignStaffId} onChange={(e) => setAssignStaffId(e.target.value)}>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.user.displayName ?? s.user.email} ({s.designation})
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button className="btn" type="submit">
            Assign teacher
          </button>
        </form>
      </div>

      <div className="panel">
        <h3>Students</h3>
        <ul>
          {students.map((s) => (
            <li key={s.id}>
              {s.user.displayName ?? s.user.email} — {s.studentCode ?? 'no code'} ·{' '}
              {s.course?.name ?? 'no course'}
            </li>
          ))}
        </ul>
        <form className="stack" onSubmit={onCreateStudent}>
          <div className="row">
            <label className="field">
              Email
              <input
                type="email"
                value={studentEmail}
                onChange={(e) => setStudentEmail(e.target.value)}
                required
              />
            </label>
            <label className="field">
              Display name
              <input value={studentName} onChange={(e) => setStudentName(e.target.value)} />
            </label>
          </div>
          <button className="btn" type="submit">
            Add student
          </button>
        </form>
      </div>

      <div className="panel">
        <h3>Staff / teachers</h3>
        <ul>
          {staff.map((s) => (
            <li key={s.id}>
              {s.user.displayName ?? s.user.email} — {s.designation} ({s.employeeId ?? 'no emp id'})
            </li>
          ))}
        </ul>
        <form className="stack" onSubmit={onCreateStaff}>
          <div className="row">
            <label className="field">
              Email
              <input
                type="email"
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                required
              />
            </label>
            <label className="field">
              Display name
              <input value={staffName} onChange={(e) => setStaffName(e.target.value)} />
            </label>
            <label className="field">
              Designation
              <input
                value={staffDesignation}
                onChange={(e) => setStaffDesignation(e.target.value)}
              />
            </label>
          </div>
          <button className="btn" type="submit">
            Add staff
          </button>
        </form>
      </div>

      <div className="panel">
        <h3>Parents</h3>
        <ul>
          {parents.map((p) => (
            <li key={p.id}>
              {p.parentUser.displayName ?? p.parentUser.email} →{' '}
              {p.student.user.displayName ?? p.student.user.email} ({p.relationship ?? 'linked'})
            </li>
          ))}
        </ul>
        <form className="stack" onSubmit={onLinkParent}>
          <div className="row">
            <label className="field">
              Parent email
              <input
                type="email"
                value={parentEmail}
                onChange={(e) => setParentEmail(e.target.value)}
                required
              />
            </label>
            <label className="field">
              Student
              <select
                value={parentStudentId}
                onChange={(e) => setParentStudentId(e.target.value)}
                required
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.user.displayName ?? s.user.email}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button className="btn" type="submit">
            Link parent
          </button>
        </form>
      </div>
    </div>
  );
}
