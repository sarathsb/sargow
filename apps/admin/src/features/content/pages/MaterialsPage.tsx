import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { MOCK_MATERIALS } from '../../../lib/mockData';
import { isPresentationMode } from '../../../lib/presentationMode';
import { slugify, taxonomy, text, type TaxonomyExam, type TaxonomyNode } from '../api';
import {
  createMaterial,
  listMaterials,
  publishMaterial,
  updateMaterial,
  uploadPlatformMedia,
  type AdminMaterial,
  type MaterialInput,
} from '../materials/api';
import {
  acceptFor,
  emptyMaterialForm,
  formErrors,
  MATERIAL_KINDS,
  parseConceptMapJson,
  type MaterialFormState,
  type MaterialKind,
} from '../materials/materialForm';

type Row = AdminMaterial & {
  interactiveUrl?: string | null;
  conceptMap?: unknown;
  examId?: string | null;
  subjectId?: string | null;
  topicId?: string | null;
  versions?: Array<{ body: Record<string, string> | null; media: { mimeType: string } | null }>;
};

const KIND_LABEL = Object.fromEntries(MATERIAL_KINDS) as Record<MaterialKind, string>;

function presentationRows(): Row[] {
  return MOCK_MATERIALS.map((m) => ({
    id: m.id,
    slug: m.id,
    title: m.title,
    kind: m.type === 'NOTES' ? 'NOTE' : 'PDF',
    materialType: m.type,
    durationSec: null,
    currentVersion: 1,
    isPremium: m.premium,
    status: 'PUBLISHED',
    publishedAt: null,
    exam: null,
    topic: null,
  }));
}

function formFromRow(row: Row): MaterialFormState {
  const title = typeof row.title === 'string' ? { en: row.title } : row.title;
  const latest = row.versions?.[0];
  return {
    ...emptyMaterialForm(),
    slug: row.slug,
    titleEn: title.en ?? '',
    titleMl: title.ml ?? '',
    kind: row.kind,
    examId: row.examId ?? '',
    subjectId: row.subjectId ?? '',
    topicId: row.topicId ?? '',
    isPremium: row.isPremium,
    durationMin: row.durationSec ? String(Math.round(row.durationSec / 60)) : '',
    existingMime: latest?.media?.mimeType ?? null,
    interactiveUrl: row.interactiveUrl ?? '',
    conceptMapText: row.conceptMap ? JSON.stringify(row.conceptMap, null, 2) : '',
    bodyEn: latest?.body?.en ?? '',
    bodyMl: latest?.body?.ml ?? '',
  };
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`badge ${status === 'PUBLISHED' ? 'badge-ok' : 'badge-muted'}`}>
      {status.charAt(0) + status.slice(1).toLowerCase()}
    </span>
  );
}

export function MaterialsPage() {
  const presentation = isPresentationMode();
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Row | 'new' | null>(null);

  const load = useCallback(async () => {
    if (presentation) {
      setRows(presentationRows());
      return;
    }
    try {
      const res = await listMaterials();
      setRows(res.items as Row[]);
      setError('');
    } catch (err) {
      setRows([]);
      setError(err instanceof Error ? err.message : 'Could not load materials');
    }
  }, [presentation]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onPublish(id: string) {
    try {
      await publishMaterial(id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish');
    }
  }

  return (
    <>
      <div className="page-hero">
        <div>
          <div className="chip" style={{ marginBottom: '0.65rem' }}>
            Content · study library
          </div>
          <h1>Study materials</h1>
          <p>
            Notes, PDFs, topic reviews, images, videos, interactive activities and
            concept maps for each chapter. Learners only see what is published.
          </p>
        </div>
        {!presentation ? (
          <button type="button" className="btn btn-inline" onClick={() => setEditing('new')}>
            New material
          </button>
        ) : null}
      </div>
      {error ? <p className="error">{error}</p> : null}

      {editing ? (
        <MaterialEditor
          row={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await load();
          }}
        />
      ) : null}

      <section className="panel">
        <table className="data-table">
          <thead>
            <tr>
              <th>Title</th>
              <th>Kind</th>
              <th>Chapter</th>
              <th>Access</th>
              <th>Version</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="muted">
                  No materials yet.
                </td>
              </tr>
            ) : null}
            {rows.map((row) => (
              <tr key={row.id}>
                <td>
                  <strong>{text(row.title)}</strong>
                  <br />
                  <small className="muted">{row.slug}</small>
                </td>
                <td>{KIND_LABEL[row.kind] ?? row.materialType}</td>
                <td>{row.topic ? text(row.topic.name) : '—'}</td>
                <td>{row.isPremium ? 'Premium' : 'Free'}</td>
                <td>v{row.currentVersion}</td>
                <td>
                  <StatusBadge status={row.status} />
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {!presentation ? (
                    <>
                      <button type="button" className="btn btn-ghost" onClick={() => setEditing(row)}>
                        Edit
                      </button>
                      {row.status !== 'PUBLISHED' ? (
                        <button
                          type="button"
                          className="btn btn-inline"
                          onClick={() => void onPublish(row.id)}
                        >
                          Publish
                        </button>
                      ) : null}
                    </>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

function MaterialEditor({
  row,
  onClose,
  onSaved,
}: {
  row: Row | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [form, setForm] = useState<MaterialFormState>(() =>
    row ? formFromRow(row) : emptyMaterialForm(),
  );
  const [file, setFile] = useState<File | null>(null);
  const [exams, setExams] = useState<TaxonomyExam[]>([]);
  const [subjects, setSubjects] = useState<TaxonomyNode[]>([]);
  const [topics, setTopics] = useState<TaxonomyNode[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof MaterialFormState>(key: K, value: MaterialFormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  useEffect(() => {
    taxonomy.exams().then(setExams, () => setExams([]));
  }, []);
  useEffect(() => {
    if (!form.examId) return setSubjects([]);
    taxonomy.subjects(form.examId).then(setSubjects, () => setSubjects([]));
  }, [form.examId]);
  useEffect(() => {
    if (!form.subjectId) return setTopics([]);
    taxonomy.topics(form.subjectId).then(setTopics, () => setTopics([]));
  }, [form.subjectId]);

  const accept = acceptFor(form.kind);
  const map = form.conceptMapText.trim() ? parseConceptMapJson(form.conceptMapText) : null;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const problems = formErrors({
      ...form,
      file: file ? { name: file.name, type: file.type } : null,
    });
    setErrors(problems);
    if (problems.length) return;
    setSaving(true);
    try {
      const mediaId = file ? (await uploadPlatformMedia(file)).id : undefined;
      const title: Record<string, string> = { en: form.titleEn.trim() };
      if (form.titleMl.trim()) title.ml = form.titleMl.trim();
      const input: Omit<MaterialInput, 'slug'> = {
        title,
        kind: form.kind,
        examId: form.examId || undefined,
        subjectId: form.subjectId || undefined,
        topicId: form.topicId || undefined,
        isPremium: form.isPremium,
        mediaId,
      };
      if (form.kind === 'VIDEO' && Number(form.durationMin) > 0) {
        input.durationSec = Math.round(Number(form.durationMin) * 60);
      }
      if (form.kind === 'INTERACTIVE') input.interactiveUrl = form.interactiveUrl.trim();
      if (form.kind === 'CONCEPT_MAP' && map?.map) input.conceptMap = map.map;
      if (form.kind === 'NOTE') {
        const body: Record<string, string> = {};
        if (form.bodyEn.trim()) body.en = form.bodyEn.trim();
        if (form.bodyMl.trim()) body.ml = form.bodyMl.trim();
        const before = row ? formFromRow(row) : null;
        // Only send the body (which creates a new version) when it changed.
        if (!before || before.bodyEn !== form.bodyEn || before.bodyMl !== form.bodyMl) {
          input.body = body;
        }
      }
      if (row) await updateMaterial(row.id, input);
      else await createMaterial({ ...input, slug: form.slug.trim() });
      await onSaved();
    } catch (err) {
      setErrors([err instanceof Error ? err.message : 'Could not save']);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="panel form-grid" onSubmit={onSubmit} style={{ marginBottom: 16 }}>
      <h2 style={{ gridColumn: '1 / -1', margin: 0 }}>
        {row ? `Edit ${text(row.title)}` : 'New material'}
      </h2>
      <label>
        Kind
        <select value={form.kind} onChange={(e) => set('kind', e.target.value as MaterialKind)}>
          {MATERIAL_KINDS.map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Title (English)
        <input
          value={form.titleEn}
          onChange={(e) => {
            set('titleEn', e.target.value);
            if (!row) set('slug', slugify(e.target.value));
          }}
        />
      </label>
      <label>
        Title (Malayalam)
        <input value={form.titleMl} onChange={(e) => set('titleMl', e.target.value)} />
      </label>
      <label>
        Slug
        <input value={form.slug} disabled={Boolean(row)} onChange={(e) => set('slug', e.target.value)} />
      </label>
      <label>
        Class / exam
        <select
          value={form.examId}
          onChange={(e) => setForm((f) => ({ ...f, examId: e.target.value, subjectId: '', topicId: '' }))}
        >
          <option value="">Choose…</option>
          {exams.map((x) => (
            <option key={x.id} value={x.id}>
              {text(x.name)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Subject
        <select
          value={form.subjectId}
          onChange={(e) => setForm((f) => ({ ...f, subjectId: e.target.value, topicId: '' }))}
        >
          <option value="">Choose…</option>
          {subjects.map((x) => (
            <option key={x.id} value={x.id}>
              {text(x.name)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Chapter
        <select value={form.topicId} onChange={(e) => set('topicId', e.target.value)}>
          <option value="">Choose…</option>
          {topics.map((x) => (
            <option key={x.id} value={x.id}>
              {text(x.name)}
            </option>
          ))}
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          checked={form.isPremium}
          onChange={(e) => set('isPremium', e.target.checked)}
        />{' '}
        Premium only
      </label>

      {accept ? (
        <label>
          {form.kind === 'CONCEPT_MAP' ? 'Image (or use JSON below)' : 'File'}
          <input type="file" accept={accept} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          {form.existingMime && !file ? (
            <small className="muted">Saved file: {form.existingMime}. Choose a file to replace it.</small>
          ) : null}
        </label>
      ) : null}
      {form.kind === 'VIDEO' ? (
        <label>
          Length (minutes)
          <input
            type="number"
            min={1}
            value={form.durationMin}
            onChange={(e) => set('durationMin', e.target.value)}
          />
        </label>
      ) : null}
      {form.kind === 'INTERACTIVE' ? (
        <label style={{ gridColumn: '1 / -1' }}>
          Activity link (https, GeoGebra or PhET)
          <input
            placeholder="https://www.geogebra.org/m/…"
            value={form.interactiveUrl}
            onChange={(e) => set('interactiveUrl', e.target.value)}
          />
        </label>
      ) : null}
      {form.kind === 'CONCEPT_MAP' ? (
        <label style={{ gridColumn: '1 / -1' }}>
          Concept map JSON
          <textarea
            rows={8}
            placeholder='{"nodes":[{"id":"force","label":{"en":"Force","ml":"ബലം"}}],"edges":[]}'
            value={form.conceptMapText}
            onChange={(e) => set('conceptMapText', e.target.value)}
          />
          <small className="muted">
            {map?.map
              ? `${map.map.nodes.length} nodes · ${map.map.edges.length} links`
              : (map?.error ?? 'Leave empty to use an image instead.')}
          </small>
        </label>
      ) : null}
      {form.kind === 'NOTE' ? (
        <>
          <label style={{ gridColumn: '1 / -1' }}>
            Note (English)
            <textarea rows={8} value={form.bodyEn} onChange={(e) => set('bodyEn', e.target.value)} />
          </label>
          <label style={{ gridColumn: '1 / -1' }}>
            Note (Malayalam)
            <textarea rows={8} value={form.bodyMl} onChange={(e) => set('bodyMl', e.target.value)} />
          </label>
        </>
      ) : null}

      {errors.length ? (
        <ul className="error" style={{ gridColumn: '1 / -1' }}>
          {errors.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      ) : null}
      <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8 }}>
        <button className="btn btn-inline" type="submit" disabled={saving}>
          {saving ? 'Saving…' : row ? 'Save changes' : 'Create as draft'}
        </button>
        <button className="btn btn-ghost" type="button" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}
