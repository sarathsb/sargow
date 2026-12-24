import {
  BookOpen, CalendarDays, Check, Circle, Clock3, Flame, GraduationCap, Medal, Play, Target, Trophy, Video, Zap,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { segment } from './api';
import { dateLabel, learningPath, readChapter, useCopy, useData, useProfile, useResource } from './data';
import { demoChapter } from './demo';
import { FamilyWelcome, useRoles } from './family-views';
import { DiaryShortcut } from './habits';
import { HomeBanners } from './learner-support';
import { liveClassesLaunched } from './live-gate';
import { ExamCountdown, FactOfTheDay } from './home-cards';
import { StudyPlanShortcut } from './study-plan';
import type { Dashboard, Progress, Today } from './types';
import { Empty, ErrorState, IconTile, PageHeading, PendingState, SectionHeading, titleCase } from './ui';
import books from './assets/study-books.jpg';

export function Home() {
  const { api, preview } = useData();
  const roles = useRoles();
  const copy = useCopy();
  const profile = useProfile();
  const dashboard = useResource<Dashboard>('/home');
  const today = useResource<Today>('/me/today');
  const progress = useResource<Progress>('/progress');
  const queries = useQueryClient();
  const done = useMutation({
    mutationFn: (id: string) => api.request(`/planner/${segment(id)}/done`, { method: 'PATCH' }),
    onSuccess: () => Promise.all([
      queries.invalidateQueries({ queryKey: ['/planner'] }),
      queries.invalidateQueries({ queryKey: ['/me/today'] }),
      ...['/me/study-plan', '/me/study-plan/week', '/me/study-plan/chapters'].map((key) => queries.invalidateQueries({ queryKey: [key] })),
    ]),
  });

  const firstName = (profile.data?.displayName ?? dashboard.data?.learner.displayName)?.trim().split(/\s+/)[0];
  const last = (profile.data && readChapter(profile.data.id)) || (preview ? demoChapter : null);
  const studyHref = last ? `/chapter/${segment(last.track)}/${segment(last.id)}` : '/learn';
  const currentQuiz = dashboard.data?.dailyQuiz;
  const currentLog = today.data?.log;
  const tasks = today.data?.tasks ?? [];
  const due = tasks.filter((task) => task.kind !== 'SUGGESTED');
  const completed = due.filter((task) => task.status === 'DONE').length;
  const target = dashboard.data?.dailyGoalMinutes ?? profile.data?.preference?.dailyStudyTargetMin;
  const minutes = currentLog?.activeMinutes;
  const currentStreak = today.data?.streak ?? dashboard.data?.learner.streak;
  const xp = dashboard.data?.learner.xp ?? progress.data?.xp?.totalXp;
  const accuracy = progress.data?.accuracy;
  const actions = [
    {
      icon: GraduationCap, tone: 'blue', title: 'Explore lessons',
      detail: 'Find your class, pick a subject and open a chapter.', path: '/learn', label: 'Browse lessons',
    },
    {
      icon: Zap, tone: 'purple', title: currentQuiz ? 'Daily quiz' : 'Practice quizzes',
      detail: currentQuiz ? copy(currentQuiz.title) : 'Review what you know with chapter quizzes and mock tests.',
      path: currentQuiz ? `/practice/quiz/${segment(currentQuiz.id)}` : '/practice',
      label: currentQuiz ? 'Open daily quiz' : 'Browse practice',
    },
    preview || liveClassesLaunched ? {
      icon: Video, tone: 'teal', title: 'Live classes',
      detail: 'Join a group class or find a tutor for one-to-one help.', path: '/classes', label: 'View classes',
    } : {
      icon: Medal, tone: 'teal', title: 'Weekly league',
      detail: 'See where this week’s XP places you, or challenge a friend to a battle.', path: '/league', label: 'Open league',
    },
  ];

  return <>
    <FamilyWelcome />
    <PageHeading title={firstName ? `Welcome back, ${firstName}.` : 'Your study space'}
      action={<span className="date-chip"><CalendarDays size={17} />{dateLabel(new Date(), { weekday: 'short', month: 'short', day: 'numeric' })}</span>} />
    {dashboard.error && <ErrorState error={dashboard.error} retry={() => { void dashboard.refetch(); }} />}
    {!preview && profile.data && !profile.data.preference?.onboardingCompleted && <p className="notice">Set your course, language and daily study goal. <Link to="/settings">Finish setting up</Link></p>}
    {roles.data?.limited && <p className="notice">{roles.data.needsBirthYear ? <>Add your birth year to check eligibility for age-restricted features. <Link to="/settings">Open settings</Link></>
      : <>Some features need parental consent. <Link to="/family">Open family settings</Link></>}</p>}
    <HomeBanners />
    <div className="dashboard-feature">
      <section className="study-hero" aria-labelledby="continue-heading">
        <img src={books} alt="" className="hero-art" width="1672" height="941" fetchPriority="high" />
        <div className="hero-content">
          <div className="hero-label"><BookOpen size={17} />{last ? 'Continue learning' : 'Your next lesson'}</div>
          <h2 id="continue-heading">{last ? copy(last.title) : 'Find your next chapter'}</h2>
          <p>{last ? [copy(last.subject), copy(last.trackTitle)].filter(Boolean).join('  ·  ') : 'Choose a class or exam and start with a topic that matters to you.'}</p>
          <Link to={studyHref} className="button hero-button"><Play size={17} />{last ? 'Resume chapter' : 'Explore lessons'}</Link>
        </div>
      </section>
      <section className="today-panel card" aria-labelledby="today-heading">
        <div className="today-header"><div><span className="today-icon"><CalendarDays size={19} /></span><h2 id="today-heading">Today’s plan</h2></div>
          {today.data && due.length > 0 && <span className={`tag ${completed === due.length ? 'success' : ''}`}>{completed}/{due.length} done</span>}
        </div>
        {today.data && due.length > 0 && <div className="plan-meter" role="progressbar" aria-label="Tasks completed" aria-valuemin={0} aria-valuemax={due.length} aria-valuenow={completed}>
          <div className="plan-meter-fill" style={{ width: `${completed * 100 / due.length}%` }} />
        </div>}
        <PendingState result={today} />
        {today.data && (tasks.length ? <ul className="today-list">{tasks.slice(0, 4).map((task) => (
          <li key={task.id} className={task.status === 'DONE' ? 'task-done' : ''}>
            {task.kind === 'PLANNER' && task.status !== 'DONE' ? (
              <button type="button" className="task-check" aria-label={`Mark ${task.title} done`}
                disabled={done.isPending} onClick={() => done.mutate(task.id)}><Circle size={20} /></button>
            ) : <span className="task-check" aria-hidden>{task.status === 'DONE' ? <Check size={19} /> : <Circle size={19} />}</span>}
            {task.kind === 'TEST' || task.kind === 'HOMEWORK'
              ? <Link to={task.orgId ? `/institute/${segment(task.orgId)}/${task.kind === 'TEST' ? 'exams' : 'assignments'}/${segment(task.id)}` : '/institute'}>
                {task.title}<small>{task.status === 'OVERDUE' ? 'Overdue' : task.kind === 'TEST' ? 'Institute exam' : 'Institute assignment'}</small></Link>
              : <Link to={learningPath(task.route) ?? (task.kind === 'PLANNER' ? '/planner' : '/learn')}>
                {copy({ en: task.title, ml: task.titleMl })}<small>{task.status === 'DONE' ? 'Completed' : task.dueAt ? dateLabel(task.dueAt, { timeStyle: 'short' }) : titleCase(task.kind)}</small>
              </Link>}
          </li>
        ))}</ul> : <Empty title="Nothing scheduled" detail="Add a study task to plan your day." />)}
        {done.error && <ErrorState error={done.error} />}
        <Link to="/planner" className="button secondary plan-button">Open study planner</Link>
      </section>
      <div className="stat-grid" aria-label="Study at a glance">
        <Stat icon={Flame} tone="warm" label="Study streak" value={currentStreak == null ? '—' : `${currentStreak} ${currentStreak === 1 ? 'day' : 'days'}`} />
        <Stat icon={Clock3} tone="blue" label="Study time today" value={minutes == null ? '—' : `${minutes} min`} note={target == null ? undefined : `of ${target} min`} />
        <Stat icon={Target} tone="teal" label="Practice accuracy" value={accuracy == null ? '—' : `${accuracy}%`} />
        <Stat icon={Trophy} tone="purple" label="Total XP" value={xp == null ? '—' : xp.toLocaleString('en-IN')} />
      </div>
    </div>

    <div className="dashboard-grid">
      <section className="steps-section">
        <SectionHeading title="Study tools" action={<Link to="/tools" className="text-link">All study tools</Link>} />
        <div className="steps-grid">
          {actions.map(({ icon, tone, title, detail, path, label }) => (
            <Link className={`action-card tone-${tone}`} to={path} key={title}>
              <IconTile icon={icon} tone={tone} />
              <h3>{title}</h3>
              <p>{detail}</p>
              <span className="action-label">{label}</span>
            </Link>
          ))}
        </div>
      </section>
      <div className="dashboard-side">
        <FactOfTheDay />
        <StudyPlanShortcut />
        <ExamCountdown />
        {Boolean(dashboard.data?.weakTopics.length) && <section>
          <SectionHeading title="Topics to revisit" action={<Link className="text-link" to="/progress">My progress</Link>} />
          <div className="card list">
            {dashboard.data?.weakTopics.slice(0, 3).map((topic) => (
              <Link className="list-row" key={topic.topicId} to={`/chapter/${segment(topic.examSlug)}/${segment(topic.topicId)}`}>
                <IconTile icon={Target} tone="teal" /><strong>{copy(topic.name)}</strong><span className="push muted">{topic.accuracy}% accuracy</span>
              </Link>
            ))}
          </div>
        </section>}
        <DiaryShortcut />
      </div>
    </div>
    {progress.error && <ErrorState error={progress.error} retry={() => { void progress.refetch(); }} />}
  </>;
}

function Stat({ icon, tone, label, value, note }: {
  icon: typeof Flame; tone: string; label: string; value: string; note?: string;
}) {
  return <div className={`stat card tone-${tone}`}>
    <IconTile icon={icon} tone={tone} />
    <div><span className="stat-label">{label}</span><div className="stat-number">{value}{note && <small>{note}</small>}</div></div>
  </div>;
}
