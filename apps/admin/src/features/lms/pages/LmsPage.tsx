import { useQuery } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { QueryList } from '@/components/common/QueryList';
import { ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input, Label, NativeSelect, Textarea } from '@/components/ui/input';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { formatDateTime } from '@/lib/utils';
import type { Batch } from '../../organizations/people-academic-api';
import { useInstitute, useInstituteWrite } from '../../organizations/useInstitute';
import {
  createAssignment,
  createLearningMaterial,
  getAssignment,
  gradeSubmission,
  hasKey,
  listAssignments,
  listLearningMaterials,
  listWrittenQuestions,
  marksFromPoints,
  publishAssignment,
  publishLearningMaterial,
  type Assignment,
} from '../api';

type Submission = NonNullable<Assignment['submissions']>[number];

function BatchSelect({ id, batches, value, onChange }: { id: string; batches: Batch[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>Batch</Label>
      <NativeSelect id={id} required value={value} onChange={(e) => onChange(e.target.value)}>
        {batches.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

/** Picks an optional published short/long answer question for new homework. */
function WrittenQuestionPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { orgId } = useInstitute();
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setTerm(search), 300);
    return () => clearTimeout(t);
  }, [search]);
  const found = useQuery({
    queryKey: ['institute', orgId, 'written-questions', term],
    queryFn: () => listWrittenQuestions(orgId, term),
  });
  return (
    <div className="grid gap-1.5">
      <Label htmlFor="task-question">Written question (optional)</Label>
      <Input aria-label="Search written questions" placeholder="Search questions" value={search} onChange={(e) => setSearch(e.target.value)} />
      <NativeSelect id="task-question" value={value} onChange={(e) => onChange(e.target.value)} disabled={found.isPending}>
        <option value="">No question: students write freely</option>
        {(found.data ?? []).map((q) => (
          <option key={q.id} value={q.id}>
            {q.type === 'LONG_ANSWER' ? 'Long' : 'Short'} · {q.stem.en.slice(0, 90)} ({q.pointCount} points)
          </option>
        ))}
      </NativeSelect>
      {found.isError ? <p className="text-xs text-destructive">Could not load questions.</p> : null}
      <p className="text-xs text-muted-foreground">
        Students see only the question. You mark by ticking the model answer&apos;s points; they see the key once marked.
      </p>
    </div>
  );
}

/** Each submission keeps its own marks and remarks, so one can't be saved onto another. */
function Grade({
  assignmentId,
  submission,
  maxMarks,
  question,
}: {
  assignmentId: string;
  submission: Submission;
  maxMarks: number;
  question: Assignment['question'];
}) {
  const { orgId } = useInstitute();
  const keyed = hasKey(question) ? question : null;
  const [marks, setMarks] = useState(String(submission.marksAwarded ?? ''));
  const [ticked, setTicked] = useState<number[]>(submission.pointsHit ?? []);
  const [remarks, setRemarks] = useState(submission.remarks ?? '');
  const grade = useInstituteWrite(
    () =>
      gradeSubmission(orgId, assignmentId, submission.id, {
        ...(keyed ? { pointsHit: [...ticked].sort((a, b) => a - b) } : { marksAwarded: Number(marks) }),
        remarks: remarks || undefined,
        status: 'GRADED',
      }),
    'Grade saved',
  );
  const name = submission.studentProfile.user.displayName ?? submission.studentProfile.user.email;
  return (
    <li className="grid gap-2 py-3">
      <div className="flex items-center gap-2 font-medium">
        {name}
        <Badge variant="secondary">{submission.status}</Badge>
      </div>
      <p className="whitespace-pre-wrap text-muted-foreground">{submission.textAnswer ?? 'No text answer'}</p>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          grade.mutate();
        }}
      >
        {keyed ? (
          <fieldset className="grid w-full gap-1">
            <legend className="mb-1 text-xs font-medium text-muted-foreground">Points covered</legend>
            {keyed.points.map((p, i) => (
              <label key={i} className="flex items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={ticked.includes(i)}
                  onChange={(e) => setTicked(e.target.checked ? [...ticked, i] : ticked.filter((x) => x !== i))}
                />
                <span>{p.en}</span>
              </label>
            ))}
            <span className="font-medium tabular-nums" aria-live="polite">
              Marks: {marksFromPoints(ticked.length, keyed.points.length, maxMarks)} / {maxMarks}
            </span>
          </fieldset>
        ) : (
          <Input
            type="number"
            required
            min={0}
            max={maxMarks}
            step={1}
            className="w-24"
            aria-label={`Marks for ${name}, out of ${maxMarks}`}
            value={marks}
            onChange={(e) => setMarks(e.target.value)}
          />
        )}
        <Input className="max-w-72" aria-label={`Remarks for ${name}`} placeholder="Remarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        <Button type="submit" variant="outline" disabled={grade.isPending}>
          Grade
        </Button>
      </form>
    </li>
  );
}

function Submissions({ id }: { id: string }) {
  const { orgId } = useInstitute();
  const detail = useQuery({ queryKey: ['institute', orgId, 'assignment', id], queryFn: () => getAssignment(orgId, id) });
  if (detail.isPending) return <Skeleton className="h-24 w-full" />;
  if (detail.isError) return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />;
  const a = detail.data;
  return (
    <Card className="p-4">
      <h2 className="text-lg font-bold">Submissions: {a.title}</h2>
      {hasKey(a.question) ? (
        <details className="mt-2 rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">Question and model answer</summary>
          <p className="mt-2">{a.question.stem.en}</p>
          <p className="mt-2 whitespace-pre-wrap text-muted-foreground">{a.question.modelAnswer.en}</p>
        </details>
      ) : null}
      {!a.submissions?.length ? (
        <p className="text-sm text-muted-foreground">No submissions yet.</p>
      ) : (
        <ul className="divide-y text-sm">
          {a.submissions.map((s) => (
            <Grade key={s.id} assignmentId={a.id} submission={s} maxMarks={a.maxMarks} question={a.question} />
          ))}
        </ul>
      )}
    </Card>
  );
}

export function LmsPage() {
  const { orgId, batches } = useInstitute();
  const materials = useQuery({ queryKey: ['institute', orgId, 'materials'], queryFn: () => listLearningMaterials(orgId) });
  const assignments = useQuery({ queryKey: ['institute', orgId, 'assignments'], queryFn: () => listAssignments(orgId) });
  const [note, setNote] = useState({ title: '', body: '', batchId: '' });
  const [task, setTask] = useState({ title: '', due: '', batchId: '', maxMarks: '20', questionId: '' });
  const [open, setOpen] = useState<string | null>(null);
  const noteBatch = note.batchId || batches[0]?.id || '';
  const taskBatch = task.batchId || batches[0]?.id || '';

  const publishNote = useInstituteWrite(
    async () => {
      const created = await createLearningMaterial(orgId, {
        title: note.title,
        contentType: 'TEXT',
        bodyText: note.body,
        subject: 'General',
        targets: [{ scope: 'BATCH', batchId: noteBatch }],
      });
      await publishLearningMaterial(orgId, created.id);
    },
    'Note published',
    () => setNote({ title: '', body: '', batchId: noteBatch }),
  );
  const publishTask = useInstituteWrite(
    async () => {
      const created = await createAssignment(orgId, {
        batchId: taskBatch,
        title: task.title,
        dueAt: new Date(task.due).toISOString(),
        maxMarks: Number(task.maxMarks),
        instructions: task.questionId ? 'Write your answer to the question.' : 'Submit your answers as text.',
        questionId: task.questionId || undefined,
      });
      await publishAssignment(orgId, created.id);
    },
    'Assignment published',
    () => setTask({ title: '', due: '', batchId: taskBatch, maxMarks: '20', questionId: '' }),
  );
  const submit = (write: () => void) => (e: FormEvent) => {
    e.preventDefault();
    write();
  };

  return (
    <>
      <PageHeader title="Notes and assignments" description="Material and homework for this institute's batches." />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card className="grid gap-3 p-4">
          <h2 className="text-lg font-bold">Notes</h2>
          <QueryList query={materials} empty="No notes yet">
            {(rows) => (
              <ul className="divide-y text-sm">
                {rows.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-2 py-2">
                    <span>{m.title}</span>
                    <Badge variant={m.status === 'PUBLISHED' ? 'success' : 'secondary'}>{m.status}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </QueryList>
          <form className="grid gap-3 border-t pt-3" onSubmit={submit(() => publishNote.mutate())}>
            <div className="grid gap-1.5">
              <Label htmlFor="note-title">Title</Label>
              <Input id="note-title" required value={note.title} onChange={(e) => setNote({ ...note, title: e.target.value })} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="note-body">Note</Label>
              <Textarea id="note-body" required rows={4} value={note.body} onChange={(e) => setNote({ ...note, body: e.target.value })} />
            </div>
            <BatchSelect id="note-batch" batches={batches} value={noteBatch} onChange={(batchId) => setNote({ ...note, batchId })} />
            <Button type="submit" className="justify-self-start" disabled={publishNote.isPending || !noteBatch}>
              Publish note
            </Button>
          </form>
        </Card>
        <Card className="grid gap-3 p-4">
          <h2 className="text-lg font-bold">Assignments</h2>
          <QueryList query={assignments} empty="No assignments yet">
            {(rows) => (
              <ul className="divide-y text-sm">
                {rows.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2 py-2">
                    <div>
                      <div className="font-medium">{a.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {a.batch?.name} · due {formatDateTime(a.dueAt)} · {a._count?.submissions ?? 0} submissions · {a.status}
                      </div>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => setOpen(a.id)}>
                      Open
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </QueryList>
          <form className="grid gap-3 border-t pt-3" onSubmit={submit(() => publishTask.mutate())}>
            <div className="grid gap-1.5">
              <Label htmlFor="task-title">Title</Label>
              <Input id="task-title" required value={task.title} onChange={(e) => setTask({ ...task, title: e.target.value })} />
            </div>
            <BatchSelect id="task-batch" batches={batches} value={taskBatch} onChange={(batchId) => setTask({ ...task, batchId })} />
            <div className="grid grid-cols-[2fr_1fr] gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="task-due">Due</Label>
                <Input id="task-due" type="datetime-local" required value={task.due} onChange={(e) => setTask({ ...task, due: e.target.value })} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="task-marks">Max marks</Label>
                <Input id="task-marks" type="number" min={1} required value={task.maxMarks} onChange={(e) => setTask({ ...task, maxMarks: e.target.value })} />
              </div>
            </div>
            <WrittenQuestionPicker value={task.questionId} onChange={(questionId) => setTask({ ...task, questionId })} />
            <Button type="submit" className="justify-self-start" disabled={publishTask.isPending || !taskBatch}>
              Publish assignment
            </Button>
          </form>
        </Card>
      </div>
      {open ? (
        <div className="mt-4">
          <Submissions key={open} id={open} />
        </div>
      ) : null}
    </>
  );
}
