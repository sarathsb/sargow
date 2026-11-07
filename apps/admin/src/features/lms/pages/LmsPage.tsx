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
  type Batch,
} from '../../organizations/people-academic-api';
import {
  createAssignment,
  createLearningMaterial,
  getAssignment,
  gradeSubmission,
  listAssignments,
  listLearningMaterials,
  publishAssignment,
  publishLearningMaterial,
  type Assignment,
  type LearningMaterial,
} from '../api';

export function LmsPage() {
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [activeId, setActiveId] = useState(getActiveOrganizationId());
  const [batches, setBatches] = useState<Batch[]>([]);
  const [materials, setMaterials] = useState<LearningMaterial[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [selectedAssignment, setSelectedAssignment] = useState<Assignment | null>(
    null,
  );
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [noteBatchId, setNoteBatchId] = useState('');
  const [assignmentTitle, setAssignmentTitle] = useState('');
  const [assignmentDue, setAssignmentDue] = useState('2026-12-31T18:30');
  const [assignmentBatchId, setAssignmentBatchId] = useState('');
  const [gradeMarks, setGradeMarks] = useState('10');
  const [gradeRemarks, setGradeRemarks] = useState('');

  async function load(orgId: string) {
    setLoading(true);
    setError('');
    try {
      const [batchList, materialList, assignmentList] = await Promise.all([
        listBatches(orgId),
        listLearningMaterials(orgId),
        listAssignments(orgId),
      ]);
      setBatches(batchList);
      setMaterials(materialList);
      setAssignments(assignmentList);
      setNoteBatchId((id) => id || batchList[0]?.id || '');
      setAssignmentBatchId((id) => id || batchList[0]?.id || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load LMS data');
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

  async function onCreateNote(e: FormEvent) {
    e.preventDefault();
    if (!activeId || !noteBatchId) return;
    try {
      const created = await createLearningMaterial(activeId, {
        title: noteTitle,
        contentType: 'TEXT',
        bodyText: noteBody,
        subject: 'General',
        targets: [{ scope: 'BATCH', batchId: noteBatchId }],
      });
      await publishLearningMaterial(activeId, created.id);
      setNoteTitle('');
      setNoteBody('');
      await load(activeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create note failed');
    }
  }

  async function onCreateAssignment(e: FormEvent) {
    e.preventDefault();
    if (!activeId || !assignmentBatchId) return;
    try {
      const created = await createAssignment(activeId, {
        batchId: assignmentBatchId,
        title: assignmentTitle,
        dueAt: new Date(assignmentDue).toISOString(),
        maxMarks: 20,
        instructions: 'Submit your answers as text.',
      });
      await publishAssignment(activeId, created.id);
      setAssignmentTitle('');
      await load(activeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create assignment failed');
    }
  }

  async function openAssignment(id: string) {
    if (!activeId) return;
    try {
      const detail = await getAssignment(activeId, id);
      setSelectedAssignment(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Load assignment failed');
    }
  }

  async function onGrade(submissionId: string) {
    if (!activeId || !selectedAssignment) return;
    try {
      await gradeSubmission(
        activeId,
        selectedAssignment.id,
        submissionId,
        {
          marksAwarded: Number(gradeMarks),
          remarks: gradeRemarks || undefined,
          status: 'GRADED',
        },
      );
      await openAssignment(selectedAssignment.id);
      await load(activeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Grade failed');
    }
  }

  return (
    <div className="stack">
      <div className="panel">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0 }}>Learning management</h2>
          <select
            value={activeId ?? ''}
            onChange={(e) => {
              const id = e.target.value;
              setActiveOrganizationId(id);
              setActiveId(id);
              setSelectedAssignment(null);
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
        <p className="muted">
          Institute notes/materials with targeting, assignments, submissions, and
          grading. Global exam-prep Study Materials remain separate.
        </p>
        {error ? <p className="error">{error}</p> : null}
        {loading ? <p className="muted">Loading…</p> : null}
      </div>

      <div className="panel">
        <h3>Notes / materials</h3>
        <ul>
          {materials.map((m) => (
            <li key={m.id}>
              {m.title} — {m.contentType} · {m.status} · targets{' '}
              {m.targets.map((t) => t.scope).join(', ')}
            </li>
          ))}
        </ul>
        <form className="stack" onSubmit={onCreateNote}>
          <label className="field">
            Title
            <input value={noteTitle} onChange={(e) => setNoteTitle(e.target.value)} required />
          </label>
          <label className="field">
            Body
            <textarea value={noteBody} onChange={(e) => setNoteBody(e.target.value)} required rows={4} />
          </label>
          <label className="field">
            Target batch
            <select value={noteBatchId} onChange={(e) => setNoteBatchId(e.target.value)} required>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <button className="btn" type="submit">
            Publish note to batch
          </button>
        </form>
      </div>

      <div className="panel">
        <h3>Assignments</h3>
        <ul>
          {assignments.map((a) => (
            <li key={a.id}>
              <button type="button" className="linkish" onClick={() => void openAssignment(a.id)}>
                {a.title}
              </button>{' '}
              — {a.batch?.name ?? a.batchId} · {a.status} · due{' '}
              {new Date(a.dueAt).toLocaleString()} · submissions{' '}
              {a._count?.submissions ?? 0}
            </li>
          ))}
        </ul>
        <form className="stack" onSubmit={onCreateAssignment}>
          <label className="field">
            Title
            <input
              value={assignmentTitle}
              onChange={(e) => setAssignmentTitle(e.target.value)}
              required
            />
          </label>
          <div className="row">
            <label className="field">
              Batch
              <select
                value={assignmentBatchId}
                onChange={(e) => setAssignmentBatchId(e.target.value)}
                required
              >
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Due
              <input
                type="datetime-local"
                value={assignmentDue}
                onChange={(e) => setAssignmentDue(e.target.value)}
                required
              />
            </label>
          </div>
          <button className="btn" type="submit">
            Publish assignment
          </button>
        </form>
      </div>

      {selectedAssignment ? (
        <div className="panel">
          <h3>Submissions — {selectedAssignment.title}</h3>
          {(selectedAssignment.submissions ?? []).length === 0 ? (
            <p className="muted">No submissions yet.</p>
          ) : (
            <ul>
              {selectedAssignment.submissions!.map((s) => (
                <li key={s.id} style={{ marginBottom: '0.75rem' }}>
                  <strong>
                    {s.studentProfile.user.displayName ??
                      s.studentProfile.user.email}
                  </strong>{' '}
                  — {s.status}
                  {s.marksAwarded != null ? ` · ${s.marksAwarded}` : ''}
                  <div className="muted">{s.textAnswer ?? '(file/text empty)'}</div>
                  {s.remarks ? <div>Remarks: {s.remarks}</div> : null}
                  <div className="row" style={{ marginTop: '0.35rem' }}>
                    <input
                      style={{ width: 80 }}
                      value={gradeMarks}
                      onChange={(e) => setGradeMarks(e.target.value)}
                    />
                    <input
                      placeholder="Remarks"
                      value={gradeRemarks}
                      onChange={(e) => setGradeRemarks(e.target.value)}
                    />
                    <button className="btn" type="button" onClick={() => void onGrade(s.id)}>
                      Grade
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
