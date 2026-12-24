import { useState, type FormEvent } from 'react';
import { Building2, CalendarDays, ClipboardList, Download, FileText, GraduationCap, Megaphone, ReceiptText } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, useParams } from 'react-router-dom';
import { segment, withQuery } from './api';
import { CheckoutButton, type CheckoutOrder } from './checkout';
import { dateLabel, dateTime, rupees, secureUrl, useCopy, useData, useResource } from './data';
import { AttemptPlayer, AttemptReview } from './practice';
import { RichText } from './rich-text';
import type { AttemptStart, Localized, Notification, QuizResult } from './types';
import { Empty, ErrorState, IconTile, PageHeading, PendingState, SectionHeading, titleCase } from './ui';

type Organization = { id: string; name: string; code: string; membershipRole?: string };
export function useInstitutes() {
  const { preview } = useData();
  return useResource<Organization[]>('/organizations/mine', !preview);
}

const views = [
  { id: 'exams', title: 'Scheduled exams', icon: GraduationCap },
  { id: 'assignments', title: 'Assignments', icon: ClipboardList },
  { id: 'materials', title: 'Class materials', icon: FileText },
  { id: 'timetable', title: 'Timetable', icon: CalendarDays },
  { id: 'attendance', title: 'Attendance', icon: ClipboardList },
  { id: 'inbox', title: 'Institute inbox', icon: Megaphone },
  { id: 'fees', title: 'Fees and receipts', icon: ReceiptText },
] as const;

export function Institutes() {
  const { preview } = useData();
  const result = useInstitutes();
  const orgs = result.data?.filter((item) => item.membershipRole === 'STUDENT' || item.membershipRole === 'PARENT');
  return <><PageHeading title="My institutes" subtitle="Open the classroom workspace for your linked institute." />
    {preview ? <Empty icon={Building2} title="Sign in to see your institutes" action={<Link className="button" to="/sign-in">Sign in</Link>} /> : <>
      <PendingState result={result} />
      {orgs && (orgs.length ? <div className="tile-grid">{orgs.map((org) => (
        <Link className="card tile-link" key={org.id} to={`/institute/${segment(org.id)}`}><IconTile icon={Building2} /><h2>{org.name}</h2><span className="tag">{titleCase(org.membershipRole!)} · {org.code}</span></Link>
      ))}</div> : <Empty icon={Building2} title="No institute is linked to this account" />)}
    </>}
  </>;
}

function useInstitute() {
  const { orgId = '', view = '', itemId = '', attemptId = '' } = useParams();
  const result = useInstitutes();
  const org = result.data?.find((item) => item.id === orgId && (item.membershipRole === 'STUDENT' || item.membershipRole === 'PARENT'));
  const base = `/organizations/${segment(orgId)}`;
  const path = `/institute/${segment(orgId)}`;
  return { result, org, base, path, view, itemId, attemptId };
}

export function Institute() {
  const { preview } = useData();
  const { org, result, base, path, view, itemId, attemptId } = useInstitute();
  const section = views.find((item) => item.id === view);
  const parent = org?.membershipRole === 'PARENT';
  if (preview) return <Empty title="Sign in to open your institute" action={<Link className="button" to="/sign-in">Sign in</Link>} />;
  if (!org) return <><PageHeading title="Institute" back={{ to: '/institute', label: 'My institutes' }} />
    <PendingState result={result} />{result.isSuccess && <Empty title="Institute unavailable" />}</>;
  if (parent) return <><PageHeading title={org.name} back={{ to: '/institute', label: 'My institutes' }} /><InstituteChildren base={base} /></>;
  if (view === 'exams' && itemId) {
    return attemptId ? <InstituteReview base={base} path={path} itemId={itemId} attemptId={attemptId} />
      : <InstituteExam key={itemId} base={base} path={path} itemId={itemId} />;
  }
  if (view === 'assignments' && itemId) return <AssignmentPage key={itemId} base={base} path={path} itemId={itemId} />;
  if (view === 'materials' && itemId) return <InstituteMaterial key={itemId} base={base} path={path} id={itemId} />;
  return <>
    <PageHeading title={section?.title ?? org.name} subtitle={section ? org.name : undefined} back={{ to: section ? path : '/institute', label: section ? org.name : 'My institutes' }} />
    {!section ? <div className="tile-grid">{views.map((item) => <Link className="card tile-link" to={`${path}/${item.id}`} key={item.id}>
      <IconTile icon={item.icon} /><h2>{item.title}</h2></Link>)}</div>
      : view === 'exams' ? <InstituteExams base={base} path={path} />
      : view === 'assignments' ? <Assignments base={base} path={path} />
      : view === 'materials' ? <InstituteMaterials base={base} path={path} />
      : view === 'timetable' ? <Timetable base={base} />
      : view === 'inbox' ? <InstituteInbox base={base} />
      : <StudentRecords base={base} fees={view === 'fees'} />}
  </>;
}

type Exam = { id: string; title: string; description?: string | null; startsAt: string; endsAt: string; effectiveStatus: string; durationSec: number; batch?: { name: string }; quiz: { id: string; totalMarks: number; _count?: { questions: number } } };
function InstituteExams({ base, path }: { base: string; path: string }) {
  const exams = useResource<Exam[]>(`${base}/scheduled-assessments`);
  return <><PendingState result={exams} />
    {exams.data && (exams.data.length ? <div className="card list">{exams.data.map((exam) => <Link className="list-row" to={`${path}/exams/${segment(exam.id)}`} key={exam.id}>
      <IconTile icon={GraduationCap} tone="purple" /><div><strong>{exam.title}</strong><small>{dateTime(exam.startsAt)}{exam.batch && ` · ${exam.batch.name}`}</small></div>
      <span className="tag push">{titleCase(exam.effectiveStatus)}</span>
    </Link>)}</div> : <Empty title="No scheduled exams" />)}
  </>;
}

function InstituteExam({ base, path, itemId }: { base: string; path: string; itemId: string }) {
  const { api } = useData();
  const access = `${base}/scheduled-assessments/${segment(itemId)}`;
  const result = useResource<Exam>(access);
  const [start, setStart] = useState<AttemptStart | null>(null);
  const [review, setReview] = useState('');
  const queries = useQueryClient();
  const record = (payload: QuizResult) => {
    const resource = `${access}/attempts/${segment(payload.attempt.id)}/review`;
    queries.setQueryData([resource, resource], payload);
    ['/me/today', '/me/partner', '/home', '/progress'].forEach((key) => { void queries.invalidateQueries({ queryKey: [key] }); });
    setReview(payload.attempt.id);
  };
  const open = useMutation({
    mutationFn: () => api.request<AttemptStart | QuizResult>(`${access}/start`, { method: 'POST' }),
    onSuccess: (payload) => { if ('review' in payload) record(payload); else setStart(payload); },
  });
  if (review) return <Navigate replace to={`${path}/exams/${segment(itemId)}/review/${segment(review)}`} />;
  const exam = result.data;
  if (start && exam) return <AttemptPlayer start={start} base={access} progressBase={`/quizzes/${segment(exam.quiz.id)}`} title={exam.title} done={record} />;
  return <><PageHeading title={exam?.title ?? 'Institute exam'} subtitle={exam?.description ?? undefined} back={{ label: 'Scheduled exams', to: `${path}/exams` }} />
    <PendingState result={result} />{exam && <section className="card block">
      <h2>{titleCase(exam.effectiveStatus)}</h2>
      <p>Opens {dateTime(exam.startsAt)} · closes {dateTime(exam.endsAt)}</p>
      <p>{Math.ceil(exam.durationSec / 60)} minutes · {exam.quiz.totalMarks} marks</p>
      {open.error && <ErrorState error={open.error} />}
      <div className="button-row"><button type="button" className="button" disabled={open.isPending || exam.effectiveStatus === 'SCHEDULED' || exam.effectiveStatus === 'DRAFT'}
        onClick={() => open.mutate()}>{open.isPending ? 'Opening…' : 'Start or resume exam'}</button>
        <button type="button" className="button secondary" disabled={result.isFetching || open.isPending} onClick={() => { void result.refetch(); }}>Refresh exam status</button></div>
    </section>}
  </>;
}

function InstituteReview({ base, path, itemId, attemptId }: { base: string; path: string; itemId: string; attemptId: string }) {
  const query = useResource<QuizResult>(`${base}/scheduled-assessments/${segment(itemId)}/attempts/${segment(attemptId)}/review`);
  return <AttemptReview query={query} back={{ to: `${path}/exams`, label: 'Scheduled exams' }} />;
}

export type HomeworkQuestion = {
  id: string; type: string; stem?: Localized; maxLength?: number; modelAnswer?: Localized; explanation?: Localized; points?: Localized[];
};
type InstituteMedia = { id: string; originalName?: string | null };
export type Assignment = {
  id: string; title: string; instructions: string | null; dueAt: string; status: string; allowLateSubmissions: boolean; maxMarks: number;
  batch?: { id: string; name: string }; question?: HomeworkQuestion | null; mediaAsset?: InstituteMedia | null;
};
export type Submission = {
  id: string; status: string; textAnswer: string | null; marksAwarded: number | string | null; remarks: string | null;
  pointsHit?: number[]; submittedAt?: string | null; studentProfile?: { user?: { displayName: string | null; email: string | null } };
};
function Assignments({ base, path }: { base: string; path: string }) {
  const result = useResource<(Assignment & { submissions?: Pick<Submission, 'status' | 'marksAwarded'>[] })[]>(`${base}/assignments`);
  return <><PendingState result={result} />
    {result.data && (result.data.length ? <div className="card list">{result.data.map((item) => <Link className="list-row" key={item.id} to={`${path}/assignments/${segment(item.id)}`}>
      <IconTile icon={ClipboardList} /><div><strong>{item.title}</strong><small>Due {dateTime(item.dueAt)}{item.question && ' · Written question'}</small></div>
      <span className="tag push">{titleCase(item.submissions?.[0]?.status || item.status)}</span>
    </Link>)}</div> : <Empty title="No assignments from this institute" />)}
  </>;
}

function AssignmentPage({ base, path, itemId }: { base: string; path: string; itemId: string }) {
  const { api } = useData();
  const copy = useCopy();
  const queries = useQueryClient();
  const access = `${base}/assignments/${segment(itemId)}`;
  const minePath = `${access}/submissions/mine`;
  const info = useResource<Assignment>(access);
  const mine = useResource<Submission | null>(minePath, Boolean(info.data));
  const save = useMutation({
    mutationFn: (textAnswer: string) => api.request<Submission>(`${access}/submissions`, { method: 'POST', body: { textAnswer } }),
    onSuccess: async (payload) => {
      queries.setQueryData([minePath, minePath], payload);
      await Promise.all(['/me/today', `${base}/assignments`].map((key) => queries.invalidateQueries({ queryKey: [key] })));
    },
  });
  const item = info.data;
  const current = mine.data;
  const question = item?.question;
  const editable = item?.status === 'PUBLISHED' && (item.allowLateSubmissions !== false || Date.now() <= Date.parse(item.dueAt))
    && current?.status !== 'GRADED' && current?.status !== 'RETURNED';
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const answer = String(new FormData(event.currentTarget).get('answer') ?? '').trim();
    if (answer && !save.isPending) save.mutate(answer);
  }
  return <><PageHeading title={item?.title ?? 'Assignment'} subtitle={item ? `Due ${dateTime(item.dueAt)} · ${item.maxMarks} marks` : undefined} back={{ label: 'Assignments', to: `${path}/assignments` }} />
    <PendingState result={info} />{item && <>
      <section className="card block"><h2>Instructions</h2><p className="preline">{item.instructions || 'No additional instructions.'}</p>
        {item.mediaAsset && <InstituteAttachment asset={item.mediaAsset} base={base} />}
      </section>
      {question?.stem && <section className="card block"><h2>{titleCase(question.type)}</h2><RichText value={copy(question.stem)} /></section>}
      <PendingState result={mine} />
      {mine.isSuccess && <form className="card form-card" onSubmit={submit}>
        <h2>Your submission</h2>
        {current && <p>{titleCase(current.status)}{current.marksAwarded != null && ` · ${current.marksAwarded}/${item.maxMarks} marks`}</p>}
        {current?.remarks && <p className="preline">{current.remarks}</p>}
        <label className="field"><span>Written answer</span><textarea key={current?.textAnswer ?? 'new'} defaultValue={current?.textAnswer ?? ''} name="answer" required rows={6}
          maxLength={question?.maxLength ?? 20000} readOnly={!editable} /></label>
        {save.error && <ErrorState error={save.error} />}
        {save.isSuccess && <p className="success-text" role="status">Assignment submitted.</p>}
        {editable && <div><button className="button" disabled={save.isPending}>{current?.textAnswer ? 'Update submission' : 'Submit assignment'}</button></div>}
      </form>}
      {question?.modelAnswer && current && ['GRADED', 'RETURNED'].includes(current.status) && <section className="card block">
        <h2>Model answer</h2><RichText value={copy(question.modelAnswer)} />
        {question.points?.length ? <><h3>Marking points</h3><ul>{question.points.map((point, index) =>
          <li key={index}>{copy(point)}{current.pointsHit?.includes(index) && <strong> · Awarded</strong>}</li>)}</ul></> : null}
        {question.explanation && <RichText value={copy(question.explanation)} />}
      </section>}
    </>}
  </>;
}

type ClassMaterial = {
  id: string; title: string; subject: string | null; topic: string | null; contentType: string;
  description: string | null; bodyText: string | null; externalUrl: string | null; mediaAsset: InstituteMedia | null;
};

function InstituteMaterials({ base, path }: { base: string; path: string }) {
  const result = useResource<ClassMaterial[]>(`${base}/learning-materials`);
  return <><PendingState result={result} />
    {result.data && (result.data.length ? <div className="card list">{result.data.map((item) =>
      <Link className="list-row" key={item.id} to={`${path}/materials/${segment(item.id)}`}>
        <IconTile icon={FileText} /><div><strong>{item.title}</strong><small>{[item.subject, item.topic].filter(Boolean).join(' · ')}</small></div>
        <span className="tag push">{item.contentType === 'PDF' ? 'PDF' : titleCase(item.contentType)}</span>
      </Link>)}</div> : <Empty icon={FileText} title="No class materials have been shared with you" />)}
  </>;
}

function InstituteMaterial({ base, path, id }: { base: string; path: string; id: string }) {
  const result = useResource<ClassMaterial>(`${base}/learning-materials/${segment(id)}`);
  const item = result.data;
  const link = secureUrl(item?.externalUrl);
  return <>
    <PageHeading title={item?.title ?? 'Class material'} subtitle={item ? [item.subject, item.topic].filter(Boolean).join(' · ') : undefined}
      back={{ label: 'Class materials', to: `${path}/materials` }} />
    <PendingState result={result} />
    {item && <article className="card block">
      {item.description && <p className="preline">{item.description}</p>}
      {item.bodyText && <RichText value={item.bodyText} />}
      {link && <a className="button secondary" href={link} target="_blank" rel="noreferrer">Open class resource</a>}
      {item.mediaAsset && <InstituteAttachment asset={item.mediaAsset} base={base} />}
      {!item.bodyText && !link && !item.mediaAsset && <p className="muted">There is no resource attached to this material.</p>}
    </article>}
  </>;
}

function InstituteAttachment({ asset, base }: { asset: InstituteMedia; base: string }) {
  const { api } = useData();
  const download = useMutation({
    mutationFn: async () => {
      const blob = await api.file(`${base}/media/${segment(asset.id)}`);
      const address = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = address;
      link.download = asset.originalName || 'class-material';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(address), 1000);
    },
  });
  return <div>
    <button className="button secondary" type="button" disabled={download.isPending} onClick={() => download.mutate()}>
      <Download size={17} />{asset.originalName ? `Download ${asset.originalName}` : 'Download attachment'}
    </button>
    {download.error && <ErrorState error={download.error} />}
  </div>;
}

type Slot = { id: string; dayOfWeek: number; startTime: string; endTime: string; title: string; subject: string | null; batch?: { name: string } };
const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function Timetable({ base }: { base: string }) {
  const result = useResource<Slot[]>(`${base}/timetable`);
  return <><PendingState result={result} />{result.data && (result.data.length ? <div className="card list">{result.data.map((row) => (
    <div className="list-row" key={row.id}><IconTile icon={CalendarDays} /><div><strong>{row.title}</strong>
      <small>{weekdays[row.dayOfWeek]} · {row.startTime}–{row.endTime} IST{row.subject && ` · ${row.subject}`}</small></div>
      {row.batch && <span className="tag push">{row.batch.name}</span>}</div>
  ))}</div> : <Empty title="No timetable slots" />)}</>;
}

function InstituteInbox({ base }: { base: string }) {
  const copy = useCopy();
  const notices = useResource<{ id: string; title: Localized; body: Localized }[]>(`${base}/announcements`);
  const inbox = useResource<Notification[]>(`${base}/notifications/inbox`);
  return <div className="two-column">
    <section className="card block"><h2>Announcements</h2><PendingState result={notices} />
      {notices.data?.length === 0 && <p className="muted">No announcements yet.</p>}
      {notices.data?.map((row) => <article className="list-row" key={row.id}><div><strong>{copy(row.title)}</strong><small className="preline">{copy(row.body)}</small></div></article>)}
    </section>
    <section className="card block"><h2>Notifications</h2><PendingState result={inbox} />
      {inbox.data?.length === 0 && <p className="muted">No institute notifications.</p>}
      {inbox.data?.map((row) => <article className="list-row" key={row.id}><div><strong>{row.title}</strong><p className="preline">{row.body}</p><small>{dateTime(row.createdAt)}</small></div></article>)}
    </section></div>;
}

type Ledger = { totals: { assignedInPaise: number; paidInPaise: number; pendingInPaise: number }; assignments: { id: string; feePlan: { name: string }; installments: { id: string; dueDate: string; amountInPaise: number; paidAmountInPaise: number; status: string }[] }[] };
type Receipt = { id: string; receiptNumber: string; amountInPaise?: number; issuedAt?: string };
type Attendance = { percentage: number; presentCount: number; lateCount: number; absentCount: number };
function StudentRecords({ base, fees }: { base: string; fees: boolean }) {
  const me = useResource<{ id: string }>(`${base}/students/me`);
  return <><PendingState result={me} />{me.data && (fees ? <Fees base={base} student={me.data.id} /> : <AttendanceView base={base} student={me.data.id} />)}</>;
}
function Fees({ base, student }: { base: string; student: string }) {
  const path = `${base}/fees/students/${segment(student)}/ledger`;
  const receiptsPath = `${base}/fees/receipts`;
  const ledger = useResource<Ledger>(path);
  const receipts = useResource<Receipt[]>(withQuery(receiptsPath, { studentProfileId: student }));
  const queries = useQueryClient();
  return <><PendingState result={ledger} />
    {ledger.data && <><section className="card block"><h2>Fee balance</h2><div className="button-row">
      <span className="tag">{rupees(ledger.data.totals.assignedInPaise)} assigned</span><span className="tag">{rupees(ledger.data.totals.paidInPaise)} paid</span><span className="tag">{rupees(ledger.data.totals.pendingInPaise)} pending</span>
    </div></section>
    {ledger.data.assignments.map((entry) => <section className="card block" key={entry.id}><h2>{entry.feePlan.name}</h2>
      {entry.installments.map((part) => {
        const balance = part.amountInPaise - part.paidAmountInPaise;
        return <div className="list-row fee-row" key={part.id}><div><strong>{rupees(part.amountInPaise)}</strong><small>{dateLabel(part.dueDate)}</small></div>
          <span className="tag">{titleCase(part.status)}</span>
          {balance > 0 && ['PENDING', 'PARTIALLY_PAID', 'OVERDUE'].includes(part.status) && <CheckoutButton description={entry.feePlan.name}
            order={(api) => api.request<CheckoutOrder>(`${base}/fees/installments/${segment(part.id)}/checkout`, { method: 'POST', body: {} })}
            onPaid={() => Promise.all([path, receiptsPath].map((key) => queries.invalidateQueries({ queryKey: [key] })))}>Pay {rupees(balance)}</CheckoutButton>}
        </div>;
      })}</section>)}</>}
    <section className="card block"><h2>Receipts</h2><PendingState result={receipts} />
      {receipts.data?.length === 0 && <p className="muted">No receipts yet.</p>}
      {receipts.data?.map((row) => <div className="list-row" key={row.id}><strong>{row.receiptNumber}</strong>
        {row.issuedAt && <small>{dateLabel(row.issuedAt)}</small>}{row.amountInPaise != null && <span className="tag push">{rupees(row.amountInPaise)}</span>}</div>)}
    </section>
  </>;
}
function AttendanceView({ base, student }: { base: string; student: string }) {
  const result = useResource<Attendance>(`${base}/attendance/students/${segment(student)}/summary`);
  return <><PendingState result={result} />{result.data && <section className="card block"><h2>{result.data.percentage}% attendance</h2>
    <div className="button-row"><span className="tag">{result.data.presentCount} present</span><span className="tag">{result.data.lateCount} late</span><span className="tag">{result.data.absentCount} absent</span></div>
  </section>}</>;
}

interface InstituteChild { studentProfileId: string; student: { user: { displayName: string | null } | null } }
function InstituteChildren({ base }: { base: string }) {
  const children = useResource<InstituteChild[]>(`${base}/parents/me/children`);
  const [selection, setSelection] = useState('');
  return <><PendingState result={children} />{children.data && (children.data.length ? <>
    <SectionHeading title="Linked students" />
    <div className="button-row child-picker">{children.data.map((child) => (
      <button className={`button ${selection === child.studentProfileId ? '' : 'secondary'}`} type="button" key={child.studentProfileId} onClick={() => setSelection(child.studentProfileId)}>
        {child.student.user?.displayName ?? 'Student'}</button>
    ))}</div>
    {selection && <><InstituteChildReport base={base} student={selection} /><Fees base={base} student={selection} /></>}
  </> : <Empty title="No linked students at this institute" />)}</>;
}

function InstituteChildReport({ base, student }: { base: string; student: string }) {
  const copy = useCopy();
  const result = useResource<{
    attendance: { percentage: number | null; recent: { mark: string; sessionDate: string }[] };
    upcomingExams: { id: string; title: string; startsAt: string }[];
    announcements: { id: string; title: Localized; publishedAt: string }[];
  }>(`${base}/parents/me/children/${segment(student)}/report`);
  const report = result.data;
  return <><PendingState result={result} />{report && <div className="two-column">
    <section className="card block"><h2>Attendance</h2>
      <p>{report.attendance.percentage == null ? 'No attendance recorded' : `${report.attendance.percentage}% attendance`}</p>
      <ul className="clean-list">{report.attendance.recent.map((row, index) => <li key={`${row.sessionDate}:${index}`}>{dateLabel(row.sessionDate)} · {titleCase(row.mark)}</li>)}</ul>
    </section>
    <section className="card block"><h2>Upcoming exams and announcements</h2>
      {!report.upcomingExams.length && !report.announcements.length && <p className="muted">No updates yet.</p>}
      <ul className="clean-list">
        {report.upcomingExams.map((exam) => <li key={exam.id}><strong>{exam.title}</strong><small>{dateTime(exam.startsAt)}</small></li>)}
        {report.announcements.map((item) => <li key={item.id}><strong>{copy(item.title)}</strong><small>{dateLabel(item.publishedAt)}</small></li>)}
      </ul>
    </section>
  </div>}</>;
}
