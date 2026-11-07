import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  EDUCATION_LEVELS,
  slugify,
  taxonomy,
  text,
  type TaxonomyExam,
  type TaxonomyNode,
} from '../api';

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`badge ${status === 'PUBLISHED' ? 'badge-ok' : 'badge-muted'}`}>
      {status === 'PUBLISHED' ? 'Published' : 'Draft'}
    </span>
  );
}

function NodeRow({
  node,
  active,
  onOpen,
  onPublish,
  meta,
}: {
  node: TaxonomyNode;
  active?: boolean;
  onOpen?: () => void;
  onPublish: () => void;
  meta: string;
}) {
  return (
    <li className={`tree-row${active ? ' active' : ''}`}>
      {onOpen ? (
        <button type="button" className="tree-open" onClick={onOpen}>
          <strong>{text(node.name)}</strong>
          <small className="muted">{meta}</small>
        </button>
      ) : (
        <div className="tree-open">
          <strong>{text(node.name)}</strong>
          <small className="muted">{meta}</small>
        </div>
      )}
      <StatusBadge status={node.status} />
      {node.status !== 'PUBLISHED' ? (
        <button type="button" className="btn-ghost btn" onClick={onPublish}>
          Publish
        </button>
      ) : null}
    </li>
  );
}

function AddRow({
  placeholder,
  onAdd,
}: {
  placeholder: string;
  onAdd: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState('');
  return (
    <form
      className="inline-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        await onAdd(name.trim());
        setName('');
      }}
    >
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <button className="btn btn-inline" type="submit">
        Add
      </button>
    </form>
  );
}

export function ClassesExamsPage() {
  const [exams, setExams] = useState<TaxonomyExam[]>([]);
  const [level, setLevel] = useState('HS');
  const [examId, setExamId] = useState('');
  const [subjects, setSubjects] = useState<TaxonomyNode[]>([]);
  const [subjectId, setSubjectId] = useState('');
  const [topics, setTopics] = useState<TaxonomyNode[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: '', ml: '', slug: '' });

  const guard = useCallback(async (work: () => Promise<void>) => {
    setError('');
    try {
      await work();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    }
  }, []);

  const loadExams = useCallback(
    () => guard(async () => setExams(await taxonomy.exams())),
    [guard],
  );

  useEffect(() => {
    loadExams().finally(() => setLoading(false));
  }, [loadExams]);

  const loadSubjects = useCallback(
    (id: string) => guard(async () => setSubjects(await taxonomy.subjects(id))),
    [guard],
  );
  const loadTopics = useCallback(
    (id: string) => guard(async () => setTopics(await taxonomy.topics(id))),
    [guard],
  );

  function openExam(id: string) {
    setExamId(id);
    setSubjectId('');
    setTopics([]);
    void loadSubjects(id);
  }

  function openSubject(id: string) {
    setSubjectId(id);
    void loadTopics(id);
  }

  async function addExam(e: FormEvent) {
    e.preventDefault();
    const slug = slugify(form.slug || form.name);
    await guard(async () => {
      await taxonomy.createExam({
        slug,
        code: slug.toUpperCase().slice(0, 40),
        level,
        name: {
          en: form.name.trim(),
          ...(form.ml.trim() ? { ml: form.ml.trim() } : {}),
        },
      });
      setForm({ name: '', ml: '', slug: '' });
      await loadExams();
    });
  }

  const visible = exams.filter((x) => (x.level ?? 'COMPETITIVE') === level);

  return (
    <>
      <div className="page-hero">
        <div>
          <div className="chip" style={{ marginBottom: '0.65rem' }}>
            Content · curriculum
          </div>
          <h1>Classes & exams</h1>
          <p>
            Build each level’s classes, subjects and chapters. Learners only see
            what is published, at every step.
          </p>
        </div>
      </div>
      {error ? <p className="error">{error}</p> : null}

      <div className="pill-tabs" style={{ marginBottom: '1rem' }}>
        {EDUCATION_LEVELS.map(([code, label]) => (
          <button
            key={code}
            type="button"
            className={`pill-tab${code === level ? ' active' : ''}`}
            onClick={() => {
              setLevel(code);
              setExamId('');
              setSubjects([]);
              setSubjectId('');
              setTopics([]);
            }}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="tree-grid">
        <section className="panel">
          <h2>Classes & exams</h2>
          {loading ? <p className="muted">Loading…</p> : null}
          {!loading && visible.length === 0 ? (
            <p className="muted">Nothing here yet. Add the first one below.</p>
          ) : null}
          <ul className="tree-list">
            {visible.map((x) => (
              <NodeRow
                key={x.id}
                node={x}
                active={x.id === examId}
                meta={`${x.slug} · ${x._count?.questions ?? 0} questions`}
                onOpen={() => openExam(x.id)}
                onPublish={() =>
                  void guard(async () => {
                    await taxonomy.setStatus('exams', x.id, 'PUBLISHED');
                    await loadExams();
                  })
                }
              />
            ))}
          </ul>
          <form className="stack-form" onSubmit={addExam}>
            <label className="field">
              <span>Name</span>
              <input
                required
                value={form.name}
                placeholder="Class 10"
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Malayalam name</span>
              <input
                value={form.ml}
                placeholder="ക്ലാസ് 10"
                onChange={(e) => setForm({ ...form, ml: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Link name (slug)</span>
              <input
                value={form.slug}
                placeholder="ker-scert-10-en"
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
              />
              <small className="muted">
                School classes must match the app, for example ker-scert-10-en or
                ker-hse-2-science-en. See docs/mobile-app.md.
              </small>
            </label>
            <button className="btn btn-inline" type="submit">
              Add to {EDUCATION_LEVELS.find(([c]) => c === level)?.[1]}
            </button>
          </form>
        </section>

        <section className="panel">
          <h2>Subjects</h2>
          {!examId ? <p className="muted">Choose a class or exam.</p> : null}
          <ul className="tree-list">
            {subjects.map((s) => (
              <NodeRow
                key={s.id}
                node={s}
                active={s.id === subjectId}
                meta={`${s._count?.topics ?? 0} chapters · ${s._count?.questions ?? 0} questions`}
                onOpen={() => openSubject(s.id)}
                onPublish={() =>
                  void guard(async () => {
                    await taxonomy.setStatus('subjects', s.id, 'PUBLISHED');
                    await loadSubjects(examId);
                  })
                }
              />
            ))}
          </ul>
          {examId ? (
            <AddRow
              placeholder="New subject"
              onAdd={(name) =>
                guard(async () => {
                  await taxonomy.createSubject({
                    examId,
                    slug: slugify(name),
                    name: { en: name },
                  });
                  await loadSubjects(examId);
                })
              }
            />
          ) : null}
        </section>

        <section className="panel">
          <h2>Chapters</h2>
          {!subjectId ? <p className="muted">Choose a subject.</p> : null}
          <ul className="tree-list">
            {topics.map((t) => (
              <NodeRow
                key={t.id}
                node={t}
                meta={`${t._count?.questions ?? 0} questions`}
                onPublish={() =>
                  void guard(async () => {
                    await taxonomy.setStatus('topics', t.id, 'PUBLISHED');
                    await loadTopics(subjectId);
                  })
                }
              />
            ))}
          </ul>
          {subjectId ? (
            <AddRow
              placeholder="New chapter"
              onAdd={(name) =>
                guard(async () => {
                  await taxonomy.createTopic({
                    subjectId,
                    slug: slugify(name),
                    name: { en: name },
                  });
                  await loadTopics(subjectId);
                })
              }
            />
          ) : null}
        </section>
      </div>
    </>
  );
}
