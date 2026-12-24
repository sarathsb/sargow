import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { LockKeyhole, NotebookPen } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ApiError, segment, withQuery } from './api';
import { useCopy, useData, useResource } from './data';
import { QuestionReport } from './question-answer';
import { RichText } from './rich-text';
import type { Localized } from './types';
import { Empty, ErrorState, IconTile, PageHeading, PendingState } from './ui';

type WrittenSummary = {
  id: string;
  type: 'SHORT_ANSWER' | 'LONG_ANSWER';
  stem: Localized;
  year?: number | null;
  source?: string | null;
  pointCount: number;
};

type WrittenListItem = WrittenSummary & {
  locked: boolean;
  mine: { checked: boolean; pointsHit: number; pointsTotal: number | null } | null;
};

type WrittenAnswer = {
  text: string;
  pointsHit: number[];
  pointsTotal: number | null;
  checked: boolean;
};

type WrittenKey = { modelAnswer: Localized; points: Localized[]; explanation?: Localized };
type WrittenDetail = WrittenSummary & Partial<WrittenKey> & {
  maxLength: number;
  topic?: { id: string; name: Localized } | null;
  mine: WrittenAnswer | null;
};

export function ChapterWritten({ topicId, trackSlug }: { topicId: string; trackSlug: string }) {
  const { preview } = useData();
  const copy = useCopy();
  const list = useResource<WrittenListItem[]>(withQuery('/written', { topicId }), !preview);
  if (preview) return <Empty icon={NotebookPen} title="Practise writing answers" detail="Sign in to write answers and compare them with marking points."
    action={<Link className="button secondary" to="/sign-in">Sign in</Link>} />;
  return <>
    <PendingState result={list} />
    {list.data && (list.data.length ? <div className="card list">
      {list.data.map((item) => <Link className="list-row" key={item.id}
        to={item.locked ? '/premium' : withQuery(`/written/${segment(item.id)}`, { track: trackSlug })}>
        <IconTile icon={item.locked ? LockKeyhole : NotebookPen} tone="purple" />
        <div><strong>{copy(item.stem)}</strong>
          <small>{[item.type === 'SHORT_ANSWER' ? 'Short answer' : 'Long answer', item.year, item.source].filter(Boolean).join(' · ')}</small>
        </div>
        <span className="tag push">{item.locked ? 'Premium' : item.mine?.checked
          ? `${item.mine.pointsHit} / ${item.mine.pointsTotal} points` : item.mine ? 'Ready to check' : `${item.pointCount} marking points`}</span>
      </Link>)}
    </div> : <Empty icon={NotebookPen} title="No written questions published for this chapter" />)}
  </>;
}

export function WrittenPractice() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const track = params.get('track');
  const { preview } = useData();
  const copy = useCopy();
  const endpoint = `/written/${segment(id)}`;
  const result = useResource<WrittenDetail>(endpoint, Boolean(id) && !preview);
  const item = result.data;
  const back = track && item?.topic
    ? { to: `/chapter/${segment(track)}/${segment(item.topic.id)}?tab=written`, label: copy(item.topic.name, 'Chapter') }
    : { to: '/learn', label: 'Learn' };
  const locked = result.error instanceof ApiError && result.error.message.includes('Premium subscription');
  return <>
    <PageHeading title="Written practice" back={back} subtitle="Write your answer, then compare it with the model answer." />
    {preview ? <Empty icon={NotebookPen} title="Sign in to practise written answers"
      action={<Link className="button" to="/sign-in">Sign in</Link>} /> : locked
      ? <Empty icon={LockKeyhole} title="Premium question" action={<Link className="button" to="/premium">View Premium plans</Link>} />
      : <PendingState result={result} />}
    {item && <WrittenAttempt key={item.id} item={item} endpoint={endpoint} />}
  </>;
}

function WrittenAttempt({ item, endpoint }: { item: WrittenDetail; endpoint: string }) {
  const { api } = useData();
  const copy = useCopy();
  const queries = useQueryClient();
  const [writing, setWriting] = useState(!item.mine);
  const [text, setText] = useState(item.mine?.text ?? '');
  const [points, setPoints] = useState(item.mine?.pointsHit ?? []);
  const [editingPoints, setEditingPoints] = useState(false);

  async function update(data: Partial<WrittenDetail>) {
    queries.setQueryData<WrittenDetail>([endpoint, endpoint], (previous) => previous && { ...previous, ...data });
    await queries.invalidateQueries({ queryKey: ['/written'] });
  }

  const answer = useMutation({
    mutationFn: () => api.request<{ mine: WrittenAnswer } & WrittenKey>(`${endpoint}/answer`, {
      method: 'POST', body: { text: text.trim() },
    }),
    onSuccess: async (data) => {
      await update(data);
      setText(data.mine.text);
      setPoints(data.mine.pointsHit);
      setEditingPoints(false);
      setWriting(false);
      check.reset();
    },
  });
  const check = useMutation({
    mutationFn: () => api.request<{ mine: WrittenAnswer }>(`${endpoint}/check`, { method: 'POST', body: { pointsHit: points } }),
    onSuccess: async (data) => {
      await update(data);
      setPoints(data.mine.pointsHit);
      setEditingPoints(false);
    },
  });

  return <>
    <section className="card block">
      <h2>{item.type === 'SHORT_ANSWER' ? 'Short answer' : 'Long answer'}</h2>
      <RichText value={copy(item.stem)} />
      {(item.year || item.source) && <p className="muted">{[item.year, item.source].filter(Boolean).join(' · ')}</p>}
      {writing ? <form className="stack" onSubmit={(event) => {
        event.preventDefault();
        if (text.trim() && !answer.isPending) answer.mutate();
      }}>
        <label className="field"><span>Your answer</span>
          <textarea rows={item.type === 'SHORT_ANSWER' ? 5 : 9} value={text} disabled={answer.isPending} maxLength={item.maxLength}
            required onChange={(event) => setText(event.target.value)} />
        </label>
        <small className="muted">{text.length} / {item.maxLength} characters</small>
        {answer.error && <ErrorState error={answer.error} />}
        <div className="button-row">
          <button className="button" disabled={!text.trim() || answer.isPending}>{answer.isPending ? 'Saving…' : 'Save and view model answer'}</button>
          {item.mine && <button className="button secondary" type="button" disabled={answer.isPending}
            onClick={() => { setText(item.mine!.text); setWriting(false); answer.reset(); }}>Cancel</button>}
        </div>
      </form> : <div className="stack">
        <h3>Your answer</h3>
        <p className="preline">{item.mine?.text}</p>
        <div><button type="button" className="button secondary" disabled={check.isPending} onClick={() => setWriting(true)}>Try again</button></div>
      </div>}
      <QuestionReport questionId={item.id} />
    </section>
    {!writing && item.points && <section className="card block">
      <h2>Model answer</h2>
      <RichText value={copy(item.modelAnswer)} />
      {item.explanation && <RichText value={copy(item.explanation)} />}
      <form className="stack" onSubmit={(event) => {
        event.preventDefault();
        if (!check.isPending) check.mutate();
      }}>
        <fieldset className="question-options" disabled={check.isPending}>
          <legend>Tick each marking point you covered</legend>
          {item.points.map((point, index) => <label className="question-option" key={index}>
            <input type="checkbox" checked={points.includes(index)} onChange={(event) => {
              setEditingPoints(true);
              setPoints(event.target.checked ? [...points, index] : points.filter((value) => value !== index));
            }} />
            <span>{copy(point)}</span>
          </label>)}
        </fieldset>
        {check.error && <ErrorState error={check.error} />}
        <div className="button-row">
          <button className="button" disabled={check.isPending || (item.mine?.checked && !editingPoints)}>
            {check.isPending ? 'Saving…' : 'Save self-check'}
          </button>
          {item.mine?.checked && !editingPoints && <span className="tag success" role="status">{item.mine.pointsHit.length} / {item.mine.pointsTotal} points covered</span>}
        </div>
      </form>
    </section>}
  </>;
}
