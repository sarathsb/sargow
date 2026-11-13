import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MOCK_QUESTIONS } from '../../../lib/mockData';
import { isPresentationMode } from '../../../lib/presentationMode';
import {
  deleteQuestion,
  listExams,
  listQuestions,
  listSubjects,
  listTopics,
  transitionQuestion,
} from '../api';
import { StatusBadge } from '../components/StatusBadge';
import { labelOf, type Question, type TaxonomyItem } from '../types';

export function QuestionListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [items, setItems] = useState<Question[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [usingMock, setUsingMock] = useState(false);
  const [exams, setExams] = useState<TaxonomyItem[]>([]);
  const [subjects, setSubjects] = useState<TaxonomyItem[]>([]);
  const [topics, setTopics] = useState<TaxonomyItem[]>([]);

  const filters = useMemo(
    () => ({
      page: Number(searchParams.get('page') ?? '1'),
      search: searchParams.get('search') ?? '',
      examId: searchParams.get('examId') ?? '',
      subjectId: searchParams.get('subjectId') ?? '',
      topicId: searchParams.get('topicId') ?? '',
      difficulty: searchParams.get('difficulty') ?? '',
      status: searchParams.get('status') ?? '',
      sort: searchParams.get('sort') ?? 'updatedAt_desc',
    }),
    [searchParams],
  );

  useEffect(() => {
    listExams().then(setExams).catch(() => setExams([]));
  }, []);

  useEffect(() => {
    if (!filters.examId) {
      setSubjects([]);
      return;
    }
    listSubjects(filters.examId).then(setSubjects).catch(() => setSubjects([]));
  }, [filters.examId]);

  useEffect(() => {
    if (!filters.subjectId) {
      setTopics([]);
      return;
    }
    listTopics(filters.subjectId).then(setTopics).catch(() => setTopics([]));
  }, [filters.subjectId]);

  async function load() {
    setLoading(true);
    setError('');
    if (isPresentationMode()) {
      setItems(MOCK_QUESTIONS as Question[]);
      setTotal(MOCK_QUESTIONS.length);
      setUsingMock(true);
      setLoading(false);
      return;
    }
    try {
      const res = await listQuestions({
        page: filters.page,
        limit: 20,
        search: filters.search || undefined,
        examId: filters.examId || undefined,
        subjectId: filters.subjectId || undefined,
        topicId: filters.topicId || undefined,
        difficulty: filters.difficulty || undefined,
        status: filters.status || undefined,
        sort: filters.sort,
      });
      setItems(res.items);
      setTotal(res.meta.total);
      setUsingMock(false);
    } catch (err) {
      setItems([]);
      setTotal(0);
      setUsingMock(false);
      setError(err instanceof Error ? err.message : 'Failed to load questions');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(searchParams);
    if (!value) next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.set('page', '1');
    if (key === 'examId') {
      next.delete('subjectId');
      next.delete('topicId');
    }
    if (key === 'subjectId') next.delete('topicId');
    setSearchParams(next);
  }

  async function onAction(
    id: string,
    action: 'submit-for-review' | 'approve' | 'publish' | 'unpublish' | 'archive',
  ) {
    try {
      await transitionQuestion(id, action);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    }
  }

  async function onDelete(id: string) {
    if (!window.confirm('Soft-delete this question?')) return;
    try {
      await deleteQuestion(id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / 20));

  return (
    <>
      <div className="page-hero">
        <div>
          <div className="chip" style={{ marginBottom: '0.65rem' }}>
            {usingMock ? 'Presentation mode · sample bank' : 'Live question bank'}
          </div>
          <h1>Question bank</h1>
          <p>Author, review, and publish PSC · SSC · Banking items with a clear workflow.</p>
        </div>
        <div className="page-actions">
          <Link className="btn btn-ghost" to="/content/questions/import">
            Import CSV
          </Link>
          <Link className="btn btn-inline" to="/content/questions/new">
            New question
          </Link>
        </div>
      </div>

      <div className="panel filters">
        <input
          placeholder="Search question text or source"
          value={filters.search}
          onChange={(e) => setFilter('search', e.target.value)}
        />
        <select
          value={filters.examId}
          onChange={(e) => setFilter('examId', e.target.value)}
        >
          <option value="">All exams</option>
          {exams.map((exam) => (
            <option key={exam.id} value={exam.id}>
              {labelOf(exam.name)}
            </option>
          ))}
        </select>
        <select
          value={filters.subjectId}
          onChange={(e) => setFilter('subjectId', e.target.value)}
          disabled={!filters.examId}
        >
          <option value="">All subjects</option>
          {subjects.map((subject) => (
            <option key={subject.id} value={subject.id}>
              {labelOf(subject.name)}
            </option>
          ))}
        </select>
        <select
          value={filters.topicId}
          onChange={(e) => setFilter('topicId', e.target.value)}
          disabled={!filters.subjectId}
        >
          <option value="">All topics</option>
          {topics.map((topic) => (
            <option key={topic.id} value={topic.id}>
              {labelOf(topic.name)}
            </option>
          ))}
        </select>
        <select
          value={filters.difficulty}
          onChange={(e) => setFilter('difficulty', e.target.value)}
        >
          <option value="">Difficulty</option>
          <option value="EASY">Easy</option>
          <option value="MEDIUM">Medium</option>
          <option value="HARD">Hard</option>
        </select>
        <select
          value={filters.status}
          onChange={(e) => setFilter('status', e.target.value)}
        >
          <option value="">Status</option>
          <option value="DRAFT">Draft</option>
          <option value="REVIEW">Review</option>
          <option value="APPROVED">Approved</option>
          <option value="PUBLISHED">Published</option>
          <option value="RETIRED">Retired</option>
        </select>
      </div>

      {error ? <div className="error">{error}</div> : null}

      <div className="panel" style={{ marginTop: '1rem', overflowX: 'auto' }}>
        {loading ? (
          <p className="muted">Loading questions…</p>
        ) : items.length === 0 ? (
          <p className="muted">No questions match these filters.</p>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Question</th>
                <th>Exam</th>
                <th>Topic</th>
                <th>Difficulty</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((q) => (
                <tr key={q.id}>
                  <td>
                    <div className="cell-title">{labelOf(q.stem)}</div>
                    <div className="muted">{q.type}</div>
                  </td>
                  <td>{labelOf(q.exam?.name)}</td>
                  <td>{labelOf(q.topic?.name)}</td>
                  <td>{q.difficulty}</td>
                  <td>
                    <StatusBadge status={q.status} />
                  </td>
                  <td className="actions">
                    <Link to={`/content/questions/${q.id}`}>Preview</Link>
                    <Link to={`/content/questions/${q.id}/edit`}>Edit</Link>
                    <Link to={`/content/questions/${q.id}/review`}>Review</Link>
                    {q.status === 'DRAFT' ? (
                      <button type="button" onClick={() => onAction(q.id, 'submit-for-review')}>
                        Submit
                      </button>
                    ) : null}
                    {q.status === 'REVIEW' ? (
                      <button type="button" onClick={() => onAction(q.id, 'approve')}>
                        Approve
                      </button>
                    ) : null}
                    {q.status === 'APPROVED' ? (
                      <button type="button" onClick={() => onAction(q.id, 'publish')}>
                        Publish
                      </button>
                    ) : null}
                    {q.status === 'PUBLISHED' ? (
                      <button type="button" onClick={() => onAction(q.id, 'unpublish')}>
                        Unpublish
                      </button>
                    ) : null}
                    {q.status !== 'RETIRED' ? (
                      <button type="button" onClick={() => onAction(q.id, 'archive')}>
                        Archive
                      </button>
                    ) : null}
                    <button type="button" onClick={() => onDelete(q.id)}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <div className="pager">
          <button
            type="button"
            className="btn btn-secondary btn-inline"
            disabled={filters.page <= 1}
            onClick={() => setFilter('page', String(filters.page - 1))}
          >
            Previous
          </button>
          <span className="muted">
            Page {filters.page} / {totalPages} · {total} total
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-inline"
            disabled={filters.page >= totalPages}
            onClick={() => setFilter('page', String(filters.page + 1))}
          >
            Next
          </button>
        </div>
      </div>
    </>
  );
}
