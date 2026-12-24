import { useState } from 'react';
import { CalendarDays, ClipboardList, FileText, Flame, GraduationCap, Newspaper, Trophy, Zap } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { segment, withQuery } from './api';
import { useCopy, useData, useProfile, useResource } from './data';
import { PastPractice } from './past-practice';
import { PrepSignIn, PrepTrackPicker, usePrepTrack } from './prep-track';
import { keralaDistricts } from './rewards';
import type { Localized, Material, Page, Quiz, TrackDetail } from './types';
import { Empty, ErrorState, FilterGroup, IconTile, PageHeading, Pagination, PendingState, titleCase } from './ui';

const tabs = [
  ['papers', 'Exam papers'], ['past', 'Past questions'], ['most-asked', 'Most asked chapters'],
  ['challenge', 'Daily challenge'], ['sheets', 'Formula sheets'], ['targets', 'Marks and targets'],
] as const;
type PrepTab = typeof tabs[number][0];

export function ExamPrep() {
  const { preview } = useData();
  const copy = useCopy();
  const [params, setParams] = useSearchParams();
  const slug = (params.get('trackSlug') ?? '').slice(0, 120);
  const tab = tabs.find(([value]) => value === params.get('tab'))?.[0] ?? 'papers';
  const track = usePrepTrack(slug, !preview);

  return <>
    <PageHeading title="Exam prep" subtitle="Practise past papers, find key chapters and plan your revision." />
    {preview ? <PrepSignIn detail="Use your Sargow account to prepare for an exam and save your progress." /> : <div className="stack">
      <PrepTrackPicker slug={slug} track={track.data} onChoose={(trackSlug) => setParams(trackSlug ? { trackSlug, tab } : {})} />
      {slug && <PendingState result={track} />}
      {track.data && <>
        <div className="button-row">
          <Link className="button secondary" to={`/learn/track/${segment(slug)}`}><GraduationCap size={17} />{copy(track.data.name, 'Course chapters')}</Link>
          <Link className="button secondary" to={withQuery('/revision', { trackSlug: slug })}>Revision cards</Link>
          <Link className="button secondary" to={withQuery('/exam-notices', { trackSlug: slug })}><CalendarDays size={17} />Exam dates and deadlines</Link>
        </div>
        <CurrentAffairs examId={track.data.id} />
        <FilterGroup items={tabs} value={tab} label="Exam preparation sections"
          onChange={(next: PrepTab) => setParams({ trackSlug: slug, tab: next })} />
        <section className="stack" key={`${slug}/${tab}`}>
          {tab === 'papers' && <ExamPapers slug={slug} />}
          {tab === 'past' && <PastPractice slug={slug} topicId={params.get('topicId') ?? ''} onTopic={(topicId) => setParams({ trackSlug: slug, tab, ...(topicId ? { topicId } : {}) })} />}
          {tab === 'most-asked' && <MostAsked slug={slug} />}
          {tab === 'challenge' && <Challenge examId={track.data.id} />}
          {tab === 'sheets' && <FormulaSheets examId={track.data.id} />}
          {tab === 'targets' && <MarksAndTargets track={track.data} />}
        </section>
        <FinalPlan slug={slug} key={slug} />
      </>}
      {!slug && <Empty icon={ClipboardList} title="Choose a class or exam" detail="Preparation resources will appear here for your selected course." />}
    </div>}
  </>;
}

function CurrentAffairs({ examId }: { examId: string }) {
  const quiz = useResource<Quiz | null>(withQuery('/quizzes/current-affairs', { examId }));
  const copy = useCopy();
  return <>
    {quiz.error && <ErrorState error={quiz.error} retry={() => { void quiz.refetch(); }} />}
    {quiz.data && <Link className="card list-row" to={`/practice/quiz/${segment(quiz.data.id)}`}>
      <IconTile icon={Newspaper} tone="teal" /><div><strong>{copy(quiz.data.title, 'Current affairs quiz')}</strong><small>This week’s current affairs</small></div>
    </Link>}
  </>;
}

const paperKinds = [['ANY', 'All papers'], ['PREVIOUS', 'Previous years'], ['MODEL', 'Model papers']] as const;
type PaperKind = typeof paperKinds[number][0];
type ExamPaper = Quiz & { paperType: 'PREVIOUS' | 'MODEL'; paperYear: number | null };

function ExamPapers({ slug }: { slug: string }) {
  const [paperType, setPaperType] = useState<PaperKind>('ANY');
  const [page, setPage] = useState(1);
  const list = useResource<Page<ExamPaper>>(withQuery('/mock-tests', { examSlug: slug, paperType, page }));
  const copy = useCopy();
  return <>
    <FilterGroup items={paperKinds} value={paperType} label="Paper categories" onChange={(value: PaperKind) => { setPaperType(value); setPage(1); }} />
    <PendingState result={list} />
    {list.data && (list.data.items.length ? <>
      <div className="card list">{list.data.items.map((paper) => <Link className="list-row" to={`/practice/mock/${segment(paper.id)}`} key={paper.id}>
        <IconTile icon={FileText} /><div><strong>{copy(paper.title)}</strong>
          <small>{[titleCase(paper.paperType), paper.paperYear, `${paper._count?.questions ?? 0} questions`].filter(Boolean).join(' · ')}</small></div>
        {paper.isPremium && <span className="tag push">Premium</span>}
      </Link>)}</div>
      <Pagination meta={list.data.meta} onPage={setPage} />
    </> : <Empty icon={FileText} title="No exam papers in this section yet" />)}
  </>;
}

interface AskedChapter { topicId: string; name: Localized; subjectName: Localized; count: number; years: number[]; }

function MostAsked({ slug }: { slug: string }) {
  const list = useResource<AskedChapter[]>(withQuery('/questions/pyq/most-asked', { trackSlug: slug }));
  const copy = useCopy();
  return <>
    <PendingState result={list} />
    {list.data && (list.data.length ? <div className="card list">{list.data.map((item) => (
      <div className="list-row" key={item.topicId}>
        <IconTile icon={Flame} tone="warm" />
        <div><Link className="text-link" to={`/chapter/${segment(slug)}/${segment(item.topicId)}`}>{copy(item.name)}</Link>
          <small>{copy(item.subjectName)} · {item.count} {item.count === 1 ? 'question' : 'questions'}</small>
          <small>{item.years.join(', ')}</small></div>
        <Link className="button secondary compact push" to={withQuery('/exam-prep', { trackSlug: slug, tab: 'past', topicId: item.topicId })}>Practise</Link>
      </div>
    ))}</div> : <Empty icon={Flame} title="No past-paper chapter data yet" />)}
  </>;
}

function FormulaSheets({ examId }: { examId: string }) {
  const [page, setPage] = useState(1);
  const list = useResource<Page<Material>>(withQuery('/study-materials', { examId, kind: 'FORMULA_SHEET', page }));
  const copy = useCopy();
  return <>
    <PendingState result={list} />
    {list.data && (list.data.items.length ? <>
      <div className="card list">{list.data.items.map((sheet) => <Link className="list-row" to={`/materials/${segment(sheet.id)}`} key={sheet.id}>
        <IconTile icon={FileText} tone="teal" /><div><strong>{copy(sheet.title)}</strong><small>{copy(sheet.topic?.name, copy(sheet.description))}</small></div>
        {sheet.isPremium && <span className="tag push">Premium</span>}
      </Link>)}</div>
      <Pagination meta={list.data.meta} onPage={setPage} />
    </> : <Empty icon={FileText} title="No formula sheets for this course yet" />)}
  </>;
}

function Challenge({ examId }: { examId: string }) {
  const quiz = useResource<Quiz | null>(withQuery('/quizzes/daily', { examId }));
  const copy = useCopy();
  return <>
    <PendingState result={quiz} />
    {quiz.isSuccess && (quiz.data ? <>
      <div className="card block"><h2>{copy(quiz.data.title, 'Daily challenge')}</h2>
        <div><Link className="button" to={`/practice/quiz/${segment(quiz.data.id)}`}><Zap size={17} />Open challenge</Link></div>
      </div>
      {quiz.data.isDaily && <ChallengeRanking quizId={quiz.data.id} />}
    </> : <Empty icon={Trophy} title="No daily challenge for this course today" />)}
  </>;
}

interface RankedLearner { rank: number; name: string; score: number; timeTakenSec: number | null; me: boolean; }

function ChallengeRanking({ quizId }: { quizId: string }) {
  const [district, setDistrict] = useState('');
  const ranking = useResource<{ total: number; top: RankedLearner[]; mine: RankedLearner | null }>(withQuery(`/quizzes/${segment(quizId)}/ranking`, { district }));
  return <section className="card block">
    <h2>Challenge ranking</h2>
    <label className="field filter-field"><span>District</span>
      <select value={district} onChange={(event) => setDistrict(event.target.value)}>
        <option value="">All districts</option>{keralaDistricts.map((name) => <option key={name}>{name}</option>)}
      </select>
    </label>
    <PendingState result={ranking} />
    {ranking.data && <>
      <p>{ranking.data.mine ? `Your rank ${ranking.data.mine.rank} of ${ranking.data.total}` : `${ranking.data.total} ranked learners`}</p>
      {ranking.data.top.length ? <ol className="clean-list" aria-label="Top learners">
        {ranking.data.top.map((row) => <li className="list-row" key={row.rank}>
          <span className="tag">#{row.rank}</span><strong>{row.me ? 'You' : row.name}</strong>
          <span className="push">{row.score} pts{row.timeTakenSec == null ? '' : ` · ${row.timeTakenSec}s`}</span>
        </li>)}
      </ol> : <p className="muted">Completed first attempts will appear here.</p>}
    </>}
  </section>;
}

function FinalPlan({ slug }: { slug: string }) {
  const { api } = useData();
  const queries = useQueryClient();
  const plan = useMutation({
    mutationFn: () => api.request<{ added: number }>('/me/coach/final-plan', { method: 'POST', body: { trackSlug: slug } }),
    onSuccess: () => Promise.all(['/planner', '/me/today'].map((key) => queries.invalidateQueries({ queryKey: [key] }))),
  });
  return <section className="card block">
    <h2>30-day revision plan</h2>
    <p>Add chapter review and full-paper sessions to your study planner. Generating a plan replaces unfinished sessions from your previous exam revision plan.</p>
    <div><button type="button" className="button" disabled={plan.isPending}
      onClick={() => plan.mutate()}>{plan.isPending ? 'Adding sessions…' : 'Add revision plan'}</button></div>
    {plan.error && <ErrorState error={plan.error} />}
    {plan.data && <p role="status">{plan.data.added ? `${plan.data.added} study sessions added. ` : 'No new study sessions added. '}<Link className="text-link" to="/planner">Open planner</Link></p>}
  </section>;
}

const grades = [[90, 'A+'], [80, 'A'], [70, 'B+'], [60, 'B']] as const;

function MarksAndTargets({ track }: { track: TrackDetail }) {
  const copy = useCopy();
  const profile = useProfile();
  const coach = useResource<{ subjects: { subjectId: string; accuracy: number }[] }>('/me/coach');
  const [marks, setMarks] = useState({ theory: '80', internalMax: '20', internal: '20', target: '90' });
  const [theory, internalMax, internal, target] = [marks.theory, marks.internalMax, marks.internal, marks.target]
    .map((value) => value.trim() ? Number(value) : NaN);
  const valid = [theory, internalMax, internal, target].every(Number.isInteger) && theory > 0 && theory <= 999 &&
    internalMax >= internal && internalMax <= 999 && internal >= 0 && target >= 1 && target <= 100;
  const needed = Math.max(0, Math.ceil((target * (theory + internalMax) - internal * 100) / 100));
  return <div className="two-column">
    <section className="card block">
      <h2>Marks calculator</h2>
      {([['theory', 'Maximum theory marks', 1], ['internalMax', 'Maximum internal and practical marks', 0], ['internal', 'Expected internal and practical marks', 0], ['target', 'Target percentage', 1]] as const).map(([key, label, min]) => (
        <label className="field" key={key}><span>{label}</span><input type="number" min={min} max={key === 'target' ? 100 : 999}
          value={marks[key]} onChange={(event) => setMarks({ ...marks, [key]: event.target.value })} /></label>
      ))}
      <p role="status">{!valid ? 'Check the marks and target entered.' : needed > theory ? 'Your target is out of reach with these internal marks.' : `You need ${needed} of ${theory} theory marks to reach ${target}%.`}</p>
    </section>
    <section className="card block">
      <h2>Subject targets</h2>
      <PendingState result={coach} />
      {profile.data && coach.data && (track.subjects.length ? track.subjects.map((subject) => (
        <SubjectTarget key={`${profile.data.id}/${subject.id}`} storageKey={`sargow.learner.target.${profile.data.id}.${subject.id}`} name={copy(subject.name)}
          accuracy={coach.data.subjects.find((row) => row.subjectId === subject.id)?.accuracy} />
      )) : <p className="muted">This course has no published subjects.</p>)}
    </section>
  </div>;
}

function SubjectTarget({ storageKey, name, accuracy }: { storageKey: string; name: string; accuracy?: number }) {
  const [target, setTarget] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(storageKey));
      return grades.find(([percent]) => percent === saved)?.[0] ?? 90;
    } catch { return 90; }
  });
  return <div className="stack">
    <label className="field"><span>{name}</span><select value={target} onChange={(event) => {
      const next = grades.find(([percent]) => percent === Number(event.target.value))?.[0] ?? 90;
      setTarget(next);
      try { localStorage.setItem(storageKey, String(next)); } catch { /* Keep the preference for this visit. */ }
    }}>{grades.map(([percent, grade]) => <option value={percent} key={percent}>{grade} ({percent}%)</option>)}</select></label>
    <small className="muted">{accuracy == null ? 'Practice accuracy will appear after you answer questions.' : `${accuracy}% practice accuracy · ${accuracy >= target ? 'target reached' : `${target - accuracy} percentage points to go`}`}</small>
  </div>;
}
