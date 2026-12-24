import { useState } from 'react';
import { History } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { segment, withQuery } from './api';
import { useCopy, useData, useResource } from './data';
import { QuestionReport } from './question-answer';
import { RichText } from './rich-text';
import type { Localized } from './types';
import { Empty, ErrorState, PendingState } from './ui';

interface PracticeQuestion {
  id: string;
  stem: Localized;
  year: number;
  paperCode: string | null;
  options: { key: string; text: Localized }[];
}
interface PracticeQuestions {
  chapters: { id: string; name: Localized }[];
  years: { year: number; count: number }[];
  questions: PracticeQuestion[];
}

export function PastPractice({ slug, topicId, onTopic }: { slug: string; topicId: string; onTopic: (topicId: string) => void }) {
  const copy = useCopy();
  const [year, setYear] = useState('');
  const [shown, setShown] = useState(10);
  const list = useResource<PracticeQuestions>(withQuery('/questions/pyq/practice', { trackSlug: slug, topicId, year }));
  const chapters = list.data?.chapters ?? [];
  const years = list.data?.years ?? [];
  return <>
    <div className="two-column">
      <label className="field"><span>Chapter</span>
        <select value={topicId} onChange={(event) => { setYear(''); setShown(10); onTopic(event.target.value); }}>
          <option value="">All chapters</option>
          {topicId && !chapters.some((item) => item.id === topicId) && <option value={topicId}>Selected chapter</option>}
          {chapters.map((item) => <option key={item.id} value={item.id}>{copy(item.name)}</option>)}
        </select>
      </label>
      <label className="field"><span>Paper year</span>
        <select value={year} onChange={(event) => { setShown(10); setYear(event.target.value); }}>
          <option value="">All years</option>
          {year && !years.some((item) => String(item.year) === year) && <option value={year}>{year}</option>}
          {years.map((item) => <option key={item.year} value={item.year}>{item.year} ({item.count})</option>)}
        </select>
      </label>
    </div>
    <PendingState result={list} />
    {list.data && (list.data.questions.length ? <>
      {list.data.questions.slice(0, shown).map((question) => <PastPracticeCard key={question.id} question={question} />)}
      {shown < list.data.questions.length && <div><button type="button" className="button secondary" onClick={() => setShown(shown + 10)}>Show more questions</button></div>}
    </> : <Empty icon={History} title="No past questions match these filters" />)}
  </>;
}

function PastPracticeCard({ question }: { question: PracticeQuestion }) {
  const { api } = useData();
  const copy = useCopy();
  const queries = useQueryClient();
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const check = useMutation({
    mutationFn: () => api.request<{ correct: boolean; correctKeys: string[]; explanation: Localized }>(`/questions/pyq/${segment(question.id)}/check`, { method: 'POST', body: { selectedKeys } }),
    onSuccess: (result) => {
      if (!result.correct) void Promise.all(['/me/mistakes', '/me/coach'].map((key) => queries.invalidateQueries({ queryKey: [key] })));
    },
  });
  return <article className="card block">
    <small className="muted">{[question.year, question.paperCode].filter(Boolean).join(' · ')}</small>
    <RichText value={copy(question.stem)} />
    <div className="stack" role="group" aria-label="Answer choices">
      {question.options.map((option) => {
        const selected = selectedKeys.includes(option.key);
        const correct = check.data?.correctKeys.includes(option.key);
        return <label className="check-field" key={option.key}>
          <input type="checkbox" checked={selected} disabled={check.isPending || check.isSuccess || (!selected && selectedKeys.length >= 10)}
            onChange={(event) => setSelectedKeys(event.target.checked ? [...selectedKeys, option.key] : selectedKeys.filter((key) => key !== option.key))} />
          <span>{copy(option.text)}{check.data && (correct ? ' · Correct answer' : selected ? ' · Incorrect choice' : '')}</span>
        </label>;
      })}
    </div>
    {check.error && <ErrorState error={check.error} />}
    {check.data ? <div className="stack" role="status">
      <strong>{check.data.correct ? 'Correct' : 'Incorrect · Added to your mistake book'}</strong>
      {check.data.explanation && <RichText value={copy(check.data.explanation)} />}
    </div> : <div><button type="button" className="button" disabled={!selectedKeys.length || check.isPending}
      onClick={() => check.mutate()}>{check.isPending ? 'Checking…' : 'Check answer'}</button></div>}
    <QuestionReport questionId={question.id} />
  </article>;
}
