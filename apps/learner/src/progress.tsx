import { useState } from 'react';
import { ChartNoAxesCombined, Clock3, Flame, Target, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import { segment, withQuery } from './api';
import { dateLabel, useCopy, useData, useProfile, useResource } from './data';
import type { Progress as Overview, Rank } from './types';
import { Empty, FilterGroup, IconTile, PageHeading, PendingState, SectionHeading, titleCase } from './ui';

export function Progress() {
  const progress = useResource<Overview>('/progress');
  const copy = useCopy();
  const data = progress.data;
  const stats = data && [
    { title: 'Current streak', value: `${data.streak?.currentStreak ?? 0} days`, icon: Flame, tone: 'warm' },
    { title: 'Practice this week', value: `${data.weeklyMinutes} min`, icon: Clock3, tone: 'blue' },
    { title: 'Practice accuracy', value: data.accuracy == null ? '—' : `${data.accuracy}%`, icon: Target, tone: 'teal' },
    { title: 'Total XP', value: (data.xp?.totalXp ?? 0).toLocaleString('en-IN'), icon: Trophy, tone: 'purple' },
  ];
  return <>
    <PageHeading title="My progress" subtitle="Review your practice history and see which topics need more attention."
      action={<Link className="button secondary" to="/leaderboard"><Trophy size={17} />Leaderboard</Link>} />
    <PendingState result={progress} />
    {data && <>
      <div className="stat-grid">{stats?.map(({ title, value, icon, tone }) => (
        <div className="stat card" key={title}><IconTile icon={icon} tone={tone} />
          <div><span className="stat-label">{title}</span><div className="stat-number">{value}</div></div>
        </div>
      ))}</div>
      <div className="two-column">
        <section>
          <SectionHeading title="Topic accuracy" />
          {data.topicProgress.length ? (
            <div className="card list">{data.topicProgress.map((item) => (
              <Link className="list-row topic-progress" key={item.topicId} to={`/chapter/${segment(item.topic.subject.exam.slug)}/${segment(item.topicId)}`}>
                <IconTile icon={Target} tone={Number(item.accuracy) < 60 ? 'warm' : 'teal'} />
                <div><strong>{copy(item.topic.name)}</strong><small>{item.questionsAttempted} questions answered</small>
                  <progress className="progress-bar" max={100} value={Number(item.accuracy)} aria-label={`${copy(item.topic.name)} accuracy`} />
                </div>
                <strong className="push">{Number(item.accuracy).toFixed(0)}%</strong>
              </Link>
            ))}</div>
          ) : <Empty icon={ChartNoAxesCombined} title="No topic progress yet" detail="Complete a quiz to see your topic accuracy here." />}
        </section>
        <section>
          <SectionHeading title="Recent attempts" action={<Link className="text-link" to="/practice">Practise</Link>} />
          {data.recentAttempts.length ? <div className="card list">{data.recentAttempts.map((item) => {
            const target = item.mockTestId ? `/practice/mock/${segment(item.mockTestId)}` : item.quizId ? `/practice/quiz/${segment(item.quizId)}` : null;
            const label = <><div><strong>{titleCase(item.type)}</strong><small>{dateLabel(item.submittedAt)}</small></div>
              <span className="tag push">{item.score ?? '—'} / {item.maxScore ?? '—'} marks</span></>;
            return target ? <Link className="list-row" key={item.id} to={`${target}/attempts/${segment(item.id)}/review`}>{label}</Link>
              : <div className="list-row" key={item.id}>{label}</div>;
          })}</div> : <Empty icon={Clock3} title="No recent attempts" action={<Link className="button secondary" to="/practice">Find a quiz</Link>} />}
        </section>
      </div>
    </>}
  </>;
}

const periods = [['daily', 'Today'], ['weekly', 'This week'], ['monthly', 'This month'], ['all_time', 'All time']] as const;
type Period = typeof periods[number][0];
export function Leaderboard() {
  const [period, setPeriod] = useState<Period>('weekly');
  const rankings = useResource<Rank[]>(withQuery('/leaderboard', { period }));
  const profile = useProfile();
  const { preview } = useData();
  return <>
    <PageHeading title="Leaderboard" subtitle="Compare practice scores over a day, week or month." />
    <FilterGroup items={periods} value={period} onChange={setPeriod} label="Ranking period" />
    <PendingState result={rankings} />
    {rankings.data && (rankings.data.length ? <div className="card list">
      {rankings.data.map((item) => (
        <div className="list-row" key={item.userId}>
          <span className={`rank-chip ${item.rank === 1 ? 'first' : ''}`}>{item.rank}</span>
          <strong>{item.userId === profile.data?.id ? 'You' : preview ? item.user?.displayName ?? 'Learner' : `Learner #${item.rank}`}</strong>
          <span className="tag push">{Number(item.score).toLocaleString('en-IN')} points</span>
        </div>
      ))}
    </div> : <Empty icon={Trophy} title="No rankings for this period" />)}
  </>;
}
