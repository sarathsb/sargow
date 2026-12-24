import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { RotateCcw } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { segment } from './api';
import { dateLabel, useCopy, useData, useResource } from './data';
import { AnswerField, AnswerKey, cleanKeys, isTypedAnswer, QuestionReport } from './question-answer';
import { RichText } from './rich-text';
import type { AnswerFeedback, Localized } from './types';
import { Empty, ErrorState, FilterGroup, PageHeading, PendingState } from './ui';

type Mistake = {
  questionId: string;
  stage: number;
  due: boolean;
  dueOn: string;
  type: string;
  stem: Localized;
  topic: Localized;
  options: { key: string; text: Localized }[];
};

type Mistakes = { total: number; due: number; cards: Mistake[] };
type MistakeVerdict = AnswerFeedback & { resolved: boolean; nextDueOn: string | null };
type Mode = 'all' | 'due' | 'daily';
const modes = [['all', 'All mistakes'], ['due', 'Due now'], ['daily', 'Daily five']] as const;
const endpoint = '/me/mistakes';

export function MistakeBook() {
  const { preview } = useData();
  const [params, setParams] = useSearchParams();
  const mode = modes.find(([key]) => key === params.get('mode'))?.[0] ?? 'all';
  const [selected, setSelected] = useState<Mistake | null>(null);
  const result = useResource<Mistakes>(endpoint, !preview);

  function chooseMode(value: Mode) {
    setSelected(null);
    setParams(value === 'all' ? {} : { mode: value });
  }

  return <>
    <PageHeading title="Mistake book" subtitle="Review missed questions and practise the ones due today."
      back={{ to: '/practice', label: 'Practice' }} />
    {preview ? <Empty icon={RotateCcw} title="Sign in to open your mistake book" action={<Link className="button" to="/sign-in">Sign in</Link>} /> : <>
      <FilterGroup items={modes} value={mode} label="Mistake book views" onChange={chooseMode} />
      <PendingState result={result} />
      {result.data && (mode === 'daily'
        ? <DailyFive cards={result.data.cards.filter((card) => card.due).slice(0, 5)} exit={() => chooseMode('all')} />
        : selected ? <MistakeQuestion key={selected.questionId} card={selected} next={() => setSelected(null)} nextLabel="Back to mistakes" />
          : <MistakeList result={result.data} dueOnly={mode === 'due'} select={setSelected} />)}
    </>}
  </>;
}

function MistakeList({ result, dueOnly, select }: { result: Mistakes; dueOnly: boolean; select: (row: Mistake) => void }) {
  const copy = useCopy();
  const visible = dueOnly ? result.cards.filter((card) => card.due) : result.cards;
  if (!visible.length) return <Empty icon={RotateCcw} title={dueOnly ? 'No mistakes due today' : 'No mistakes to review'}
    detail={dueOnly ? undefined : 'Missed practice questions appear here after your attempt.'} />;
  return <section className="card block">
    <h2>{dueOnly ? `${result.due} due` : `${result.total} mistakes · ${result.due} due`}</h2>
    <div className="list">{visible.map((card) => <div className="list-row" key={card.questionId}>
      <div><strong>{copy(card.stem)}</strong>
        <small>{[copy(card.topic), card.due ? 'Due now' : `Due ${dateLabel(card.dueOn)}`].filter(Boolean).join(' · ')}</small>
      </div>
      <button className="button secondary compact push" type="button" onClick={() => select(card)}>Review</button>
    </div>)}</div>
  </section>;
}

function DailyFive({ cards, exit }: { cards: Mistake[]; exit: () => void }) {
  const [queue] = useState(cards);
  const [index, setIndex] = useState(0);
  const card = queue[index];
  if (!card) return <Empty icon={RotateCcw} title={queue.length ? 'Daily five complete' : 'No mistakes due today'}
    action={<button className="button secondary" type="button" onClick={exit}>Open mistake book</button>} />;
  return <MistakeQuestion key={card.questionId} card={card} title={`Daily five · ${index + 1} of ${queue.length}`}
    next={() => setIndex((previous) => previous + 1)} nextLabel={index + 1 < queue.length ? 'Next mistake' : 'Finish review'} />;
}

function MistakeQuestion({ card, title, next, nextLabel }: {
  card: Mistake; title?: string; next: () => void; nextLabel: string;
}) {
  const { api } = useData();
  const queries = useQueryClient();
  const copy = useCopy();
  const [keys, setKeys] = useState<string[]>([]);
  const check = useMutation({
    mutationFn: () => api.request<MistakeVerdict>(`${endpoint}/${segment(card.questionId)}/answer`, {
      method: 'POST', body: { selectedKeys: cleanKeys(keys) },
    }),
    onSuccess: async () => {
      await Promise.all([endpoint, '/me/coach'].map((key) => queries.invalidateQueries({ queryKey: [key] })));
    },
  });
  const verdict = check.data;
  return <article className="card block question-card">
    <h2>{title ?? 'Review a mistake'}</h2>
    <RichText value={copy(card.stem)} />
    {card.topic && <p className="muted">{copy(card.topic)}</p>}
    {verdict ? <>
      <span className={`tag ${verdict.correct ? 'success' : 'warn'}`} role="status">{verdict.correct ? 'Correct' : 'Incorrect'}</span>
      <AnswerKey {...verdict} typed={isTypedAnswer(card.type)} options={card.options} selectedKeys={cleanKeys(keys)} />
      <p className="muted">{verdict.resolved ? 'This mistake is resolved.' : verdict.nextDueOn
        ? `Review again on ${dateLabel(verdict.nextDueOn)}.` : 'Saved to your mistake book.'}</p>
    </> : <AnswerField id={card.questionId} type={card.type} options={card.options} keys={keys} disabled={check.isPending} onChange={setKeys} />}
    {check.error && <ErrorState error={check.error} />}
    <div className="button-row">
      {!verdict && <button type="button" className="button" disabled={check.isPending || !cleanKeys(keys).length}
        onClick={() => check.mutate()}>{check.isPending ? 'Checking…' : 'Check answer'}</button>}
      {(verdict || !title) && <button type="button" className="button secondary" disabled={check.isPending} onClick={next}>{nextLabel}</button>}
    </div>
    <QuestionReport questionId={card.questionId} />
  </article>;
}
