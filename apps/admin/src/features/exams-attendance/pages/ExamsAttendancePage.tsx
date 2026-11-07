import { useEffect, useState, type FormEvent } from 'react';
import {
  getActiveOrganizationId,
  setActiveOrganizationId,
} from '../../../lib/api';
import {
  listMyOrganizations,
  type Organization,
} from '../../organizations/api';
import {
  listBatches,
  listStudents,
  type Batch,
  type Student,
} from '../../organizations/people-academic-api';
import {
  batchAttendanceReport,
  createAttendanceSession,
  createScheduledAssessment,
  getAssessmentResults,
  getAttendanceSession,
  listAttendanceSessions,
  listScheduledAssessments,
  scheduleAssessment,
  upsertAttendanceRecords,
  type AttendanceSession,
  type BatchAttendanceReport,
  type ScheduledAssessment,
} from '../api';

export function ExamsAttendancePage() {
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [activeId, setActiveId] = useState(getActiveOrganizationId());
  const [batches, setBatches] = useState<Batch[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [assessments, setAssessments] = useState<ScheduledAssessment[]>([]);
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [selectedSession, setSelectedSession] = useState<AttendanceSession | null>(
    null,
  );
  const [results, setResults] = useState<
    Array<{ rank: number; user: { displayName?: string | null; email?: string | null }; score: number; percentage: number }>
  >([]);
  const [report, setReport] = useState<BatchAttendanceReport | null>(null);
  const [error, setError] = useState('');
  const [batchId, setBatchId] = useState('');
  const [questionId, setQuestionId] = useState('');
  const [examTitle, setExamTitle] = useState('Institute Test');
  const [marks, setMarks] = useState<Record<string, string>>({});

  async function load(orgId: string) {
    setError('');
    try {
      const [batchList, studentList, assessmentList, sessionList] =
        await Promise.all([
          listBatches(orgId),
          listStudents(orgId),
          listScheduledAssessments(orgId),
          listAttendanceSessions(orgId),
        ]);
      setBatches(batchList);
      setStudents(studentList);
      setAssessments(assessmentList);
      setSessions(sessionList);
      setBatchId((id) => id || batchList[0]?.id || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load');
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
      })
      .catch((err: Error) => setError(err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onCreateExam(e: FormEvent) {
    e.preventDefault();
    if (!activeId || !batchId || !questionId) return;
    try {
      const startsAt = new Date();
      startsAt.setHours(startsAt.getHours() - 1);
      const endsAt = new Date();
      endsAt.setDate(endsAt.getDate() + 7);
      const created = await createScheduledAssessment(activeId, {
        batchId,
        title: examTitle,
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        durationSec: 1800,
        negativeMark: 0.25,
        questions: [{ questionId, marks: 1 }],
      });
      await scheduleAssessment(activeId, created.id);
      setQuestionId('');
      await load(activeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create exam failed');
    }
  }

  async function onCreateSession(e: FormEvent) {
    e.preventDefault();
    if (!activeId || !batchId) return;
    try {
      const session = await createAttendanceSession(activeId, {
        batchId,
        sessionDate: new Date().toISOString().slice(0, 10),
      });
      const detail = await getAttendanceSession(activeId, session.id);
      setSelectedSession(detail);
      const initial: Record<string, string> = {};
      for (const s of students) initial[s.id] = 'PRESENT';
      setMarks(initial);
      await load(activeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create session failed');
    }
  }

  async function onSaveAttendance(e: FormEvent) {
    e.preventDefault();
    if (!activeId || !selectedSession) return;
    try {
      const records = students.map((s) => ({
        studentProfileId: s.id,
        mark: marks[s.id] || 'ABSENT',
      }));
      await upsertAttendanceRecords(activeId, selectedSession.id, records);
      const detail = await getAttendanceSession(activeId, selectedSession.id);
      setSelectedSession(detail);
      const rep = await batchAttendanceReport(activeId, batchId);
      setReport(rep);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save attendance failed');
    }
  }

  return (
    <div className="stack">
      <div className="panel">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0 }}>Institute exams & attendance</h2>
          <select
            value={activeId ?? ''}
            onChange={(e) => {
              const id = e.target.value;
              setActiveOrganizationId(id);
              setActiveId(id);
              void load(id);
            }}
          >
            {orgs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </div>
        <p className="muted">
          Phase 4 reuses the existing Quiz/Attempt engine via ScheduledAssessment.
          Phase 5 covers batch attendance with student/parent-safe reads.
        </p>
        {error ? <p className="error">{error}</p> : null}
      </div>

      <div className="panel">
        <h3>Scheduled assessments</h3>
        <ul>
          {assessments.map((a) => (
            <li key={a.id}>
              {a.title} — {a.effectiveStatus ?? a.status} · {a.batch?.name} ·{' '}
              {a.quiz?._count?.questions ?? 0} Q · attempts{' '}
              {a._count?.attempts ?? 0}{' '}
              <button
                type="button"
                className="btn"
                onClick={() => {
                  if (!activeId) return;
                  void getAssessmentResults(activeId, a.id).then((r) =>
                    setResults(r.results),
                  );
                }}
              >
                Results
              </button>
            </li>
          ))}
        </ul>
        <form className="stack" onSubmit={onCreateExam}>
          <label className="field">
            Title
            <input value={examTitle} onChange={(e) => setExamTitle(e.target.value)} required />
          </label>
          <label className="field">
            Batch
            <select value={batchId} onChange={(e) => setBatchId(e.target.value)} required>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Published question UUID
            <input
              value={questionId}
              onChange={(e) => setQuestionId(e.target.value)}
              placeholder="Paste a PUBLISHED question id from Question Bank"
              required
            />
          </label>
          <button className="btn" type="submit">
            Create & schedule exam
          </button>
        </form>
        {results.length ? (
          <div>
            <h4>Latest results</h4>
            <ul>
              {results.map((r) => (
                <li key={r.rank}>
                  #{r.rank} {r.user.displayName ?? r.user.email} — {r.score} (
                  {r.percentage}%)
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      <div className="panel">
        <h3>Attendance</h3>
        <ul>
          {sessions.map((s) => (
            <li key={s.id}>
              {s.sessionDate.slice(0, 10)} · {s.batch?.name} · {s.status} ·{' '}
              {s._count?.records ?? 0} marks{' '}
              <button
                type="button"
                className="btn"
                onClick={() => {
                  if (!activeId) return;
                  void getAttendanceSession(activeId, s.id).then(setSelectedSession);
                }}
              >
                Open
              </button>
            </li>
          ))}
        </ul>
        <form className="stack" onSubmit={onCreateSession}>
          <label className="field">
            Batch
            <select value={batchId} onChange={(e) => setBatchId(e.target.value)} required>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <button className="btn" type="submit">
            Open today&apos;s session
          </button>
        </form>

        {selectedSession ? (
          <form className="stack" onSubmit={onSaveAttendance} style={{ marginTop: '1rem' }}>
            <h4>
              Mark attendance — {selectedSession.sessionDate.slice(0, 10)}
            </h4>
            {students.map((s) => (
              <label key={s.id} className="field">
                {s.user.displayName ?? s.user.email}
                <select
                  value={marks[s.id] ?? 'PRESENT'}
                  onChange={(e) =>
                    setMarks((prev) => ({ ...prev, [s.id]: e.target.value }))
                  }
                >
                  <option value="PRESENT">PRESENT</option>
                  <option value="ABSENT">ABSENT</option>
                  <option value="LATE">LATE</option>
                  <option value="EXCUSED">EXCUSED</option>
                </select>
              </label>
            ))}
            <button className="btn" type="submit">
              Save marks
            </button>
          </form>
        ) : null}

        {report ? (
          <div>
            <h4>Batch report — {report.batch.name}</h4>
            <ul>
              {report.students.map((s) => (
                <li key={s.studentProfileId}>
                  {s.user.displayName ?? s.user.email}: {s.percentage}%
                  {s.lowAttendance ? ' (low)' : ''}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}
