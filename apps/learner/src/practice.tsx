import { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, CircleHelp, Clock3, Download, Flag, ListChecks, LockKeyhole, RotateCcw, Trophy, X, Zap } from 'lucide-react';
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiConfigured, ApiError, segment, withQuery } from './api';
import { dateTime, refreshPracticeProgress, useCopy, useData, useResource } from './data';
import { SaveOfflineQuiz } from './downloads';
import { AnswerField, AnswerKey, cleanKeys, isTypedAnswer, QuestionReport } from './question-answer';
import { RichText } from './rich-text';
import type { Answer, AnswerFeedback, AttemptStart, Page, Quiz, QuizResult } from './types';
import { BookmarkButton, Empty, ErrorState, FilterGroup, IconTile, PageHeading, Pagination, PendingState, SectionHeading } from './ui';

const practiceTabs = [['quiz', 'Quizzes'], ['mock', 'Mock tests']] as const;
type PracticeKind = typeof practiceTabs[number][0];
const pageSize = 18;

export function Practice() {
  const { preview } = useData();
  const [params, setParams] = useSearchParams();
  const kind = params.get('type') === 'mock' ? 'mock' : 'quiz';
  const page = Math.max(1, Math.trunc(Number(params.get('page'))) || 1);
  const examSlug = params.get('examSlug') || undefined;
  const paperType = params.get('paperType') === 'PREVIOUS' ? 'PREVIOUS' : params.get('paperType') === 'MODEL' ? 'MODEL' : undefined;
  const daily = useResource<Quiz | null>('/quizzes/daily', kind === 'quiz');
  const affairs = useResource<Quiz | null>('/quizzes/current-affairs', kind === 'quiz' && !preview);
  const quizzes = useResource<Quiz[]>(withQuery('/quizzes', { page, limit: pageSize }), kind === 'quiz');
  const mocks = useResource<Page<Quiz>>(withQuery('/mock-tests', { page, limit: pageSize, examSlug, paperType }), kind === 'mock');

  function setPage(next: number) {
    const updated = new URLSearchParams(params);
    if (next > 1) updated.set('page', String(next));
    else updated.delete('page');
    setParams(updated);
  }

  return <>
    <PageHeading title="Practice" subtitle="Test your understanding and review the answers after you finish."
      action={<div className="button-row">
        <Link className="button secondary" to="/mistakes"><RotateCcw size={17} />Mistake book</Link>
        <Link className="button secondary" to="/downloads"><Download size={17} />Downloads</Link>
        <Link className="button secondary" to="/leaderboard"><Trophy size={17} />Leaderboard</Link>
        {preview && apiConfigured && <Link className="button secondary" to="/try"><Zap size={17} />Try a daily quiz</Link>}
      </div>} />
    <FilterGroup items={practiceTabs} value={kind} label="Practice types" onChange={(next: PracticeKind) => setParams(next === 'mock' ? { type: next } : {})} />
    {kind === 'quiz' ? <>
      <PendingState result={daily} />
      {daily.data && <div className="daily-feature card"><IconTile icon={Zap} tone="purple" />
        <QuizHeading quiz={daily.data} /><Link className="button" to={practicePath('quiz', daily.data.id)}>Open daily quiz</Link>
      </div>}
      {!preview && <PendingState result={affairs} />}
      {affairs.data && <div className="daily-feature card"><IconTile icon={ListChecks} tone="teal" />
        <QuizHeading quiz={affairs.data} /><Link className="button secondary" to={practicePath('quiz', affairs.data.id)}>Open current affairs quiz</Link>
      </div>}
      <SectionHeading title="Published quizzes" />
      <PendingState result={quizzes} />
      {quizzes.data && <>
        <QuizCards items={quizzes.data} kind={kind} />
        {(page > 1 || quizzes.data.length === pageSize) && <nav className="pagination" aria-label="Quiz pages">
          <button className="button secondary compact" type="button" disabled={page <= 1} aria-label="Previous page"
            onClick={() => setPage(page - 1)}><ChevronLeft size={19} /></button>
          <span>Page {page}</span>
          <button className="button secondary compact" type="button" disabled={quizzes.data.length < pageSize} aria-label="Next page"
            onClick={() => setPage(page + 1)}><ChevronRight size={19} /></button>
        </nav>}
      </>}
    </> : <>
      <div className="button-row">
        <label className="field filter-field"><span>Paper type</span>
          <select value={paperType ?? ''} onChange={(event) => setParams({
            type: 'mock',
            ...(examSlug ? { examSlug } : {}),
            ...(event.target.value ? { paperType: event.target.value } : {}),
          })}>
            <option value="">All mock tests</option>
            <option value="PREVIOUS">Previous papers</option>
            <option value="MODEL">Model papers</option>
          </select>
        </label>
        {examSlug && <Link className="button secondary compact" to={withQuery('/practice', { type: 'mock', paperType })}>Show all courses</Link>}
      </div>
      <PendingState result={mocks} />
      {mocks.data && <><QuizCards items={mocks.data.items} kind={kind} /><Pagination meta={mocks.data.meta} onPage={setPage} /></>}
    </>}
  </>;
}

function practicePath(kind: PracticeKind, id: string) {
  return `/practice/${kind}/${segment(id)}`;
}

function reviewPath(base: string, id: string) {
  return `${base}/attempts/${segment(id)}/review`;
}

function QuizHeading({ quiz }: { quiz: Quiz }) {
  const copy = useCopy();
  return <div>
    <h2>{copy(quiz.title)}</h2>
    <p>{[
      quiz._count && `${quiz._count.questions} questions`,
      quiz.durationSec && `${Math.ceil(quiz.durationSec / 60)} min`,
      quiz.paperYear,
      copy(quiz.exam?.name),
    ].filter(Boolean).join(' · ')}</p>
  </div>;
}

function QuizCards({ items, kind }: { items: Quiz[]; kind: PracticeKind }) {
  const copy = useCopy();
  if (!items.length) return <Empty icon={ListChecks} title={kind === 'mock' ? 'No mock tests published yet' : 'No quizzes published yet'} />;
  return <div className="tile-grid">{items.map((quiz) => (
    <Link className="card tile-link" to={practicePath(kind, quiz.id)} key={quiz.id}>
      <IconTile icon={kind === 'quiz' ? Zap : ListChecks} tone={kind === 'quiz' ? 'purple' : 'blue'} />
      <QuizHeading quiz={quiz} />
      {quiz.description && <p className="line-clamp">{copy(quiz.description)}</p>}
      {quiz.isPremium && <span className="tag"><LockKeyhole size={13} />Premium</span>}
    </Link>
  ))}</div>;
}

export function QuizPage() {
  const { kind, id } = useParams();
  if (!id || (kind !== 'quiz' && kind !== 'mock')) return <Empty title="Practice set unavailable" action={<Link to="/practice">Go to Practice</Link>} />;
  return <QuizSession key={`${kind}/${id}`} kind={kind} id={id} />;
}

function QuizSession({ kind, id }: { kind: PracticeKind; id: string }) {
  const { api } = useData();
  const queries = useQueryClient();
  const copy = useCopy();
  const path = practicePath(kind, id);
  const base = `/${kind === 'quiz' ? 'quizzes' : 'mock-tests'}/${segment(id)}`;
  const info = useResource<Quiz | null>(base);
  const [playing, setPlaying] = useState<AttemptStart | null>(null);
  const [completedAttempt, setCompletedAttempt] = useState<string | null>(null);
  const quiz = info.data;
  const battle = quiz?.quizType === 'BATTLE';

  function finish(result: QuizResult) {
    const resource = reviewPath(base, result.attempt.id);
    queries.setQueryData([resource, resource], result);
    refreshPracticeProgress(queries);
    setCompletedAttempt(result.attempt.id);
  }

  const start = useMutation({
    mutationFn: () => api.request<AttemptStart | QuizResult>(`${base}/start`, { method: 'POST' }),
    onSuccess: (result) => {
      if ('review' in result) finish(result);
      else setPlaying(result);
    },
  });
  const title = copy(quiz?.title, kind === 'quiz' ? 'Quiz' : 'Mock test');
  if (completedAttempt) return <Navigate to={reviewPath(path, completedAttempt)} replace state={{ battle }} />;
  if (playing) return <AttemptPlayer start={playing} base={base} title={title} done={finish} />;
  return <>
    <PageHeading title={title} subtitle={copy(quiz?.description)}
      back={battle ? { to: '/battles', label: 'Quiz battles' } : { to: kind === 'mock' ? '/practice?type=mock' : '/practice', label: 'Practice' }}
      action={quiz && !battle && <BookmarkButton type={kind === 'quiz' ? 'QUIZ' : 'MOCK_TEST'} id={quiz.id} title={quiz.title} />} />
    <PendingState result={info} />
    {info.isSuccess && !quiz && <Empty title="Practice set unavailable" />}
    {quiz && <section className="card block quiz-intro">
      <IconTile icon={kind === 'quiz' ? Zap : ListChecks} tone="purple" />
      <h2>{quiz.isDaily ? 'Today’s quiz' : 'Before you begin'}</h2>
      <div className="button-row">
        {quiz._count && <span className="tag">{quiz._count.questions} questions</span>}
        <span className="tag">{quiz.durationSec ? `${Math.ceil(quiz.durationSec / 60)} min` : 'Untimed'}</span>
        <span className="tag">{quiz.totalMarks} marks</span>
        {quiz.maxAttempts != null && <span className="tag">{quiz.maxAttempts} {quiz.maxAttempts === 1 ? 'attempt' : 'attempts'} allowed</span>}
        {quiz.isPremium && <span className="tag">Premium</span>}
      </div>
      {quiz.opensAt && <p>Opens {dateTime(quiz.opensAt)}</p>}
      {quiz.closesAt && <p>Closes {dateTime(quiz.closesAt)}</p>}
      <p className="muted">Your answers are saved while you work. You can review the correct answers after submitting.</p>
      {start.error && <ErrorState error={start.error} />}
      {start.error instanceof ApiError && start.error.message.includes('Premium subscription') && <Link className="text-link" to="/premium">View Premium plans</Link>}
      <div className="button-row"><button type="button" className="button" disabled={start.isPending || quiz._count?.questions === 0}
        onClick={() => start.mutate()}>{start.isPending ? 'Opening attempt…' : 'Start or resume'}</button></div>
      {kind === 'quiz' && !battle && <SaveOfflineQuiz quiz={quiz} />}
    </section>}
  </>;
}

function timeLeft(deadline: number | null) {
  return deadline === null ? null : Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
}

export function AttemptPlayer({ start, base, progressBase = base, title, done }: {
  start: AttemptStart; base: string; progressBase?: string; title: string; done: (result: QuizResult) => void;
}) {
  const { api } = useData();
  const copy = useCopy();
  const [deadline] = useState(() => start.endsAt ? performance.now() + Date.parse(start.endsAt) - Date.parse(start.serverNow) : null);
  const [seconds, setSeconds] = useState(() => timeLeft(deadline));
  const [index, setIndex] = useState(0);
  const [confirm, setConfirm] = useState(false);
  const [answers, setAnswers] = useState(() => new Map<string, Answer>(start.savedAnswers.map(({ questionId, selectedKeys, markedForReview }) => [
    questionId, { questionId, selectedKeys, markedForReview },
  ])));
  const [feedback, setFeedback] = useState(() => {
    const known = new Map<string, AnswerFeedback>();
    for (const row of start.savedAnswers) {
      if (typeof row.correct !== 'boolean' || !row.correctKeys) continue;
      known.set(row.questionId, { correct: row.correct, correctKeys: row.correctKeys, correctAnswer: row.correctAnswer, explanation: row.explanation });
    }
    return known;
  });
  const [pendingSaves, setPendingSaves] = useState(0);
  const [saveError, setSaveError] = useState(false);
  const [typing, setTyping] = useState(false);
  const drafts = useRef(new Map<string, Answer>());
  const typingTimer = useRef<number | undefined>(undefined);
  const failedSaves = useRef(new Set<string>());
  const saveQueue = useRef(Promise.resolve());
  const submitting = useRef(false);
  const checking = useRef(false);
  const timerSubmitted = useRef(false);
  const submit = useMutation({
    mutationFn: async (rows: Answer[]) => {
      flushTyping();
      await saveQueue.current;
      return api.request<QuizResult>(`${base}/submit`, {
        method: 'POST', body: { attemptId: start.attempt.id, answers: rows.map((row) => ({ ...row, selectedKeys: cleanKeys(row.selectedKeys) })) },
      });
    },
    onSuccess: done,
    onSettled: () => { submitting.current = false; },
  });
  const { mutate: submitQuiz } = submit;
  const check = useMutation({
    mutationFn: async (answer: Answer) => {
      flushTyping();
      await saveQueue.current;
      return api.request<AnswerFeedback & { selectedKeys: string[] }>(`${base}/check`, {
        method: 'POST', body: {
          attemptId: start.attempt.id,
          questionId: answer.questionId,
          selectedKeys: cleanKeys(answer.selectedKeys),
        },
      });
    },
    onSuccess: (verdict, answer) => {
      setFeedback((previous) => new Map(previous).set(answer.questionId, verdict));
      setAnswers((previous) => new Map(previous).set(answer.questionId, { ...answer, selectedKeys: verdict.selectedKeys }));
      failedSaves.current.delete(answer.questionId);
      setSaveError(failedSaves.current.size > 0);
    },
    onSettled: () => { checking.current = false; },
  });

  useEffect(() => {
    if (deadline === null) return;
    const timer = window.setInterval(() => setSeconds(timeLeft(deadline)), 250);
    return () => window.clearInterval(timer);
  }, [deadline]);

  useEffect(() => {
    if (seconds !== 0 || timerSubmitted.current || submitting.current || check.isPending) return;
    timerSubmitted.current = true;
    submitting.current = true;
    submitQuiz([...answers.values()]);
  }, [seconds, answers, check.isPending, submitQuiz]);

  useEffect(() => {
    if (!typing && !pendingSaves && !saveError && !submit.isPending && !check.isPending) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [typing, pendingSaves, saveError, submit.isPending, check.isPending]);

  function save(answer: Answer) {
    setPendingSaves((count) => count + 1);
    saveQueue.current = saveQueue.current.then(async () => {
      try {
        await api.request(`${progressBase}/progress`, { method: 'POST', body: {
          attemptId: start.attempt.id, answers: [{ ...answer, selectedKeys: cleanKeys(answer.selectedKeys) }],
        } });
        failedSaves.current.delete(answer.questionId);
      } catch {
        failedSaves.current.add(answer.questionId);
      } finally {
        setSaveError(failedSaves.current.size > 0);
        setPendingSaves((count) => count - 1);
      }
    });
  }

  function flushTyping() {
    window.clearTimeout(typingTimer.current);
    if (drafts.current.size === 0) return;
    for (const answer of drafts.current.values()) save(answer);
    drafts.current.clear();
    setTyping(false);
  }

  function change(answer: Answer, debounce = false) {
    setAnswers((previous) => new Map(previous).set(answer.questionId, answer));
    if (debounce) {
      drafts.current.set(answer.questionId, answer);
      setTyping(true);
      window.clearTimeout(typingTimer.current);
      typingTimer.current = window.setTimeout(flushTyping, 650);
    } else {
      drafts.current.delete(answer.questionId);
      flushTyping();
      setTyping(false);
      save(answer);
    }
  }

  const question = start.questions[index];
  const current = question && (answers.get(question.id) ?? { questionId: question.id, selectedKeys: [] });
  const verdict = question && feedback.get(question.id);
  const answered = start.questions.filter((item) => answers.get(item.id)?.selectedKeys.some((key) => key.trim())).length;
  const busy = submit.isPending || check.isPending || seconds === 0;
  const time = seconds === null ? 'Untimed' : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const submitLabel = submit.isPending ? 'Submitting…' : submit.isError ? 'Retry submission' : 'Submit answers';

  return <>
    <PageHeading title={title} subtitle={`${answered} of ${start.questions.length} answered`}
      action={<span className={`date-chip attempt-clock ${seconds !== null && seconds < 60 ? 'low' : ''}`}><Clock3 size={17} />{time}</span>} />
    <div className="two-column attempt-layout">
      <section className="card block question-card" aria-labelledby="question-number">
        {question && current ? <>
          <h2 id="question-number">Question {index + 1} of {start.questions.length}</h2>
          <RichText value={copy(question.stem)} />
          {verdict ? <div className="stack">
            <span className={`tag ${verdict.correct ? 'success' : 'warn'}`} role="status">{verdict.correct ? 'Correct' : 'Incorrect'}</span>
            <AnswerKey typed={isTypedAnswer(question.type)} options={question.options} selectedKeys={current.selectedKeys} {...verdict} />
          </div> : <AnswerField id={question.id} type={question.type} options={question.options} keys={current.selectedKeys}
            disabled={busy} onChange={(selectedKeys) => change({ ...current, selectedKeys }, isTypedAnswer(question.type))} />}
          {check.error && check.variables?.questionId === question.id && <ErrorState error={check.error} />}
          <div className="button-row">
            {start.instantFeedback && !verdict && <button type="button" className="button secondary" disabled={busy || !cleanKeys(current.selectedKeys).length}
              onClick={() => {
                if (checking.current || submitting.current) return;
                checking.current = true;
                check.mutate(current);
              }}>{check.isPending ? 'Checking…' : 'Check answer'}</button>}
            {!verdict && <button type="button" className="button secondary" disabled={busy || !current.selectedKeys.some(Boolean)}
              onClick={() => change({ ...current, selectedKeys: [] })}>Clear answer</button>
            }
            <button type="button" className="button secondary" disabled={busy || Boolean(verdict)} aria-pressed={Boolean(current.markedForReview)}
              onClick={() => change({ ...current, markedForReview: !current.markedForReview })}><Flag size={16} />
              {current.markedForReview ? 'Flagged for review' : 'Flag for review'}
            </button>
          </div>
          <QuestionReport key={question.id} questionId={question.id} />
          <div className="button-row question-nav">
            <button className="button secondary" type="button" disabled={index === 0} onClick={() => setIndex(index - 1)}>Previous</button>
            <button className="button secondary" type="button" disabled={index === start.questions.length - 1} onClick={() => setIndex(index + 1)}>Next question</button>
          </div>
        </> : <Empty icon={CircleHelp} title="This attempt has no questions" />}
      </section>
      <aside className="card block">
        <h2>Questions</h2>
        <div className="question-index">
          {start.questions.map((item, position) => {
            const row = answers.get(item.id);
            const isAnswered = row?.selectedKeys.some((key) => key.trim());
            return <button className={`index-button ${isAnswered ? 'answered' : ''}`}
              key={item.id} type="button" aria-current={position === index ? 'step' : undefined}
              aria-label={`Question ${position + 1}, ${isAnswered ? 'answered' : 'unanswered'}${row?.markedForReview ? ', flagged' : ''}`}
              onClick={() => setIndex(position)}>{position + 1}{row?.markedForReview && <Flag size={10} aria-hidden />}</button>;
          })}
        </div>
        <p className="muted" role="status">{typing || pendingSaves ? 'Saving answers…' : saveError ? 'Some answers still need to be saved.' : 'Answers saved'}</p>
        {saveError && !busy && <button className="button secondary" type="button" disabled={pendingSaves > 0} onClick={() => {
          for (const id of failedSaves.current) {
            const row = answers.get(id);
            if (row) save(row);
          }
        }}>Retry saving</button>}
        {submit.error && <ErrorState error={submit.error} />}
        {confirm && !submit.isPending && !submit.isError && seconds !== 0 && <p className="notice">
          {start.questions.length - answered} unanswered. Submit this attempt?
        </p>}
        <button className="button" type="button" disabled={submit.isPending || check.isPending} onClick={() => {
          if (!confirm && !submit.isError && seconds !== 0) { setConfirm(true); return; }
          if (submitting.current || checking.current) return;
          submitting.current = true;
          submitQuiz([...answers.values()]);
        }}>{submitLabel}</button>
        {confirm && !submit.isPending && !submit.isError && seconds !== 0 && <button className="button secondary cancel-submit" type="button" onClick={() => setConfirm(false)}>Keep working</button>}
      </aside>
    </div>
  </>;
}

export function ReviewPage() {
  const { state } = useLocation() as { state: { battle?: boolean } | null };
  const { kind, id = '', attemptId = '' } = useParams();
  const valid = kind === 'quiz' || kind === 'mock';
  const base = `/${kind === 'quiz' ? 'quizzes' : 'mock-tests'}/${segment(id)}`;
  const query = useResource<QuizResult>(reviewPath(base, attemptId), valid);
  if (!valid) return <Empty title="Attempt unavailable" />;
  return <AttemptReview query={query} back={state?.battle ? { to: '/battles', label: 'Quiz battles' } : { to: kind === 'mock' ? '/practice?type=mock' : '/practice', label: 'Practice' }} />;
}

export function AttemptReview({ query, back }: {
  query: { data?: QuizResult; isPending: boolean; error: unknown; refetch: () => unknown };
  back: { to: string; label: string };
}) {
  const copy = useCopy();
  const result = query.data;
  return <>
    <PageHeading title="Attempt results" subtitle={copy(result?.quiz?.title ?? result?.mockTest?.title)} back={back} />
    <PendingState result={query} />
    {result && <>
      <section className="card block result-summary">
        <IconTile icon={Trophy} tone="warm" />
        <div><h2>{result.attempt.score ?? 0} / {result.attempt.maxScore ?? 0} marks</h2>
          <p className="muted">{result.attempt.status === 'AUTO_SUBMITTED' ? 'Time expired · ' : ''}{Number(result.attempt.accuracy ?? 0).toFixed(0)}% accuracy</p></div>
        <div className="button-row">
          <span className="tag success"><Check size={15} />{result.attempt.correctCount ?? 0} correct</span>
          <span className="tag warn"><X size={15} />{result.attempt.wrongCount ?? 0} incorrect</span>
          <span className="tag">{result.attempt.skippedCount ?? 0} skipped</span>
        </div>
      </section>
      {result.standing && <section className="card block">
        <h2>Mock test standing</h2>
        <p>Rank {result.standing.rank} of {result.standing.total} · Percentile {result.standing.percentile}</p>
      </section>}
      {Boolean(result.subjects?.length) && <section className="card block">
        <h2>Subject breakdown</h2>
        <div className="list">{result.subjects?.map((subject) => <div className="list-row" key={subject.subjectId ?? 'other'}>
          <div><strong>{copy(subject.name, 'Other questions')}</strong>
            <small>{subject.correct} correct · {subject.wrong} incorrect · {subject.skipped} skipped</small>
          </div>
          <span className="tag push">{subject.score} / {subject.maxScore} marks</span>
        </div>)}</div>
      </section>}
      <SectionHeading title="Answer review" action={<Link className="text-link" to="/progress">My progress</Link>} />
      <div className="stack">{result.review.map((item, index) => (
        <article className="card block review-card" key={item.questionId}>
          <div className="section-heading"><h2>Question {index + 1}</h2>
            <span className={`tag ${item.isCorrect === true ? 'success' : item.isCorrect === false ? 'warn' : ''}`}>
              {item.isCorrect === null ? 'Skipped' : item.isCorrect ? 'Correct' : 'Incorrect'}
            </span>
          </div>
          <RichText value={copy(item.stem)} />
          <AnswerKey typed={isTypedAnswer(item.type) || item.correctAnswer !== undefined} {...item} />
          {(item.year || item.source) && <p className="muted">{[item.year, item.source].filter(Boolean).join(' · ')}</p>}
          <QuestionReport questionId={item.questionId} />
        </article>
      ))}</div>
    </>}
  </>;
}
