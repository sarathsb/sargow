import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getQuestion, transitionQuestion } from '../api';
import { ReportsCard } from '../components/ReportsCard';
import { StatusBadge } from '../components/StatusBadge';
import { labelOf, type Question } from '../types';

export function QuestionPreviewPage() {
  const { id } = useParams();
  const [question, setQuestion] = useState<Question | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  async function load() {
    if (!id) return;
    setLoading(true);
    try {
      setQuestion(await getQuestion(id));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function run(
    action: 'submit-for-review' | 'approve' | 'publish' | 'unpublish' | 'archive',
  ) {
    if (!id) return;
    setBusy(true);
    try {
      setQuestion(await transitionQuestion(id, action));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p className="muted">Loading preview…</p>;
  if (!question) return <div className="error">{error || 'Question not found'}</div>;

  return (
    <>
      <div className="topbar">
        <div>
          <h1 style={{ margin: 0 }}>Question preview</h1>
          <p className="muted" style={{ margin: '0.35rem 0 0' }}>
            {labelOf(question.exam?.name)} · {question.difficulty}
          </p>
        </div>
        <div className="action-row">
          <Link className="btn btn-secondary btn-inline" to="/content/questions">
            List
          </Link>
          <Link
            className="btn btn-secondary btn-inline"
            to={`/content/questions/${question.id}/edit`}
          >
            Edit
          </Link>
          <Link
            className="btn btn-secondary btn-inline"
            to={`/content/questions/${question.id}/review`}
          >
            Review
          </Link>
        </div>
      </div>

      {error ? <div className="error">{error}</div> : null}

      <ReportsCard questionId={question.id} />

      <div className="panel">
        <div className="preview-meta">
          <StatusBadge status={question.status} />
          <span className="muted">{question.type}</span>
          <span className="muted">{question.locale}</span>
          {question.isPremium ? <span className="badge badge-warn">Premium</span> : null}
        </div>

        <h2 className="preview-stem">{labelOf(question.stem)}</h2>
        {question.stem.ml ? <p className="muted">{question.stem.ml}</p> : null}

        <ul className="preview-options">
          {question.options.map((option) => (
            <li key={option.key} className={option.isCorrect ? 'correct' : ''}>
              <strong>{option.key}.</strong> {labelOf(option.text)}
              {option.isCorrect ? <span className="badge badge-ok">Correct</span> : null}
            </li>
          ))}
        </ul>

        {question.explanation?.en ? (
          <div className="explanation">
            <h3>Explanation</h3>
            <p>{question.explanation.en}</p>
          </div>
        ) : null}

        <div className="meta-grid">
          <div>
            <strong>Subject</strong>
            <div>{labelOf(question.subject?.name)}</div>
          </div>
          <div>
            <strong>Topic</strong>
            <div>{labelOf(question.topic?.name)}</div>
          </div>
          <div>
            <strong>Source</strong>
            <div>{question.source || '—'}</div>
          </div>
          <div>
            <strong>Past paper</strong>
            <div>
              {[
                question.paperCode,
                question.paperQuestionNo ? `Q ${question.paperQuestionNo}` : null,
                question.examDate?.slice(0, 10),
                question.keyStatus ? `${question.keyStatus.toLowerCase()} key` : null,
              ]
                .filter(Boolean)
                .join(' · ') || '—'}
            </div>
          </div>
          <div>
            <strong>Created by</strong>
            <div>{question.createdBy?.displayName || question.createdBy?.email || '—'}</div>
          </div>
          <div>
            <strong>Reviewed by</strong>
            <div>{question.reviewedBy?.displayName || question.reviewedBy?.email || '—'}</div>
          </div>
        </div>

        <div className="action-row" style={{ marginTop: '1rem' }}>
          {question.status === 'DRAFT' ? (
            <button className="btn btn-inline" disabled={busy} onClick={() => run('submit-for-review')}>
              Submit for review
            </button>
          ) : null}
          {question.status === 'REVIEW' ? (
            <button className="btn btn-inline" disabled={busy} onClick={() => run('approve')}>
              Approve
            </button>
          ) : null}
          {question.status === 'APPROVED' ? (
            <button className="btn btn-inline" disabled={busy} onClick={() => run('publish')}>
              Publish
            </button>
          ) : null}
          {question.status === 'PUBLISHED' ? (
            <button className="btn btn-inline" disabled={busy} onClick={() => run('unpublish')}>
              Unpublish
            </button>
          ) : null}
          {question.status !== 'RETIRED' ? (
            <button
              className="btn btn-secondary btn-inline"
              disabled={busy}
              onClick={() => run('archive')}
            >
              Archive
            </button>
          ) : null}
        </div>
      </div>
    </>
  );
}
