import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getQuestion, transitionQuestion } from '../api';
import { StatusBadge } from '../components/StatusBadge';
import { labelOf, type Question } from '../types';

const checklist = [
  'Stem is clear and unambiguous',
  'Exactly one correct option for MCQ',
  'Distractors are plausible',
  'Explanation is accurate',
  'Exam / subject / topic tagging is correct',
  'Language and source metadata look right',
];

export function QuestionReviewPage() {
  const { id } = useParams();
  const [question, setQuestion] = useState<Question | null>(null);
  const [error, setError] = useState('');
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    getQuestion(id)
      .then(setQuestion)
      .catch((err: Error) => setError(err.message));
  }, [id]);

  const allChecked = checklist.every((_, i) => checked[i]);

  async function approve() {
    if (!id || !allChecked) return;
    setBusy(true);
    try {
      setQuestion(await transitionQuestion(id, 'approve'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approve failed');
    } finally {
      setBusy(false);
    }
  }

  if (error && !question) return <div className="error">{error}</div>;
  if (!question) return <p className="muted">Loading review…</p>;

  return (
    <>
      <div className="topbar">
        <div>
          <h1 style={{ margin: 0 }}>Review question</h1>
          <p className="muted" style={{ margin: '0.35rem 0 0' }}>
            Content must pass review before publish.
          </p>
        </div>
        <Link className="btn btn-secondary btn-inline" to={`/content/questions/${question.id}`}>
          Open preview
        </Link>
      </div>

      {error ? <div className="error">{error}</div> : null}

      <div className="card-grid">
        <div className="panel">
          <div className="preview-meta">
            <StatusBadge status={question.status} />
            <span className="muted">{question.difficulty}</span>
          </div>
          <h2 className="preview-stem">{labelOf(question.stem)}</h2>
          <ul className="preview-options">
            {question.options.map((option) => (
              <li key={option.key} className={option.isCorrect ? 'correct' : ''}>
                <strong>{option.key}.</strong> {labelOf(option.text)}
              </li>
            ))}
          </ul>
          {question.explanation?.en ? (
            <div className="explanation">
              <h3>Explanation</h3>
              <p>{question.explanation.en}</p>
            </div>
          ) : (
            <p className="muted">No explanation provided.</p>
          )}
        </div>

        <div className="panel">
          <h2>Review checklist</h2>
          <div className="checklist">
            {checklist.map((item, index) => (
              <label key={item} className="checkbox">
                <input
                  type="checkbox"
                  checked={Boolean(checked[index])}
                  onChange={(e) =>
                    setChecked((prev) => ({ ...prev, [index]: e.target.checked }))
                  }
                />
                <span>{item}</span>
              </label>
            ))}
          </div>

          <div className="action-row" style={{ marginTop: '1rem' }}>
            {question.status === 'DRAFT' ? (
              <button
                className="btn btn-inline"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    setQuestion(await transitionQuestion(question.id, 'submit-for-review'));
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Submit failed');
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Move to review
              </button>
            ) : null}
            <button
              className="btn btn-inline"
              disabled={busy || !allChecked || question.status !== 'REVIEW'}
              onClick={approve}
            >
              Approve question
            </button>
          </div>
          <p className="muted" style={{ marginTop: '0.75rem' }}>
            Approval requires `question.approve`. Publish remains a separate step.
          </p>
        </div>
      </div>
    </>
  );
}
