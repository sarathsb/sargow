import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Atom, BookOpen, BookText, CalendarDays, ClipboardCheck, Compass, Download, FileText,
  Gamepad2, GraduationCap, Lightbulb, Percent, Ruler, Sigma, Timer, UserRound, Search, Sparkles, Trophy, Zap,
} from 'lucide-react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { segment, withQuery } from './api';
import { useCopy, useData, useResource } from './data';
import { RichText } from './rich-text';
import type { Localized } from './types';
import { Empty, ErrorState, IconTile, PageHeading, PendingState, SectionHeading, titleCase } from './ui';

const tools = [
  ['/exam-prep', 'Exam prep', 'Find past papers and essential topics.', GraduationCap, 'purple'],
  ['/revision', 'Revision cards', 'Review cards when they are due.', BookOpen, 'teal'],
  ['/mistakes', 'Mistake book', 'Practise questions you missed.', ClipboardCheck, 'blue'],
  ['/coach', 'Study coach', 'See which topics need your attention.', Sparkles, 'purple'],
  ['/mithru', 'Ask Mithru', 'Find study notes and past questions for a doubt.', Lightbulb, 'warm'],
  ['/study-plan', 'Study plan', 'Plan your chapters before exam day.', CalendarDays, 'blue'],
  ['/exam-notices', 'Exam notices', 'Follow exam dates and updates.', CalendarDays, 'teal'],
  ['/dictionary', 'Dictionary', 'Look up English words.', BookText, 'teal'],
  ['/tools/lookups', 'Reference lookups', 'Find books, compounds, historical events, and science pictures.', Search, 'blue'],
  ['/tools/word', 'Word of the day', 'Learn one new English word each day.', BookText, 'purple'],
  ['/tools/elements', 'Periodic table', 'Find an element’s symbol, mass and valency.', Atom, 'teal'],
  ['/tools/formulas', 'Formula finder', 'Search maths, physics and chemistry formulas.', Sigma, 'blue'],
  ['/tools/units', 'Unit converter', 'Convert length, mass, speed and temperature.', Ruler, 'teal'],
  ['/tools/percentage', 'Percentage and grade', 'Turn marks into a percentage and grade.', Percent, 'purple'],
  ['/tools/age', 'Age on a date', 'Check your age for a PSC notification.', UserRound, 'blue'],
  ['/tools/drill', 'Mental maths drill', 'Answer ten quick sums against the clock.', Timer, 'warm'],
  ['/arcade', 'Games', 'Take a short break with six learning games.', Gamepad2, 'purple'],
  ['/downloads', 'Downloads', 'Open quizzes saved for offline use.', Download, 'blue'],
  ['/badges', 'Badges', 'See what you’ve earned by studying.', Trophy, 'warm'],
] as const;

export function StudyTools() {
  return <>
    <PageHeading title="Study tools" />
    <div className="tile-grid">{tools.map(([to, title, detail, icon, tone]) =>
      <Link to={to} className="card tile-link" key={to}>
        <IconTile icon={icon} tone={tone} /><h2>{title}</h2><p>{detail}</p>
      </Link>)}</div>
  </>;
}

type DoubtResults = {
  materials: { id: string; title: Localized; kind: string; isPremium: boolean }[];
  questions: { id: string; stem: Localized; explanation: Localized; year: number; locked: boolean }[];
};
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

export function Mithru() {
  const { preview } = useData();
  const [params] = useSearchParams();
  const { pathname, search } = useLocation();
  const topicId = params.get('topicId') ?? '';
  const trackSlug = params.get('trackSlug') ?? '';
  const chapter = uuid.test(topicId) && trackSlug ? `/chapter/${segment(trackSlug)}/${segment(topicId)}` : '';
  const [query, setQuery] = useState('');
  const copy = useCopy();
  const result = useResource<DoubtResults>(withQuery('/search/doubt', { q: query, topicId: uuid.test(topicId) ? topicId : undefined }), !preview && Boolean(query));
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get('question')).trim();
    if (!value) return;
    if (value === query) void result.refetch();
    else setQuery(value);
  }
  return <>
    <PageHeading title="Ask Mithru" subtitle="Find published study material, past questions, and explanations."
      back={chapter ? { label: 'Back to chapter', to: chapter } : { label: 'Study tools', to: '/tools' }} />
    {preview ? <Empty icon={Lightbulb} title="Sign in to ask Mithru"
      action={<Link className="button" to="/sign-in" state={{ next: `${pathname}${search}` }}>Sign in</Link>} /> : <>
      <form className="card form-card" onSubmit={submit}>
        <label className="field"><span>What are you studying?</span>
          <textarea name="question" rows={3} maxLength={500} required placeholder="For example, why does the moon have phases?" />
        </label>
        <div><button className="button" disabled={result.isFetching}><Search size={17} />Find study material</button></div>
      </form>
      {query && <PendingState result={result} />}
      {result.data && (!result.data.materials.length && !result.data.questions.length
        ? <Empty icon={Search} title="No study material matched" detail="Try a keyword from the topic you are studying." />
        : <div className="two-column">
          <section><SectionHeading title="Study material" />
            {result.data.materials.length ? <div className="card list">{result.data.materials.map((item) => (
              <Link className="list-row" to={`/materials/${segment(item.id)}`} key={item.id}>
                <IconTile icon={FileText} /><div><strong>{copy(item.title, 'Study material')}</strong><small>{titleCase(item.kind)}</small></div>
                {item.isPremium && <span className="tag push">Premium</span>}
              </Link>
            ))}</div> : <Empty title="No matching material" />}
          </section>
          <section><SectionHeading title="Past questions" />
            {result.data.questions.length ? <div className="stack">{result.data.questions.map((item) => (
              <article className="card block" key={item.id}><small className="muted">{item.year}</small>
                <RichText value={copy(item.stem)} />
                {item.locked ? <Link className="text-link" to="/premium">Unlock the explanation</Link> : <RichText value={copy(item.explanation)} />}
              </article>
            ))}</div> : <Empty title="No matching past questions" />}
          </section>
        </div>)}
    </>}
  </>;
}

type CoachTopic = { topicId: string; name: Localized; subjectName: Localized; trackSlug: string; accuracy: number | null; mistakesDue: number; idleDays: number };
type CoachWeek = { minutes: number; questions: number; accuracy: number | null };
type CoachSummary = {
  focus: CoachTopic[];
  forgotten: CoachTopic[];
  subjects: { subjectId: string; name: Localized; accuracy: number; level: string; practised: number; total: number }[];
  week: { current: CoachWeek; previous: CoachWeek };
};

export function StudyCoach() {
  const { api, preview } = useData();
  const queries = useQueryClient();
  const copy = useCopy();
  const coach = useResource<CoachSummary>('/me/coach', !preview);
  const plan = useMutation({
    mutationFn: () => api.request<{ added: number }>('/me/coach/week-plan', { method: 'POST' }),
    onSuccess: () => Promise.all(['/planner', '/me/today', '/home'].map((key) => queries.invalidateQueries({ queryKey: [key] }))),
  });
  const data = coach.data;
  return <>
    <PageHeading title="Study coach" back={{ label: 'Study tools', to: '/tools' }} />
    {preview ? <Empty icon={Compass} title="Sign in to see your study recommendations"
      action={<Link className="button" to="/sign-in" state={{ next: '/coach' }}>Sign in</Link>} /> : <>
      <PendingState result={coach} />
      {data && <>
        <div className="two-column">
          <section className="card block"><h2>Last 7 days</h2><WeeklyActivity week={data.week.current} /></section>
          <section className="card block"><h2>Previous 7 days</h2><WeeklyActivity week={data.week.previous} /></section>
        </div>
        <section>
          <SectionHeading title="Chapters to focus on" action={Boolean(data.focus.length) &&
            <button className="button" type="button" disabled={plan.isPending} onClick={() => plan.mutate()}><CalendarDays size={17} />Add a 7-day plan</button>} />
          {plan.error && <ErrorState error={plan.error} />}
          {plan.data && <p className="notice" role="status">{plan.data.added
            ? `${plan.data.added} ${plan.data.added === 1 ? 'task' : 'tasks'} added. ` : 'No new tasks were needed. '}<Link to="/planner">Open planner</Link></p>}
          <CoachTopics topics={data.focus} empty="Continue practising to get chapter recommendations" />
        </section>
        <section><SectionHeading title="Chapters to revisit" /><CoachTopics topics={data.forgotten} empty="No chapters to revisit yet" revisit /></section>
        <section><SectionHeading title="Subject strengths" />
          {data.subjects.length ? <div className="card list">{data.subjects.map((subject) =>
            <div className="list-row" key={subject.subjectId}><IconTile icon={Zap} />
              <div><strong>{copy(subject.name, 'Subject')}</strong><small>{subject.practised} of {subject.total} chapters practised</small></div>
              <span className="tag push">{subject.accuracy}% · {subject.level === 'UNKNOWN' ? 'Early results' : titleCase(subject.level)}</span>
            </div>)}</div> : <Empty title="No subject data yet" />}
        </section>
      </>}
    </>}
  </>;
}

function WeeklyActivity({ week }: { week: CoachWeek }) {
  return <p>{week.minutes} minutes · {week.questions} answers{week.accuracy != null && ` · ${week.accuracy}% accuracy`}</p>;
}

function CoachTopics({ topics, empty, revisit }: { topics: CoachTopic[]; empty: string; revisit?: boolean }) {
  const copy = useCopy();
  return topics.length ? <div className="card list">{topics.map((topic) =>
    <Link className="list-row" key={topic.topicId} to={`/chapter/${segment(topic.trackSlug)}/${segment(topic.topicId)}`}>
      <IconTile icon={BookOpen} /><div><strong>{copy(topic.name, 'Chapter')}</strong><small>{copy(topic.subjectName)}</small></div>
      <span className="tag push">{revisit ? `${topic.idleDays} days since practice`
        : topic.mistakesDue ? `${topic.mistakesDue} to review` : `${topic.accuracy}% accuracy`}</span>
    </Link>)}</div> : <Empty icon={BookOpen} title={empty} />;
}
