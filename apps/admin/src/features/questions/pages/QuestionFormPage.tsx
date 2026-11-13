import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  createQuestion,
  getQuestion,
  listExams,
  listSubjects,
  listTopics,
  updateQuestion,
  type QuestionPayload,
} from '../api';
import { OptionsEditor } from '../components/OptionsEditor';
import { labelOf, type QuestionOption, type TaxonomyItem } from '../types';

const emptyOptions: QuestionOption[] = [
  { key: 'A', text: { en: '' }, isCorrect: true, sortOrder: 1 },
  { key: 'B', text: { en: '' }, isCorrect: false, sortOrder: 2 },
  { key: 'C', text: { en: '' }, isCorrect: false, sortOrder: 3 },
  { key: 'D', text: { en: '' }, isCorrect: false, sortOrder: 4 },
];

export function QuestionFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [exams, setExams] = useState<TaxonomyItem[]>([]);
  const [subjects, setSubjects] = useState<TaxonomyItem[]>([]);
  const [topics, setTopics] = useState<TaxonomyItem[]>([]);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [examId, setExamId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [difficulty, setDifficulty] = useState('MEDIUM');
  const [locale, setLocale] = useState('en');
  const [stemEn, setStemEn] = useState('');
  const [stemMl, setStemMl] = useState('');
  const [explanationEn, setExplanationEn] = useState('');
  const [year, setYear] = useState('');
  const [source, setSource] = useState('');
  const [tags, setTags] = useState('');
  const [isPremium, setIsPremium] = useState(false);
  const [options, setOptions] = useState<QuestionOption[]>(emptyOptions);

  useEffect(() => {
    listExams().then(setExams).catch(() => setExams([]));
  }, []);

  useEffect(() => {
    if (!examId) {
      setSubjects([]);
      return;
    }
    listSubjects(examId).then(setSubjects).catch(() => setSubjects([]));
  }, [examId]);

  useEffect(() => {
    if (!subjectId) {
      setTopics([]);
      return;
    }
    listTopics(subjectId).then(setTopics).catch(() => setTopics([]));
  }, [subjectId]);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    getQuestion(id)
      .then((q) => {
        setExamId(q.examId);
        setSubjectId(q.subjectId ?? '');
        setTopicId(q.topicId ?? '');
        setDifficulty(q.difficulty);
        setLocale(q.locale);
        setStemEn(q.stem.en ?? '');
        setStemMl(q.stem.ml ?? '');
        setExplanationEn(q.explanation?.en ?? '');
        setYear(q.year ? String(q.year) : '');
        setSource(q.source ?? '');
        setIsPremium(q.isPremium);
        setTags((q.tags ?? []).map((t) => t.tag.slug).join(', '));
        setOptions(
          q.options.map((o) => ({
            key: o.key,
            text: { en: o.text.en, ml: o.text.ml },
            isCorrect: o.isCorrect,
            sortOrder: o.sortOrder,
          })),
        );
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');

    const payload: QuestionPayload = {
      examId,
      subjectId: subjectId || undefined,
      topicId: topicId || undefined,
      type: 'MCQ',
      difficulty,
      locale,
      stem: { en: stemEn, ...(stemMl ? { ml: stemMl } : {}) },
      explanation: explanationEn ? { en: explanationEn } : undefined,
      year: year ? Number(year) : undefined,
      source: source || undefined,
      isPremium,
      options: options.map((o, i) => ({
        key: o.key,
        text: { en: o.text.en, ...(o.text.ml ? { ml: o.text.ml } : {}) },
        isCorrect: o.isCorrect,
        sortOrder: i + 1,
      })),
      tags: tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    };

    try {
      const saved = isEdit
        ? await updateQuestion(id!, payload)
        : await createQuestion(payload);
      navigate(`/content/questions/${saved.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Loading question…</p>;

  return (
    <>
      <div className="topbar">
        <div>
          <h1 style={{ margin: 0 }}>{isEdit ? 'Edit question' : 'New question'}</h1>
          <p className="muted" style={{ margin: '0.35rem 0 0' }}>
            MCQ first. Future types are supported by the schema.
          </p>
        </div>
        <Link className="btn btn-secondary btn-inline" to="/content/questions">
          Back to list
        </Link>
      </div>

      <form className="panel form-grid" onSubmit={onSubmit}>
        <label className="field">
          <span>Exam</span>
          <select
            required
            value={examId}
            onChange={(e) => {
              setExamId(e.target.value);
              setSubjectId('');
              setTopicId('');
            }}
          >
            <option value="">Select exam</option>
            {exams.map((exam) => (
              <option key={exam.id} value={exam.id}>
                {labelOf(exam.name)}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Subject</span>
          <select
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              setTopicId('');
            }}
            disabled={!examId}
          >
            <option value="">Optional</option>
            {subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {labelOf(subject.name)}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Topic</span>
          <select
            value={topicId}
            onChange={(e) => setTopicId(e.target.value)}
            disabled={!subjectId}
          >
            <option value="">Optional</option>
            {topics.map((topic) => (
              <option key={topic.id} value={topic.id}>
                {labelOf(topic.name)}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Difficulty</span>
          <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
            <option value="EASY">Easy</option>
            <option value="MEDIUM">Medium</option>
            <option value="HARD">Hard</option>
          </select>
        </label>

        <label className="field full">
          <span>Question text (EN)</span>
          <textarea
            required
            rows={3}
            value={stemEn}
            onChange={(e) => setStemEn(e.target.value)}
          />
        </label>

        <label className="field full">
          <span>Question text (ML, optional)</span>
          <textarea
            rows={2}
            value={stemMl}
            onChange={(e) => setStemMl(e.target.value)}
          />
        </label>

        <div className="field full">
          <span>Options</span>
          <OptionsEditor options={options} onChange={setOptions} />
        </div>

        <label className="field full">
          <span>Explanation (EN) · needed before publishing</span>
          <textarea
            rows={3}
            value={explanationEn}
            onChange={(e) => setExplanationEn(e.target.value)}
          />
        </label>

        <label className="field">
          <span>Exam year (makes it a previous-year question)</span>
          <input
            inputMode="numeric"
            value={year}
            onChange={(e) => setYear(e.target.value)}
          />
        </label>

        <label className="field">
          <span>Source / reference</span>
          <input value={source} onChange={(e) => setSource(e.target.value)} />
        </label>

        <label className="field">
          <span>Locale</span>
          <select value={locale} onChange={(e) => setLocale(e.target.value)}>
            <option value="en">en</option>
            <option value="ml">ml</option>
          </select>
        </label>

        <label className="field">
          <span>Tags (comma separated)</span>
          <input value={tags} onChange={(e) => setTags(e.target.value)} />
        </label>

        <label className="field checkbox">
          <input
            type="checkbox"
            checked={isPremium}
            onChange={(e) => setIsPremium(e.target.checked)}
          />
          <span>Premium question</span>
        </label>

        {error ? <div className="error full">{error}</div> : null}

        <div className="full">
          <button className="btn btn-inline" disabled={saving}>
            {saving ? 'Saving…' : isEdit ? 'Update question' : 'Create question'}
          </button>
        </div>
      </form>
    </>
  );
}
