import { useState, type FormEvent } from 'react';
import { BellRing, GraduationCap } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { segment } from './api';
import { dateTime, useCopy, useData, useResource } from './data';
import { useRoles } from './family-views';
import type { Page, Subject, Track, TrackDetail } from './types';
import { Empty, ErrorState, IconTile, PageHeading, PendingState, SectionHeading, titleCase } from './ui';

type Task = { id: string; title: string; kind: string; dueAt: string; finished: number; notStarted: number; stuck: number };
type Batch = { id: string; name: string; tasks: Task[] };
type Student = { studentProfileId: string; name: string | null; tasks: { taskId: string; status: string; scorePct: number | null }[] };

export function TeacherToday() {
  const { preview } = useData();
  const roles = useRoles();
  const { orgId, batchId } = useParams();
  const orgs = roles.data?.teacherIn ?? [];
  const org = orgId ? orgs.find((item) => item.orgId === orgId) : orgs[0];
  const path = org && `/teach-today/${segment(org.orgId)}`;
  const api = org && `/organizations/${segment(org.orgId)}/teacher-today`;
  return <><PageHeading title="Teacher Today" subtitle={org?.orgName ?? 'Check classroom progress and follow up on today’s tasks.'}
    action={<Link className="button secondary" to="/teach">Teacher Studio</Link>}
    back={batchId && path ? { label: 'All batches', to: path } : undefined} />
    {preview ? <Empty icon={GraduationCap} title="Sign in to see your teaching workspace" action={<Link to="/sign-in" className="button">Sign in</Link>} />
      : <><PendingState result={roles} />
        {roles.data && !org && <Empty icon={GraduationCap} title="No teaching workspace is available here" />}
        {orgs.length > 1 && <nav className="button-row child-picker" aria-label="Teaching institutes">{orgs.map((item) => <Link className={`button ${org?.orgId === item.orgId ? '' : 'secondary'}`} to={`/teach-today/${segment(item.orgId)}`} key={item.orgId}>{item.orgName}</Link>)}</nav>}
        {org && api && path && <TeacherBatches key={org.orgId} base={api} path={path} orgId={org.orgId} batchId={batchId} />}
      </>}
  </>;
}

function TeacherBatches({ base, path, orgId, batchId }: { base: string; path: string; orgId: string; batchId?: string }) {
  const result = useResource<{ batches: Batch[] }>(base);
  const batch = result.data?.batches.find((item) => item.id === batchId);
  return <><PendingState result={result} />
    {batchId
      ? batch ? <BatchDetail key={batch.id} base={base} orgId={orgId} batch={batch} /> : result.data && <Empty title="Batch unavailable" action={<Link to={path}>Return to batches</Link>} />
      : result.data && (result.data.batches.length ? <div className="tile-grid">{result.data.batches.map((item) => (
        <Link className="card tile-link" key={item.id} to={`${path}/batch/${segment(item.id)}`}>
          <IconTile icon={GraduationCap} tone="purple" /><h2>{item.name}</h2>
          <p>{item.tasks.length} tasks today · {item.tasks.reduce((total, task) => total + task.stuck, 0)} instances of learners needing help</p>
        </Link>
      ))}</div> : <Empty title="No batches assigned" />)}
  </>;
}

function BatchDetail({ base, orgId, batch }: { base: string; orgId: string; batch: Batch }) {
  const { api } = useData();
  const homework = `/teach-today/${segment(orgId)}/batch/${segment(batch.id)}/homework`;
  const roster = useResource<{ students: Student[] }>(`${base}/batches/${segment(batch.id)}`);
  const nudge = useMutation({
    mutationFn: (id: string) => api.request<{ sent: number; skipped: number }>(`${base}/nudges`, { method: 'POST', body: { taskId: id } }),
  });
  return <>
    <SectionHeading title={batch.name} action={<Link className="button secondary" to={homework}>Manage homework</Link>} />
    <div className="two-column"><div className="stack">
      {!batch.tasks.length && <Empty title="No tasks for this batch today" />}
      {batch.tasks.map((task) => <section className="card block" key={task.id}>
        <h2>{task.title}</h2><p className="muted">{titleCase(task.kind)} · due {dateTime(task.dueAt)}</p>
        <div className="button-row"><span className="tag">{task.finished} finished</span><span className="tag">{task.notStarted} awaiting a start</span><span className="tag warn">{task.stuck} need help</span></div>
        <PendingState result={roster} />
        {roster.data && <details className="details-card">
          <summary>Student progress</summary>
          {roster.data.students.map((student) => {
            const row = student.tasks.find((item) => item.taskId === task.id);
            return row && <div className="list-row" key={student.studentProfileId}><strong>{student.name || 'Learner'}</strong>
              <span className="tag push">{titleCase(row.status)}{row.scorePct != null && ` · ${row.scorePct}%`}</span></div>;
          })}
        </details>}
        {nudge.variables === task.id && nudge.error && <ErrorState error={nudge.error} />}
        {nudge.variables === task.id && nudge.data && <p className="success-text" role="status">{nudge.data.sent} sent · {nudge.data.skipped} skipped</p>}
        <div className="button-row">{task.kind === 'HOMEWORK' && task.id.startsWith('HOMEWORK:') &&
          <Link className="button" to={`${homework}/${segment(task.id.slice('HOMEWORK:'.length))}`}>Mark homework</Link>}
          <button type="button" className="button secondary" disabled={nudge.isPending} onClick={() => {
          if (window.confirm(`Send a Sargow reminder to eligible students for “${task.title}”?`)) nudge.mutate(task.id);
        }}><BellRing size={16} />Send reminder</button></div>
      </section>)}
    </div><QuickQuiz orgId={orgId} batchId={batch.id} todayPath={base} /></div>
  </>;
}

function QuickQuiz({ orgId, batchId, todayPath }: { orgId: string; batchId: string; todayPath: string }) {
  const base = `/organizations/${segment(orgId)}`;
  const syllabus = useResource<{ examId: string | null; subjects: Subject[] }>(`${base}/batches/${segment(batchId)}/syllabus`);
  const courses = useResource<Page<Track>>('/exams?limit=100', Boolean(syllabus.data && !syllabus.data.examId));
  const [slug, setSlug] = useState('');
  const [topicId, setTopicId] = useState('');
  const track = useResource<TrackDetail>(`/exams/${segment(slug)}`, Boolean(slug));
  const subjects = syllabus.data?.examId ? syllabus.data.subjects : track.data?.subjects ?? [];
  const copy = useCopy();
  const { api } = useData();
  const queries = useQueryClient();
  const create = useMutation({
    mutationFn: (data: { dueAt: string; questionCount: number }) => api.request<{ questionCount: number }>(`${base}/scheduled-assessments/quick`, {
      method: 'POST', body: { batchId, topicId, ...data },
    }),
    onSuccess: () => Promise.all([todayPath, `${todayPath}/batches/${segment(batchId)}`].map((key) => queries.invalidateQueries({ queryKey: [key] }))),
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const due = new Date(`${String(fields.get('due'))}:00+05:30`);
    if (!topicId || create.isPending || Number.isNaN(due.getTime())) return;
    create.mutate({ questionCount: Number(fields.get('count')), dueAt: due.toISOString() });
  }
  return <form className="card form-card" onSubmit={submit}>
    <h2>Assign a quick quiz</h2>
    <PendingState result={syllabus} />
    {syllabus.data && !syllabus.data.examId && <>
      <PendingState result={courses} />
      {courses.data && <label className="field"><span>Course</span><select value={slug} onChange={(event) => { setSlug(event.target.value); setTopicId(''); }}>
        <option value="">Choose a course</option>{courses.data.items.map((course) => <option key={course.id} value={course.slug}>{copy(course.name)}</option>)}
      </select></label>}
      {slug && <PendingState result={track} />}
    </>}
    {subjects.length > 0 && <label className="field"><span>Chapter</span><select required value={topicId} onChange={(event) => setTopicId(event.target.value)}>
      <option value="">Choose a chapter</option>{subjects.map((subject) => <optgroup label={copy(subject.name)} key={subject.id}>
        {subject.topics.map((topic) => <option key={topic.id} value={topic.id}>{copy(topic.name)}</option>)}
      </optgroup>)}
    </select></label>}
    <label className="field"><span>Questions</span><select name="count" defaultValue="10"><option>5</option><option>10</option><option>15</option></select></label>
    <label className="field"><span>Due date and time (IST)</span><input required name="due" type="datetime-local" /></label>
    {create.error && <ErrorState error={create.error} />}
    {create.data && <p className="success-text" role="status">{create.data.questionCount}-question quiz assigned.</p>}
    <div><button className="button" disabled={!topicId || create.isPending}>Assign quiz</button></div>
  </form>;
}
