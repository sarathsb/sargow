import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiConfigured, ApiError, publicRequest, segment } from './api';
import { useCopy } from './data';
import { AnswerField, AnswerKey, cleanKeys, isTypedAnswer } from './question-answer';
import { RichText } from './rich-text';
import type { Localized } from './types';
import { Empty, ErrorState, PageHeading, PendingState } from './ui';

type GuestQuizData = {
  id: string; title: Localized; questions: { id: string; stem: Localized; type: string; options: { key: string; text: Localized }[] }[];
};
type GuestResults = {
  correct: number; total: number;
  results: { questionId: string; isCorrect: boolean; correctAnswer?: string; correctKeys: string[]; explanation: Localized }[];
};

export function GuestQuiz() {
  const quiz = useQuery({
    queryKey: ['/public/daily'],
    queryFn: ({ signal }) => publicRequest<GuestQuizData>('/public/daily', { signal }),
    enabled: apiConfigured,
  });
  return <>
    <PageHeading title="Try a daily quiz" back={{ label: 'Practice', to: '/practice' }} />
    {!apiConfigured ? <Empty icon={Zap} title="Explore the sample quizzes in the preview"
      action={<Link className="button" to="/practice">Browse practice</Link>} />
      : quiz.error instanceof ApiError && quiz.error.status === 404
        ? <Empty icon={Zap} title="No guest quiz is available today" action={<Link className="button secondary" to="/practice">Browse practice</Link>} />
        : <PendingState result={quiz} />}
    {quiz.data && <GuestAnswers key={quiz.data.id} quiz={quiz.data} />}
  </>;
}

function GuestAnswers({ quiz }: { quiz: GuestQuizData }) {
  const copy = useCopy();
  const [draft, setDraft] = useState<Record<string, string[]>>({});
  const mark = useMutation({
    mutationFn: (answers: { questionId: string; selectedKeys: string[] }[]) =>
      publicRequest<GuestResults>(`/public/daily/${segment(quiz.id)}/check`, { method: 'POST', body: { answers } }),
  });
  const answers = Object.entries(draft).map(([questionId, keys]) => ({ questionId, selectedKeys: cleanKeys(keys) }))
    .filter(({ selectedKeys }) => selectedKeys.length > 0);
  const checked = mark.data;
  const results = new Map(checked?.results.map((result) => [result.questionId, result]));
  return <section className="stack">
    <h2>{copy(quiz.title, 'Daily practice')}</h2>
    {checked && <section className="card block" aria-live="polite">
      <h2>{checked.correct} out of {checked.total} correct</h2>
      <Link className="button" to="/register">Create a free account</Link>
    </section>}
    {quiz.questions.map((question, index) => {
      const result = results.get(question.id);
      return <article className="card block" key={question.id}>
        <h3>Question {index + 1}{result && <span className={`tag ${result.isCorrect ? 'success' : ''}`}>{result.isCorrect ? 'Correct' : 'Review'}</span>}</h3>
        <RichText value={copy(question.stem)} />
        {result ? <AnswerKey typed={isTypedAnswer(question.type)} options={question.options}
          selectedKeys={cleanKeys(draft[question.id] ?? [])} correctAnswer={result.correctAnswer} correctKeys={result.correctKeys} explanation={result.explanation} />
          : <AnswerField id={question.id} type={question.type} options={question.options} keys={draft[question.id] ?? []}
            disabled={mark.isPending} onChange={(keys) => setDraft((current) => ({ ...current, [question.id]: keys }))} />}
      </article>;
    })}
    {mark.error && <ErrorState error={mark.error} />}
    {!checked && <div><button className="button" type="button" disabled={!answers.length || mark.isPending}
      onClick={() => mark.mutate(answers)}>Check answers</button></div>}
  </section>;
}
