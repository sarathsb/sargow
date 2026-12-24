import { useState } from 'react';
import { Award, ChartNoAxesCombined, Clock3, Flame, Medal, ScrollText, Share2, Target, Trophy } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { segment, withQuery } from './api';
import { dateLabel, useCopy, useData, useProfile, useResource } from './data';
import type { Page, Progress as Overview, Rank, Track } from './types';
import { Empty, ErrorState, FilterGroup, IconTile, PageHeading, PendingState, SectionHeading, titleCase } from './ui';
import { Avatar } from './avatar';
import { keralaDistricts } from './rewards';
import { shareText } from './share';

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
      action={<div className="button-row"><Link className="button secondary" to="/badges"><Award size={17} />Badges</Link>
        <Link className="button secondary" to="/certificates"><ScrollText size={17} />Certificates</Link>
        <Link className="button secondary" to="/leaderboard"><Trophy size={17} />Leaderboard</Link></div>} />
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
type RankingPreferences = { leaderboardNickname?: string | null; district?: string | null };
type Ranking = Omit<Rank, 'user'> & { me?: boolean; user?: { displayName: string | null; avatar?: string | null } | null };

export function Leaderboard() {
  const [period, setPeriod] = useState<Period>('weekly');
  const [district, setDistrict] = useState('');
  const [examId, setExamId] = useState('');
  const [editing, setEditing] = useState(false);
  const [shared, setShared] = useState(false);
  const profile = useProfile();
  const { preview } = useData();
  const copy = useCopy();
  const rankings = useResource<Ranking[]>(withQuery('/leaderboard', { period, district, examId }));
  const tracks = useResource<Page<Track>>('/exams?limit=100', !preview);
  const preferences = useResource<RankingPreferences>('/users/me/preferences', !preview && editing);
  const own = rankings.data?.find((row) => row.me || row.userId === profile.data?.id);
  const share = useMutation({
    mutationFn: (rank: Ranking) => {
      const location = district ? ` in ${district}` : '';
      const label = periods.find(([key]) => key === period)?.[1];
      const text = `I placed #${rank.rank}${location} on the Sargow leaderboard · ${label} · ${Number(rank.score).toLocaleString('en-IN')} points.`;
      return shareText(text);
    },
    onSuccess: setShared,
  });
  function resetShare() {
    setShared(false);
    share.reset();
  }
  return <div className="stack">
    <PageHeading title="Leaderboard" subtitle="Compare practice scores over a day, week or month."
      action={<div className="button-row"><Link className="button secondary" to="/league"><Medal size={17} />Weekly league</Link>
        <Link className="button secondary" to="/badges"><Award size={17} />Badges</Link>
        {!preview && <button className="button secondary" type="button" aria-expanded={editing} onClick={() => setEditing(!editing)}>Ranking settings</button>}
      </div>} />
    {editing && <><PendingState result={preferences} />{preferences.data && <RankingSettings preferences={preferences.data} />}</>}
    {!preview && <div className="plan-input-grid">
      <label className="field"><span>District</span><select value={district} onChange={(event) => { setDistrict(event.currentTarget.value); resetShare(); }}>
        <option value="">All districts</option>{keralaDistricts.map((item) => <option key={item}>{item}</option>)}
      </select></label>
      {tracks.data && <label className="field"><span>Course or exam</span><select value={examId} onChange={(event) => { setExamId(event.currentTarget.value); resetShare(); }}>
        <option value="">All courses</option>{tracks.data.items.map((item) => <option key={item.id} value={item.id}>{copy(item.name, item.slug)}</option>)}
      </select></label>}
      {tracks.error && <ErrorState error={tracks.error} retry={() => { void tracks.refetch(); }} />}
    </div>}
    <FilterGroup items={periods} value={period} onChange={(value) => { setPeriod(value); resetShare(); }} label="Ranking period" />
    <PendingState result={rankings} />
    {!preview && own && <div className="button-row"><button className="button secondary" type="button" disabled={share.isPending} onClick={() => share.mutate(own)}><Share2 size={17} />Share my rank</button>
      {shared && <span role="status" className="success-text">Rank copied.</span>}
    </div>}
    {share.error && <ErrorState error={share.error} />}
    {rankings.data && (rankings.data.length ? <div className="card list">
      {rankings.data.map((item) => (
        <div className="list-row" key={item.userId}>
          <span className={`rank-chip ${item.rank === 1 ? 'first' : ''}`}>{item.rank}</span>
          <Avatar id={item.user?.avatar} />
          <strong>{item.me || item.userId === profile.data?.id ? 'You' : item.user?.displayName || 'Learner'}</strong>
          <span className="tag push">{Number(item.score).toLocaleString('en-IN')} points</span>
        </div>
      ))}
    </div> : <Empty icon={Trophy} title="No rankings for this period" />)}
  </div>;
}

function RankingSettings({ preferences }: { preferences: RankingPreferences }) {
  const { api } = useData();
  const queries = useQueryClient();
  const save = useMutation({
    mutationFn: (body: RankingPreferences) => api.request('/users/me/preferences', { method: 'PATCH', body }),
    onSuccess: () => Promise.all(['/users/me', '/users/me/preferences', '/leaderboard'].map((key) => queries.invalidateQueries({ queryKey: [key] }))),
  });
  return <form className="card form-card" onSubmit={(event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    save.mutate({ leaderboardNickname: String(data.get('nickname') ?? '').trim() || null, district: String(data.get('district') ?? '') || null });
  }}>
    <h2>Ranking settings</h2>
    <label className="field"><span>Leaderboard nickname</span><input name="nickname" defaultValue={preferences.leaderboardNickname ?? ''} maxLength={40} autoComplete="off" />
      <small className="muted">For learners under 18, the leaderboard shows their nickname. Leave this blank to appear as Learner.</small>
    </label>
    <label className="field"><span>Join a district leaderboard</span><select name="district" defaultValue={preferences.district ?? ''}>
      <option value="">No district</option>{keralaDistricts.map((item) => <option key={item}>{item}</option>)}
    </select></label>
    {save.error && <ErrorState error={save.error} />}
    {save.isSuccess && <p className="success-text" role="status">Ranking settings saved.</p>}
    <div><button className="button" type="submit" disabled={save.isPending}>Save settings</button></div>
  </form>;
}
