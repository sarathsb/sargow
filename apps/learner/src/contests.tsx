import { useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Medal, RefreshCw, Swords } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { segment } from './api';
import { Avatar } from './avatar';
import { dateTime, useCopy, useData, useResource } from './data';
import { CopyButton, ShareButton } from './share';
import type { Page, Track } from './types';
import { Empty, ErrorState, IconTile, PageHeading, PendingState, SectionHeading, SignInPrompt, titleCase } from './ui';

interface LeagueWeek {
  tier: string;
  joined: boolean;
  myXp: number;
  myRank: number | null;
  endsAt: string;
  up: number;
  down: number;
  minXpToPromote: number;
  lastWeek: { outcome: string | null } | null;
  standings: { rank: number; name: string; avatar: string | null; xp: number; me: boolean; zone: 'PROMOTE' | 'DEMOTE' | null }[];
}
const outcomes: Record<string, string> = {
  PROMOTED: 'You moved up last week.', DEMOTED: 'You moved down last week.', STAYED: 'You kept your tier last week.',
};

export function timeRemaining(endsAt: string, now = Date.now()) {
  const hours = Math.floor((Date.parse(endsAt) - now) / 3_600_000);
  if (hours < 0) return 'Ending now';
  if (hours < 1) return 'Less than an hour left';
  return hours >= 24 ? `${Math.floor(hours / 24)}d ${hours % 24}h left` : `${hours}h left`;
}

export function League() {
  const { preview } = useData();
  const result = useResource<LeagueWeek>('/leagues/me', !preview);
  const week = result.data;
  return <>
    <PageHeading title="Weekly league" subtitle="Your group is ranked by the XP you earn from Monday to Sunday."
      back={{ to: '/leaderboard', label: 'Leaderboard' }}
      action={<Link className="button secondary" to="/battles"><Swords size={17} />Quiz battles</Link>} />
    {preview ? <SignInPrompt icon={Medal} title="Sign in to join a weekly league" /> : <PendingState result={result} />}
    {week && <>
      <section className="card block result-summary">
        <IconTile icon={Medal} tone="warm" />
        <div><h2>{titleCase(week.tier)} league</h2>
          <p className="muted">{week.myXp} XP this week{week.myRank != null && ` · Rank ${week.myRank}`}</p></div>
        <span className="tag push">{timeRemaining(week.endsAt)}</span>
      </section>
      {week.lastWeek?.outcome && outcomes[week.lastWeek.outcome] && <p className="notice">{outcomes[week.lastWeek.outcome]}</p>}
      {week.joined ? <>
        <SectionHeading title="Your group" />
        {(week.up > 0 || week.down > 0) && <p className="muted league-rule">
          {week.up > 0 && `Top ${week.up} move up with at least ${week.minXpToPromote} XP. `}{week.down > 0 && `Bottom ${week.down} move down.`}
        </p>}
        <div className="card list">{week.standings.map((row) => (
          <div className="list-row" key={row.rank} aria-current={row.me || undefined}>
            <span className={`rank-chip ${row.rank === 1 ? 'first' : ''}`}>{row.rank}</span>
            <Avatar id={row.avatar} fallback="🙂" />
            <strong>{row.me ? 'You' : row.name}</strong>
            {row.zone === 'PROMOTE' && <span className="tag success"><ArrowUp size={13} />Moving up</span>}
            {row.zone === 'DEMOTE' && <span className="tag warn"><ArrowDown size={13} />Moving down</span>}
            <span className="tag push">{row.xp} XP</span>
          </div>
        ))}</div>
      </> : <Empty icon={Medal} title="You’re not in a group yet" detail="Earn XP with any quiz this week to join a league group."
        action={<Link className="button" to="/practice">Find a quiz</Link>} />}
    </>}
  </>;
}

export interface Battle {
  id: string;
  quizId: string;
  code: string | null;
  state: 'WAITING' | 'ACTIVE' | 'DONE' | 'EXPIRED';
  expiresAt: string;
  opponent: { name: string; avatar: string | null } | null;
  myDone: boolean;
  theirDone: boolean;
  myScore: number | null;
  theirScore: number | null;
  result: 'WIN' | 'LOSE' | 'DRAW' | null;
  xpEarned: number;
}

export function battleStatus(battle: Battle) {
  if (battle.state === 'DONE') {
    const verdict = battle.result === 'WIN' ? 'You won' : battle.result === 'LOSE' ? 'You lost' : 'Draw';
    return `${verdict} · ${battle.myScore ?? '–'} to ${battle.theirScore ?? '–'} · +${battle.xpEarned} XP`;
  }
  if (battle.state === 'EXPIRED') return 'This battle has expired.';
  if (battle.state === 'WAITING') return battle.myDone ? 'You’ve finished. Waiting for a friend to join.' : 'Waiting for a friend to join.';
  if (battle.myDone) return 'You’ve finished. Waiting for them to finish.';
  return battle.theirDone ? 'They’ve finished. Your turn!' : 'Ready to play.';
}

export function Battles() {
  const { api, preview } = useData();
  const copy = useCopy();
  const queries = useQueryClient();
  const list = useResource<Battle[]>('/battles', !preview);
  const exams = useResource<Page<Track>>('/exams?limit=100', !preview);
  const [examId, setExamId] = useState('');
  const [code, setCode] = useState('');
  const refresh = () => queries.invalidateQueries({ queryKey: ['/battles'] });
  const create = useMutation({
    mutationFn: () => api.request<Battle>('/battles', { method: 'POST', body: { examId } }),
    onSuccess: refresh,
  });
  const join = useMutation({
    mutationFn: () => api.request<Battle>('/battles/join', { method: 'POST', body: { code: code.trim() } }),
    onSuccess: async () => { setCode(''); await refresh(); },
  });

  return <>
    <PageHeading title="Quiz battles" subtitle="Challenge a friend to the same 10 questions. The better score earns more XP."
      back={{ to: '/league', label: 'Weekly league' }}
      action={!preview && <button className="button secondary" type="button" disabled={list.isFetching} onClick={() => { void list.refetch(); }}><RefreshCw size={17} />Refresh</button>} />
    {preview ? <SignInPrompt icon={Swords} title="Sign in to battle a friend" /> : <>
      <div className="two-column settings-columns">
        <form className="card form-card" onSubmit={(event: FormEvent) => { event.preventDefault(); if (examId && !create.isPending) create.mutate(); }}>
          <h2>Start a battle</h2>
          <label className="field"><span>Class or exam</span>
            <select required value={examId} onChange={(event) => { setExamId(event.target.value); create.reset(); }}>
              <option value="">Choose what to play</option>
              {exams.data?.items.map((exam) => <option key={exam.id} value={exam.id}>{copy(exam.name, exam.slug)}</option>)}
            </select>
          </label>
          {exams.error && <ErrorState error={exams.error} retry={() => { void exams.refetch(); }} />}
          {create.error && <ErrorState error={create.error} />}
          {create.isSuccess && <p className="success-text" role="status">Battle ready. Share its code below with one friend.</p>}
          <div><button className="button" disabled={!examId || create.isPending}>{create.isPending ? 'Starting…' : 'Start battle'}</button></div>
        </form>
        <form className="card form-card" onSubmit={(event: FormEvent) => { event.preventDefault(); if (code.trim().length >= 4 && !join.isPending) join.mutate(); }}>
          <h2>Join a friend</h2>
          <label className="field"><span>Friend’s code</span>
            <input required minLength={4} maxLength={12} autoComplete="off" autoCapitalize="characters" value={code}
              onChange={(event) => { setCode(event.target.value.toUpperCase()); join.reset(); }} />
          </label>
          {join.error && <ErrorState error={join.error} />}
          {join.isSuccess && <p className="success-text" role="status">You’re in. Play it below.</p>}
          <div><button className="button secondary" disabled={join.isPending || code.trim().length < 4}>{join.isPending ? 'Joining…' : 'Join battle'}</button></div>
        </form>
      </div>
      <SectionHeading title="Your battles" />
      <PendingState result={list} />
      {list.data && (list.data.length ? <div className="stack">{list.data.map((battle) => <BattleCard battle={battle} key={battle.id} />)}</div>
        : <Empty icon={Swords} title="No battles yet" />)}
    </>}
  </>;
}

function BattleCard({ battle }: { battle: Battle }) {
  const open = battle.state === 'WAITING' || battle.state === 'ACTIVE';
  return <article className="card block">
    <div className="section-heading"><h2>{battle.opponent ? `You and ${battle.opponent.name}` : 'Open battle'}</h2>
      {battle.result && <span className={`tag ${battle.result === 'WIN' ? 'success' : ''}`}>{titleCase(battle.result)}</span>}
    </div>
    <p>{battleStatus(battle)}</p>
    {open && <p className="muted">Open until {dateTime(battle.expiresAt)}</p>}
    {open && battle.code && <div className="button-row">
      <strong className="share-code">{battle.code}</strong>
      <CopyButton text={battle.code} label="Copy code" />
      <ShareButton label="Share code" text={`Battle me on Sargow! Open Quiz battles and enter the code ${battle.code}.`} />
    </div>}
    {open && !battle.myDone && <div><Link className="button" to={`/practice/quiz/${segment(battle.quizId)}`}>Play</Link></div>}
  </article>;
}
