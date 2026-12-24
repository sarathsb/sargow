import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ClipboardList } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { segment, withQuery } from './api';
import { dateTime, useCopy, useData, useResource } from './data';
import { useRoles } from './family-views';
import type { Assignment, HomeworkQuestion, Submission } from './institute';
import { RichText } from './rich-text';
import { Empty, ErrorState, IconTile, PageHeading, PendingState, SectionHeading, titleCase } from './ui';

export function TeacherHomework() {
  const { orgId = '', batchId = '', assignmentId = '' } = useParams();
  const { preview } = useData();
  const roles = useRoles();
  const organization = roles.data?.teacherIn.find((org) => org.orgId === orgId);
  const batch = organization?.batches.find((row) => row.id === batchId);
  const teacherPath = `/teach-today/${segment(orgId)}`;
  const batchPath = `${teacherPath}/batch/${segment(batchId)}`;
  const assignments = `/organizations/${segment(orgId)}/assignments`;
  if (preview) return <Empty title="Sign in to manage homework" action={<Link to="/sign-in" className="button">Sign in</Link>} />;
  if (!roles.data) return <PendingState result={roles} />;
  if (!batch) return <Empty title="Teaching workspace unavailable" action={<Link to="/teach-today">Teacher Today</Link>} />;
  return assignmentId
    ? <MarkHomework key={assignmentId} resource={`${assignments}/${segment(assignmentId)}`} batchPath={batchPath} batchId={batchId} />
    : <BatchHomework key={batchId} base={assignments} batchId={batchId} batchPath={batchPath} name={batch.name} />;
}

function BatchHomework({ base, batchId, batchPath, name }: { base: string; batchId: string; batchPath: string; name: string }) {
  const list = useResource<Assignment[]>(withQuery(base, { batchId }));
  const assignments = list.data?.filter((item) => item.batch?.id === batchId);
  return <>
    <PageHeading title="Homework" subtitle={name} back={{ label: 'Batch overview', to: batchPath }} />
    <div className="two-column">
      <section><SectionHeading title="Assignments" /><PendingState result={list} />
        {assignments && (assignments.length ? <div className="card list">{assignments.map((item) =>
          <Link key={item.id} className="list-row" to={`${batchPath}/homework/${segment(item.id)}`}>
            <IconTile icon={ClipboardList} /><div><strong>{item.title}</strong><small>Due {dateTime(item.dueAt)}</small></div>
            <span className="tag push">{titleCase(item.status)}</span>
          </Link>)}</div> : <Empty title="No assignments for this batch" />)}
      </section>
      <NewHomework base={base} batchId={batchId} batchPath={batchPath} />
    </div>
  </>;
}

function NewHomework({ base, batchId, batchPath }: { base: string; batchId: string; batchPath: string }) {
  const { api } = useData();
  const copy = useCopy();
  const navigate = useNavigate();
  const queries = useQueryClient();
  const [filter, setFilter] = useState('');
  const [questionId, setQuestion] = useState('');
  const bank = useResource<(HomeworkQuestion & { topic?: { name: HomeworkQuestion['stem'] } | null })[]>(
    withQuery(`${base}/written-questions`, { search: filter }),
  );
  const chosen = bank.data?.find((row) => row.id === questionId);
  const create = useMutation({
    mutationFn: (values: object) => api.request<{ id: string }>(base, { method: 'POST', body: { ...values, batchId, questionId } }),
    onSuccess: ({ id }) => {
      void queries.invalidateQueries({ queryKey: [base] });
      navigate(`${batchPath}/homework/${segment(id)}`);
    },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const dueAt = new Date(`${String(fields.get('due'))}:00+05:30`);
    const title = String(fields.get('title')).trim();
    if (!chosen || title.length < 2 || Number.isNaN(dueAt.getTime())) return;
    create.mutate({ title, instructions: String(fields.get('instructions')).trim(), maxMarks: Number(fields.get('marks')), dueAt: dueAt.toISOString() });
  }
  return <section className="stack">
    <form className="card form-card" onSubmit={(event) => {
      event.preventDefault();
      setFilter(String(new FormData(event.currentTarget).get('keyword')).trim());
      setQuestion('');
    }}>
      <h2>Find a written question</h2>
      <label className="field"><span>Search the question bank</span><input name="keyword" maxLength={100} /></label>
      <div><button className="button secondary">Find questions</button></div>
    </form>
    <form className="card form-card" onSubmit={submit}>
      <h2>Set written homework</h2>
      <PendingState result={bank} />
      {bank.data?.length === 0 && <p className="muted">No matching published questions.</p>}
      <label className="field"><span>Question</span><select value={questionId} onChange={(event) => setQuestion(event.target.value)}
        required disabled={create.isPending || !bank.data?.length}>
        <option value="">Choose a question</option>
        {bank.data?.map((question) => <option value={question.id} key={question.id}>{copy(question.stem).replace(/<[^>]*>/g, '').slice(0, 180)}</option>)}
      </select></label>
      {chosen && <RichText value={copy(chosen.stem)} />}
      <label className="field"><span>Assignment title</span><input name="title" minLength={2} maxLength={200} required /></label>
      <label className="field"><span>Instructions</span><textarea name="instructions" maxLength={8000} rows={2} /></label>
      <label className="field"><span>Due date and time (IST)</span><input name="due" type="datetime-local" required /></label>
      <label className="field"><span>Maximum marks</span><input name="marks" type="number" min={1} max={1000} required defaultValue={10} /></label>
      {create.error && <ErrorState error={create.error} />}
      <div><button className="button" disabled={!chosen || create.isPending}>Create draft</button></div>
    </form>
  </section>;
}

function MarkHomework({ resource, batchPath, batchId }: { resource: string; batchPath: string; batchId: string }) {
  const result = useResource<Assignment & { submissions?: Submission[] }>(resource);
  const { api } = useData();
  const copy = useCopy();
  const queries = useQueryClient();
  const publish = useMutation({
    mutationFn: () => api.request(resource, { method: 'PATCH', body: { status: 'PUBLISHED' } }),
    onSuccess: () => Promise.all([resource, resource.slice(0, resource.lastIndexOf('/'))]
      .map((path) => queries.invalidateQueries({ queryKey: [path] }))),
  });
  const item = result.data?.batch?.id === batchId ? result.data : undefined;
  const submissions = (item?.submissions ?? []).filter((row) => row.submittedAt);
  return <>
    <PageHeading title={item?.title ?? 'Mark homework'}
      subtitle={item ? `${item.batch?.name ?? 'Homework'} · ${item.maxMarks} marks` : undefined}
      back={{ label: 'Homework', to: `${batchPath}/homework` }}
      action={item?.status === 'DRAFT' && <button className="button" type="button" disabled={publish.isPending}
        onClick={() => publish.mutate()}>Publish assignment</button>} />
    <PendingState result={result} />
    {result.isSuccess && !item && <Empty title="Assignment unavailable in this batch" />}
    {publish.error && <ErrorState error={publish.error} />}
    {item && <>
      {item.question?.stem && <section className="card block"><h2>Written question</h2><RichText value={copy(item.question.stem)} />
        {item.question.modelAnswer && <details><summary>Model answer</summary><RichText value={copy(item.question.modelAnswer)} /></details>}
      </section>}
      <SectionHeading title="Submitted answers" />
      {submissions.length ? <div className="stack">{submissions.map((row) => <MarkSubmission key={row.id} row={row} item={item} resource={resource} />)}</div>
        : <Empty icon={ClipboardList} title="No answers submitted yet" />}
    </>}
  </>;
}

function MarkSubmission({ row, item, resource }: { row: Submission; item: Assignment; resource: string }) {
  const { api } = useData();
  const copy = useCopy();
  const queries = useQueryClient();
  const points = item.question?.points ?? [];
  const grade = useMutation({
    mutationFn: (body: object) => api.request(`${resource}/submissions/${segment(row.id)}/grade`, { method: 'PATCH', body }),
    onSuccess: () => queries.invalidateQueries({ queryKey: [resource] }),
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const marks = String(fields.get('marks') ?? '');
    grade.mutate({
      ...(points.length ? { pointsHit: fields.getAll('point').map(Number) } : {}),
      ...(marks !== '' ? { marksAwarded: Number(marks) } : {}),
      remarks: String(fields.get('remarks')).trim(),
    });
  }
  return <form className="card form-card" onSubmit={submit}>
    <h2>{row.studentProfile?.user?.displayName || row.studentProfile?.user?.email || 'Learner'}</h2>
    <p className="muted">{titleCase(row.status)}{row.marksAwarded != null && ` · ${row.marksAwarded}/${item.maxMarks} marks`}</p>
    <p className="preline">{row.textAnswer || 'No written text submitted.'}</p>
    {points.length > 0 && <fieldset className="field avatar-field"><legend>Marking points</legend>
      {points.map((point, index) => <label className="check-field" key={index}>
        <input name="point" type="checkbox" value={index} defaultChecked={row.pointsHit?.includes(index)} />{copy(point)}
      </label>)}
    </fieldset>}
    <label className="field"><span>{points.length ? 'Override calculated marks (optional)' : 'Marks awarded'}</span>
      <input name="marks" type="number" min={0} max={item.maxMarks} required={!points.length} defaultValue={points.length ? undefined : row.marksAwarded ?? undefined} />
    </label>
    <label className="field"><span>Feedback</span><textarea name="remarks" rows={3} maxLength={4000} defaultValue={row.remarks ?? ''} /></label>
    {grade.error && <ErrorState error={grade.error} />}
    {grade.isSuccess && <p role="status" className="success-text">Marks saved.</p>}
    <div><button className="button" disabled={grade.isPending}>Save marks</button></div>
  </form>;
}
