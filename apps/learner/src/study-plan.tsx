import { useState, type FormEvent } from 'react';
import { BookOpen, CalendarDays, Check, ClipboardCheck, Download, Pause, Pencil, Play, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { segment, withQuery } from './api';
import { dateLabel, dayKey, learningPath, useCopy, useData, useProfile, useResource } from './data';
import { Empty, ErrorState, FilterGroup, PageHeading, PendingState, SectionHeading } from './ui';
import type { Localized, Page, Track, TrackDetail } from './types';
import { ExamChecklist, FocusTimer } from './study-plan-tools';
import './study-plan.css';

const base = '/me/study-plan';
const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const breakKinds = {
  PRACTICAL: 'Practical exam', MODEL_EXAM: 'Model exam', STUDY_LEAVE: 'Study leave', VACATION: 'Vacation',
};
const ratings = ['Need a lot of help', 'Need some help', 'Fairly confident', 'Confident', 'Very confident'];
const views = [['week', 'Next seven days'], ['chapters', 'Chapters'], ['exam-day', 'Exam-day checklist']] as const;
type View = typeof views[number][0];
type SubjectSettings = { subjectId: string; confidence: number; examDate: string };
type PlanBreak = { kind: keyof typeof breakKinds; fromDate: string; toDate: string };
type BreakDraft = PlanBreak & { key: number };
type PlanStatus = 'ACTIVE' | 'PAUSED';
interface PlanProgress {
  total: number;
  done: number;
  percent: number;
}
interface PlanTask {
  title: string;
  titleMl: string | null;
  done: boolean;
  durationMin: number | null;
}
interface Plan {
  id: string;
  examId: string;
  status: PlanStatus;
  weekdayHours: number;
  holidayHours: number;
  saturdayHoliday: boolean;
  restDay: number | null;
  startsOn: string;
  endsOn: string;
  nextExamDate: string | null;
  daysLeft: number;
  progress: PlanProgress;
  breaks: PlanBreak[];
  subjects: { subjectId: string; name: Localized; confidence: number; examDate: string | null }[];
  suggestions: { subjectId: string; current: number; suggested: number; accuracy: number }[];
  autoReplan: { missed: number } | null;
}
interface SaveResult {
  plan: Plan | null;
  warnings: { subjectsWithoutTopics: number; uncoveredTopics: number };
}
type PlanAction = { type: 'save'; body: object } | { type: 'pause' | 'resume' | 'replan' | 'delete' };

function planDate(date: string, weekday = false) {
  return dateLabel(`${date}T00:00:00+05:30`, weekday ? {
    weekday: 'long', month: 'short', day: 'numeric',
  } : undefined);
}

function usePlanCourse(examId?: string) {
  const { api } = useData();
  return useQuery({
    queryKey: ['/exams', 'study-plan-course', examId],
    enabled: Boolean(examId),
    staleTime: 5 * 60_000,
    queryFn: async ({ signal }) => {
      for (let page = 1; ; page += 1) {
        const { items, meta } = await api.request<Page<Track>>(withQuery('/exams', { limit: 100, page }), { signal });
        const course = items.find((item) => item.id === examId);
        if (course) return course;
        if (page >= meta.totalPages) return null;
      }
    },
  });
}

export function StudyPlan() {
  const { api, preview } = useData();
  const copy = useCopy();
  const queries = useQueryClient();
  const result = useResource<Plan | null>(base, !preview);
  const [editing, setEditing] = useState(false);
  const { '*': section } = useParams();
  const navigate = useNavigate();
  const view: View = section === 'chapters' || section === 'exam-day' ? section : 'week';
  const plan = result.data;
  const sync = () => Promise.all([base, `${base}/week`, `${base}/chapters`, '/planner', '/me/today']
    .map((key) => queries.invalidateQueries({ queryKey: [key] })));
  const change = useMutation({
    mutationFn: (action: PlanAction) => {
      if (action.type === 'delete') return api.request(base, { method: 'DELETE' }).then(() => null);
      if (action.type === 'replan') return api.request<SaveResult>(`${base}/replan`, { method: 'POST' });
      if (action.type === 'save') return api.request<SaveResult>(base, { method: plan ? 'PATCH' : 'POST', body: action.body });
      return api.request<SaveResult>(base, { method: 'PATCH', body: { paused: action.type === 'pause' } });
    },
    onSuccess: async (response, action) => {
      queries.setQueryData([base, base], response?.plan ?? null);
      if (action.type === 'save') setEditing(false);
      await sync();
    },
  });
  const tick = useMutation({
    mutationFn: (id: string) => api.request(`/planner/${segment(id)}/done`, { method: 'PATCH' }),
    onSuccess: sync,
  });
  const download = useMutation({
    mutationFn: () => api.request<{ filename: string; ics: string }>(`${base}/calendar`),
    onSuccess: ({ filename, ics }) => {
      const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
    },
  });
  const busy = change.isPending || tick.isPending;
  const startEdit = () => { change.reset(); setEditing(true); };
  const warnings = change.data?.warnings;

  return <>
    <PageHeading title="Exam study plan" subtitle="Build a schedule around your subjects, exam dates and available study time."
      back={{ label: 'Study planner', to: '/planner' }}
      action={plan && !editing && <button className="button secondary" type="button" onClick={startEdit} disabled={busy}><Pencil size={17} />Edit plan</button>} />
    {preview ? <>
      <Empty icon={CalendarDays} title="Sign in to build an exam study plan" action={<Link className="button" to="/sign-in">Sign in</Link>} />
      <ExamChecklist />
    </> : <div className="stack">
      <PendingState result={result} />
      {editing ? <PlanForm key={plan?.id ?? 'new'} plan={plan} saving={change.isPending} error={change.error}
        onCancel={() => { change.reset(); setEditing(false); }} onSave={(body) => change.mutate({ type: 'save', body })} /> : <>
        {plan === null && <Empty icon={CalendarDays} title="Create a study plan" detail="Choose your subjects and the time you have each day."
          action={<button className="button" type="button" onClick={startEdit}><Plus size={17} />Create plan</button>} />}
        {change.error && <ErrorState error={change.error} />}
        {warnings && (warnings.subjectsWithoutTopics > 0 || warnings.uncoveredTopics > 0) && <div className="notice" role="status">
          {warnings.subjectsWithoutTopics > 0 && <p>No published chapters in {warnings.subjectsWithoutTopics} of your chosen subjects.</p>}
          {warnings.uncoveredTopics > 0 && <p>{warnings.uncoveredTopics} chapters did not fit in the schedule.</p>}
        </div>}
        {plan && <>
          <section className="card block plan-summary">
            <div className="button-row"><h2>Your plan</h2><span className="tag">{plan.status === 'PAUSED' ? 'Paused' : 'Active'}</span></div>
            <PlanStats plan={plan} />
            {plan.subjects.some((subject) => subject.examDate) && <ul className="clean-list plan-exam-dates" aria-label="Subject exam dates">
              {plan.subjects.filter((subject) => subject.examDate).sort((first, second) => (first.examDate ?? '').localeCompare(second.examDate ?? '')).map((subject) =>
                <li key={subject.subjectId}><strong>{copy(subject.name)}</strong> · {planDate(subject.examDate ?? '')}</li>)}
            </ul>}
            {plan.autoReplan && plan.autoReplan.missed > 0 && <p className="notice">{plan.autoReplan.missed} missed {plan.autoReplan.missed === 1 ? 'task was' : 'tasks were'} rescheduled.</p>}
            <div className="button-row">
              <button className="button secondary" type="button" disabled={busy} onClick={() => change.mutate({ type: plan.status === 'PAUSED' ? 'resume' : 'pause' })}>
                {plan.status === 'PAUSED' ? <><Play size={16} />Resume</> : <><Pause size={16} />Pause</>}
              </button>
              <button className="button secondary" type="button" disabled={busy || plan.status === 'PAUSED'} onClick={() => change.mutate({ type: 'replan' })}><RefreshCw size={16} />Replan from today</button>
              <button className="button secondary" type="button" disabled={busy || download.isPending} onClick={() => download.mutate()}><Download size={16} />Download calendar</button>
              <button className="button secondary" type="button" disabled={busy} onClick={() => {
                if (window.confirm('Remove your generated exam study plan?')) change.mutate({ type: 'delete' });
              }}><Trash2 size={16} />Remove plan</button>
            </div>
            {download.error && <ErrorState error={download.error} />}
          </section>
          <FilterGroup items={views} value={view} onChange={(value) => navigate(`/study-plan/${value}`)} label="Study plan views" />
          {tick.error && <ErrorState error={tick.error} />}
          {view === 'week' && <PlanWeek busy={busy} onDone={tick.mutate} />}
          {view === 'chapters' && <PlanChapters plan={plan} busy={busy} onDone={tick.mutate} />}
        </>}
        {(plan === null || view === 'exam-day') && <ExamChecklist />}
      </>}
      <FocusTimer />
    </div>}
  </>;
}

function PlanStats({ plan }: { plan: { progress: PlanProgress; daysLeft: number; nextExamDate: string | null; endsOn?: string } }) {
  return <>
    <p className="muted">{plan.nextExamDate ? `Next exam ${planDate(plan.nextExamDate)} · ${plan.daysLeft} days left` : plan.endsOn ? `Plan ends ${planDate(plan.endsOn)}` : `${plan.daysLeft} days left`}</p>
    <progress className="progress-bar" value={plan.progress.percent} max={100} aria-label="Study plan progress" />
    <p>{plan.progress.done} of {plan.progress.total} tasks completed</p>
  </>;
}

function PlanForm({ plan, saving, error, onSave, onCancel }: {
  plan?: Plan | null; saving: boolean; error: unknown; onSave: (body: object) => void; onCancel: () => void;
}) {
  const copy = useCopy();
  const profile = useProfile();
  const [course, setCourse] = useState('');
  const [page, setPage] = useState(1);
  const [subjects, setSubjects] = useState<SubjectSettings[]>(() => plan?.subjects.map((item) => ({
    subjectId: item.subjectId, confidence: item.confidence, examDate: item.examDate ?? '',
  })) ?? []);
  const [breaks, setBreaks] = useState<BreakDraft[]>(() => plan?.breaks.map((item, key) => ({ ...item, key })) ?? []);
  const [breakKey, setBreakKey] = useState(breaks.length);
  const tracks = useResource<Page<Track>>(withQuery('/exams', { limit: 100, page }), !plan);
  const [chosen, setChosen] = useState<Track | null>(null);
  const originalCourse = usePlanCourse(plan?.examId);
  const slug = plan ? originalCourse.data?.slug : course;
  const detail = useResource<TrackDetail>(`/exams/${segment(slug ?? '')}`, Boolean(slug));
  const catalogSubjects = detail.data?.subjects.map(({ id, name }) => ({ subjectId: id, name })) ?? [];
  const available = plan ? [...catalogSubjects, ...plan.subjects.filter((item) => !catalogSubjects.some((entry) => entry.subjectId === item.subjectId))]
    : detail.data && catalogSubjects;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!subjects.length || (!plan && !detail.data)) return;
    const data = new FormData(event.currentTarget);
    const startsOn = String(data.get('startsOn') ?? '');
    const endsOn = String(data.get('endsOn') ?? '');
    const start = !plan && startsOn ? { startsOn } : {};
    const subjectsChanged = !plan || plan.subjects.length !== subjects.length || subjects.some((item) => !plan.subjects.some((previous) =>
      previous.subjectId === item.subjectId && previous.confidence === item.confidence && (previous.examDate ?? '') === item.examDate,
    ));
    onSave({
      ...(plan ? {} : { examId: detail.data?.id, ...start }),
      ...(subjectsChanged ? { subjects: subjects.map(({ subjectId, confidence, examDate }) => ({ subjectId, confidence, ...(examDate ? { examDate } : {}) })) } : {}),
      weekdayHours: Number(data.get('weekdayHours')),
      holidayHours: Number(data.get('holidayHours')),
      saturdayHoliday: data.has('saturdayHoliday'),
      restDay: data.get('restDay') === '' ? null : Number(data.get('restDay')),
      ...(endsOn ? { endsOn } : {}),
      breaks: breaks.map(({ kind, fromDate, toDate }) => ({ kind, fromDate, toDate })),
    });
  }

  return <form className="card form-card" onSubmit={submit}>
    <h2>{plan ? 'Edit study plan' : 'New study plan'}</h2>
    {!plan && <>
      <PendingState result={tracks} />
      {tracks.data && <>
        <label className="field"><span>Course or exam</span><select required value={course} onChange={(event) => {
          const slug = event.currentTarget.value;
          setCourse(slug);
          setChosen(tracks.data.items.find((track) => track.slug === slug) ?? null);
          setSubjects([]);
        }}><option value="">Choose a course</option>
          {chosen && !tracks.data.items.some((track) => track.slug === course) && <option value={course}>{copy(chosen.name, chosen.slug)}</option>}
          {tracks.data.items.map((track) => <option key={track.id} value={track.slug}>
            {copy(track.name, track.slug)}{profile.data?.preference?.preferredExamIds?.includes(track.id) ? ' · Preferred' : ''}
          </option>)}
        </select></label>
        {tracks.data.meta.totalPages > 1 && <div className="button-row">
          <button className="button secondary compact" type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous courses</button>
          <span className="muted">Page {page} of {tracks.data.meta.totalPages}</span>
          <button className="button secondary compact" type="button" disabled={page >= tracks.data.meta.totalPages} onClick={() => setPage(page + 1)}>More courses</button>
        </div>}
      </>}
      {course && <PendingState result={detail} />}
    </>}
    {plan && <>
      <PendingState result={originalCourse} label="Looking up course subjects…" />
      {slug && <PendingState result={detail} label="Loading course subjects…" />}
    </>}
    {available && <fieldset className="plan-fields">
      <legend>Subjects, confidence and exam dates</legend>
      {!available.length && <p className="muted">This course has no published subjects.</p>}
      {available.map(({ subjectId, name }) => {
        const item = subjects.find((entry) => entry.subjectId === subjectId);
        const suggestion = plan?.suggestions.find((entry) => entry.subjectId === subjectId);
        const title = copy(name, 'Subject');
        const update = (values: Partial<SubjectSettings>) => setSubjects((current) => current.map((entry) => entry.subjectId === subjectId ? { ...entry, ...values } : entry));
        return <div className="plan-subject" key={subjectId}>
          <label className="check-field"><input type="checkbox" checked={Boolean(item)} disabled={!item && subjects.length >= 20} onChange={(event) => {
            const checked = event.currentTarget.checked;
            setSubjects((current) => checked ? [...current, { subjectId, confidence: 3, examDate: '' }] : current.filter((entry) => entry.subjectId !== subjectId));
          }} />{title}</label>
          {item && <>
            <div className="plan-input-grid">
              <label className="field"><span>Confidence</span><select aria-label={`${title} confidence`} value={item.confidence}
                onChange={(event) => update({ confidence: Number(event.currentTarget.value) })}>{ratings.map((rating, index) => <option key={rating} value={index + 1}>{index + 1} · {rating}</option>)}</select></label>
              <label className="field"><span>Exam date</span><input aria-label={`${title} exam date`} type="date" value={item.examDate} onChange={(event) => update({ examDate: event.currentTarget.value })} /></label>
            </div>
            {suggestion && item.confidence !== suggestion.suggested && <div className="button-row">
              <small className="muted">Quiz accuracy {suggestion.accuracy}% · suggested confidence {suggestion.suggested}/5</small>
              <button className="button secondary compact" type="button" onClick={() => update({ confidence: suggestion.suggested })}>Use suggestion</button>
            </div>}
          </>}
        </div>;
      })}
    </fieldset>}
    <fieldset className="plan-fields">
      <legend>Study hours and dates</legend>
      <div className="plan-input-grid">
        <label className="field"><span>Weekday hours</span><input name="weekdayHours" type="number" min="0.5" max="12" step="any" required defaultValue={plan?.weekdayHours ?? 2} /></label>
        <label className="field"><span>Holiday hours</span><input name="holidayHours" type="number" min="0.5" max="12" step="any" required defaultValue={plan?.holidayHours ?? 4} /></label>
        {!plan && <label className="field"><span>Start date</span><input name="startsOn" type="date" defaultValue={dayKey()} /></label>}
        <label className="field"><span>End date{!plan && subjects.some((item) => item.examDate) ? ' (optional)' : ''}</span><input name="endsOn" type="date" defaultValue={plan?.endsOn} required={Boolean(plan) || subjects.every((item) => !item.examDate)} /></label>
        <label className="field"><span>Weekly rest day</span><select name="restDay" defaultValue={plan?.restDay ?? ''}><option value="">No rest day</option>{days.map((day, index) => <option key={day} value={index}>{day}</option>)}</select></label>
        <label className="check-field"><input name="saturdayHoliday" type="checkbox" defaultChecked={plan?.saturdayHoliday} />Use holiday hours on Saturdays</label>
      </div>
    </fieldset>
    <fieldset className="plan-fields">
      <legend>Breaks and study leave</legend>
      {breaks.map(({ key, kind, fromDate, toDate }) => {
        const update = (values: Partial<PlanBreak>) => setBreaks((current) => current.map((item) => item.key === key ? { ...item, ...values } : item));
        return <div className="plan-input-grid" key={key}>
          <label className="field"><span>Type</span><select value={kind} onChange={(event) => update({ kind: event.currentTarget.value as PlanBreak['kind'] })}>
            {Object.entries(breakKinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <label className="field"><span>From</span><input type="date" required value={fromDate} onChange={(event) => update({ fromDate: event.currentTarget.value })} /></label>
          <label className="field"><span>Through</span><input type="date" required min={fromDate || undefined} value={toDate} onChange={(event) => update({ toDate: event.currentTarget.value })} /></label>
          <button className="button secondary" type="button" onClick={() => setBreaks((current) => current.filter((item) => item.key !== key))}>Remove break</button>
        </div>;
      })}
      <div><button className="button secondary" type="button" disabled={breaks.length >= 30} onClick={() => {
        setBreaks((current) => [...current, { key: breakKey, kind: 'VACATION', fromDate: '', toDate: '' }]);
        setBreakKey((current) => current + 1);
      }}><Plus size={16} />Add break</button></div>
    </fieldset>
    {Boolean(error) && <ErrorState error={error} />}
    <div className="button-row">
      <button className="button" type="submit" disabled={saving || !subjects.length || (!plan && !detail.data)}>{saving ? 'Saving…' : plan ? 'Save changes' : 'Build plan'}</button>
      <button className="button secondary" type="button" disabled={saving} onClick={onCancel}>Cancel</button>
    </div>
  </form>;
}

type WeekItem = PlanTask & { id: string; route: string | null };
type DoneAction = { busy: boolean; onDone: (id: string) => void };
function PlanWeek({ busy, onDone }: DoneAction) {
  const week = useResource<{ date: string; items: WeekItem[] }[]>(`${base}/week`);
  const copy = useCopy();
  return <section className="stack">
    <PendingState result={week} />
    {week.data?.map((day, index) => <section className="card list" key={day.date}>
      <h2 className="plan-list-heading">{index === 0 ? 'Today · ' : ''}{planDate(day.date, true)}</h2>
      {!day.items.length && <p className="plan-list-heading muted">No planned tasks.</p>}
      {day.items.map((item) => {
        const name = copy({ en: item.title, ml: item.titleMl ?? undefined });
        const to = learningPath(item.route);
        return <div className="list-row" key={item.id}>
          <div><strong>{to ? <Link to={to}>{name}</Link> : name}</strong>{item.durationMin && <small>{item.durationMin} min</small>}</div>
          <DoneButton label={name} done={item.done} busy={busy} onClick={() => onDone(item.id)} />
        </div>;
      })}
    </section>)}
  </section>;
}

interface ChapterGroup {
  subjectId: string;
  name: Localized;
  topics: { topicId: string; name: Localized; done: boolean; itemId: string | null; plannedOn: string | null }[];
}
function PlanChapters({ plan, busy, onDone }: DoneAction & { plan: Plan }) {
  const chapters = useResource<ChapterGroup[]>(`${base}/chapters`);
  const course = usePlanCourse(plan.examId);
  const copy = useCopy();
  const slug = course.data?.slug;
  return <section className="stack">
    <PendingState result={chapters} />
    {chapters.data?.map((group) => <section className="card list" key={group.subjectId}>
      <h2 className="plan-list-heading">{copy(group.name)}</h2>
      {!group.topics.length && <p className="plan-list-heading muted">No published chapters.</p>}
      {group.topics.map((topic) => {
        const title = copy(topic.name, 'Chapter');
        const itemId = topic.itemId;
        return <div className="list-row" key={topic.topicId}>
          <div><strong>{slug ? <Link to={`/chapter/${segment(slug)}/${segment(topic.topicId)}`}>{title}</Link> : title}</strong>
            {topic.plannedOn && <small>{planDate(topic.plannedOn)}</small>}</div>
          {itemId ? <DoneButton label={title} done={topic.done} busy={busy} onClick={() => onDone(itemId)} />
            : <span className="tag push">{topic.done ? 'Done' : 'Unscheduled'}</span>}
        </div>;
      })}
    </section>)}
  </section>;
}

export function StudyPlanShortcut() {
  const { preview } = useData();
  const { data: plan } = useResource<Plan | null>(base, !preview);
  if (!plan) return null;
  return <section className="card block plan-summary">
    <SectionHeading title="Exam study plan" action={<Link className="text-link" to="/study-plan">Open plan</Link>} />
    {plan.status === 'PAUSED' && <div className="button-row"><span className="tag">Paused</span></div>}
    <PlanStats plan={plan} />
  </section>;
}

function DoneButton({ label, done, busy, onClick }: { label: string; done: boolean; busy: boolean; onClick: () => void }) {
  return done ? <span className="tag push"><Check size={14} />Done</span> : <button type="button" className="button secondary compact push"
    disabled={busy} aria-label={`Mark ${label} done`} onClick={onClick}>Mark done</button>;
}

interface ChildPlan {
  status: PlanStatus;
  progress: PlanProgress;
  daysLeft: number;
  nextExamDate: string | null;
  subjects: { name: Localized; examDate: string | null }[];
  today: PlanTask[];
}
export function ChildStudyPlan({ childId }: { childId: string }) {
  const result = useResource<ChildPlan | null>(`/family/children/${segment(childId)}/study-plan`);
  const copy = useCopy();
  const plan = result.data;
  if (plan === null) return null;
  return <section className="card block plan-summary">
    <SectionHeading title="Exam study plan" action={plan?.status === 'PAUSED' && <span className="tag">Paused</span>} />
    <PendingState result={result} />
    {plan && <>
      <PlanStats plan={plan} />
      {plan.subjects.some((subject) => subject.examDate) && <div>
        <h3><BookOpen size={16} aria-hidden /> Exam dates</h3>
        <ul className="clean-list">{plan.subjects.map((subject, index) => subject.examDate && <li key={index}>{copy(subject.name)} · {planDate(subject.examDate)}</li>)}</ul>
      </div>}
      <h3><ClipboardCheck size={16} aria-hidden /> Today’s plan tasks</h3>
      {plan.today.length ? <ul className="clean-list">{plan.today.map((task, index) => <li key={index}>
        {copy({ en: task.title, ml: task.titleMl ?? undefined })} <span className="tag">{task.done ? 'Done' : 'Upcoming'}</span>
      </li>)}</ul> : <p className="muted">No planned tasks today.</p>}
    </>}
  </section>;
}
