import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  MOCK_BLOGS,
  MOCK_CAMPAIGNS,
  MOCK_COUPONS,
  MOCK_FEATURE_FLAGS,
  MOCK_LEADERBOARD,
  MOCK_MATERIALS,
  MOCK_PLANS,
  MOCK_SUPPORT_TICKETS,
  MOCK_TAXONOMY,
  MOCK_TIMETABLE,
  MOCK_USERS,
} from '../lib/mockData';
import { isPresentationMode } from '../lib/presentationMode';
import {
  adminListBlogs,
  adminListMaterials,
  analyticsSummary,
  createAffiliate,
  createBanner,
  createBlog,
  createCampaign,
  createCoupon,
  createMaterial,
  createTaxonomySubject,
  createTimetableSlot,
  deleteTimetableSlot,
  exportReport,
  listAdminReviews,
  listAdminRoles,
  listAdminUsers,
  listAffiliates,
  patchAdminUserStatus,
  listAuditLogs,
  listBanners,
  listCampaigns,
  listCoupons,
  listFeatureFlags,
  listParentLinks,
  listSupportTickets,
  listTaxonomyExams,
  listTaxonomySubjects,
  listTimetable,
  localized,
  parentPortalSummary,
  publishBlog,
  publishMaterial,
  sendCampaign,
  subscriptionAnalytics,
  upsertFeatureFlag,
  type ParentLink,
  type TimetableSlot,
} from '../features/ops/api';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function PageHero({
  chip,
  title,
  blurb,
  action,
}: {
  chip: string;
  title: string;
  blurb: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-hero">
      <div>
        <div className="chip" style={{ marginBottom: '0.65rem' }}>
          {chip}
        </div>
        <h1>{title}</h1>
        <p>{blurb}</p>
      </div>
      {action}
    </div>
  );
}

function LiveBadge({ live }: { live: boolean }) {
  return (
    <span className={`badge ${live ? 'badge-ok' : 'badge-warn'}`}>
      {live ? 'Live API' : 'Presentation / empty'}
    </span>
  );
}

export function ExamTaxonomyPage() {
  const [exams, setExams] = useState<
    Array<{
      id: string;
      code: string;
      name: Record<string, string> | string;
      status: string;
      _count?: { subjects: number; questions: number };
    }>
  >([]);
  const [subjects, setSubjects] = useState<
    Array<{
      id: string;
      name: Record<string, string> | string;
      _count?: { topics: number; questions: number };
    }>
  >([]);
  const [active, setActive] = useState('');
  const [live, setLive] = useState(false);
  const [subjectName, setSubjectName] = useState('');
  const [error, setError] = useState('');

  async function load() {
    if (isPresentationMode()) {
      setExams(
        MOCK_TAXONOMY.map((e) => ({
          id: e.id,
          code: e.code,
          name: e.name,
          status: 'PUBLISHED',
          _count: {
            subjects: e.subjects.length,
            questions: e.subjects.reduce((n, s) => n + s.questions, 0),
          },
        })),
      );
      setActive(MOCK_TAXONOMY[0].id);
      setLive(false);
      return;
    }
    try {
      const rows = await listTaxonomyExams();
      setExams(rows);
      setActive((id) => id || rows[0]?.id || '');
      setLive(true);
    } catch (err) {
      setExams([]);
      setActive('');
      setLive(false);
      setError(err instanceof Error ? err.message : 'Failed to load taxonomy');
    }
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!active) {
      setSubjects([]);
      return;
    }
    if (isPresentationMode()) {
      const mock = MOCK_TAXONOMY.find((e) => e.id === active);
      setSubjects(
        (mock?.subjects ?? []).map((s) => ({
          id: s.id,
          name: s.name,
          _count: { topics: s.topics, questions: s.questions },
        })),
      );
      return;
    }
    if (!live) {
      setSubjects([]);
      return;
    }
    listTaxonomySubjects(active)
      .then(setSubjects)
      .catch(() => setSubjects([]));
  }, [active, live]);

  async function onAddSubject(e: FormEvent) {
    e.preventDefault();
    if (!live || !active || !subjectName.trim()) return;
    setError('');
    try {
      const slug = subjectName.trim().toLowerCase().replace(/\s+/g, '-');
      await createTaxonomySubject({
        examId: active,
        slug,
        name: { en: subjectName.trim() },
      });
      setSubjectName('');
      setSubjects(await listTaxonomySubjects(active));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  const exam = exams.find((e) => e.id === active) ?? exams[0];

  return (
    <>
      <PageHero
        chip="Content · taxonomy"
        title="Exam taxonomy"
        blurb="Map exams → subjects → topics that power filters, quizzes, and study tracks."
        action={<LiveBadge live={live} />}
      />
      {error ? <p className="error">{error}</p> : null}
      <div className="layout-2">
        <section className="panel">
          <h2>Exams</h2>
          <div className="pill-tabs">
            {exams.map((e) => (
              <button
                key={e.id}
                type="button"
                className={`pill-tab${e.id === active ? ' active' : ''}`}
                onClick={() => setActive(e.id)}
              >
                {e.code}
              </button>
            ))}
          </div>
          <ul className="activity-list" style={{ marginTop: '1rem' }}>
            {subjects.map((s) => (
              <li key={s.id} className="activity-item">
                <span className="tone-dot tone-ok" />
                <div>
                  <strong>{localized(s.name)}</strong>
                  <div className="muted" style={{ fontSize: '0.85rem' }}>
                    {s._count?.topics ?? 0} topics ·{' '}
                    {(s._count?.questions ?? 0).toLocaleString('en-IN')} questions
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {live ? (
            <form onSubmit={onAddSubject} className="form-grid" style={{ marginTop: 16 }}>
              <input
                placeholder="New subject name"
                value={subjectName}
                onChange={(ev) => setSubjectName(ev.target.value)}
              />
              <button className="btn btn-inline" type="submit">
                Add subject
              </button>
            </form>
          ) : null}
        </section>
        <section className="panel">
          <h2>{exam ? localized(exam.name) : '—'}</h2>
          <p className="muted">Used by question bank filters and mobile study tracks.</p>
          <div className="card-grid" style={{ marginTop: '1rem' }}>
            <div className="stat-card">
              <h3>Subjects</h3>
              <p>{exam?._count?.subjects ?? subjects.length}</p>
            </div>
            <div className="stat-card">
              <h3>Questions</h3>
              <p>{(exam?._count?.questions ?? 0).toLocaleString('en-IN')}</p>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

export function BlogsPage() {
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [live, setLive] = useState(false);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [error, setError] = useState('');

  async function load() {
    if (isPresentationMode()) {
      setItems(MOCK_BLOGS as unknown as Array<Record<string, unknown>>);
      setLive(false);
      return;
    }
    try {
      const res = await adminListBlogs();
      setItems(res.items);
      setLive(true);
    } catch (err) {
      setItems([]);
      setLive(false);
      setError(err instanceof Error ? err.message : 'Failed to load blogs');
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!live || !title.trim() || !slug.trim()) return;
    setError('');
    try {
      await createBlog({
        slug: slug.trim(),
        title: { en: title.trim() },
        body: { en: `${title.trim()} — draft body` },
        excerpt: { en: title.trim() },
      });
      setTitle('');
      setSlug('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  return (
    <>
      <PageHero
        chip="Editorial"
        title="Blogs & guidance"
        blurb="Publish aspirant-facing articles that surface in the mobile Study feed."
        action={<LiveBadge live={live} />}
      />
      {error ? <p className="error">{error}</p> : null}
      {live ? (
        <form className="panel form-grid" onSubmit={onCreate} style={{ marginBottom: 16 }}>
          <input placeholder="Slug" value={slug} onChange={(e) => setSlug(e.target.value)} />
          <input placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <button className="btn btn-inline" type="submit">
            New draft
          </button>
        </form>
      ) : null}
      <section className="panel table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Title</th>
              <th>Locale</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((b) => {
              const id = String(b.id);
              const status = String(b.status ?? 'DRAFT');
              return (
                <tr key={id}>
                  <td className="cell-title">
                    {localized(b.title as never) || String(b.title ?? '')}
                  </td>
                  <td>{String(b.locale ?? 'en')}</td>
                  <td>
                    <span
                      className={`badge ${status === 'PUBLISHED' ? 'badge-ok' : 'badge-warn'}`}
                    >
                      {status}
                    </span>
                  </td>
                  <td>
                    {live && status !== 'PUBLISHED' ? (
                      <button
                        type="button"
                        className="btn btn-inline"
                        onClick={() => publishBlog(id).then(load)}
                      >
                        Publish
                      </button>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </>
  );
}

export function MaterialsPage() {
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [live, setLive] = useState(false);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [error, setError] = useState('');

  async function load() {
    if (isPresentationMode()) {
      setItems(MOCK_MATERIALS as unknown as Array<Record<string, unknown>>);
      setLive(false);
      setError('');
      return;
    }
    try {
      const res = await adminListMaterials();
      setItems(res.items);
      setLive(true);
      setError('');
    } catch (err) {
      setItems([]);
      setLive(false);
      setError(err instanceof Error ? err.message : 'Failed to load materials');
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!live || !title.trim() || !slug.trim()) return;
    await createMaterial({
      slug: slug.trim(),
      title: { en: title.trim() },
      materialType: 'NOTES',
    });
    setTitle('');
    setSlug('');
    await load();
  }

  return (
    <>
      <PageHero
        chip="Study library"
        title="Study materials"
        blurb="Notes and PDFs for Kerala-first exam prep — free and premium."
        action={<LiveBadge live={live} />}
      />
      {error ? <p className="error">{error}</p> : null}
      {live ? (
        <form className="panel form-grid" onSubmit={onCreate} style={{ marginBottom: 16 }}>
          <input placeholder="Slug" value={slug} onChange={(e) => setSlug(e.target.value)} />
          <input placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <button className="btn btn-inline" type="submit">
            Create material
          </button>
        </form>
      ) : null}
      <div className="module-grid">
        {items.map((m) => {
          const id = String(m.id);
          const status = String(m.status ?? 'DRAFT');
          return (
            <article key={id} className="module-tile feature-card">
              <div className="chip">{String(m.materialType ?? m.type ?? 'NOTES')}</div>
              <h3>{localized(m.title as never) || String(m.title ?? '')}</h3>
              <p>
                {status}
                {m.isPremium ? ' · Premium' : ''}
              </p>
              {live && status !== 'PUBLISHED' ? (
                <button
                  type="button"
                  className="btn btn-inline"
                  onClick={() => publishMaterial(id).then(load)}
                >
                  Publish
                </button>
              ) : null}
            </article>
          );
        })}
      </div>
    </>
  );
}

function userStatusLabel(isSuspended: boolean, isActive: boolean) {
  if (isSuspended) return 'SUSPENDED';
  if (!isActive) return 'INACTIVE';
  return 'ACTIVE';
}

export function UsersPage() {
  const [q, setQ] = useState('');
  const [liveRows, setLiveRows] = useState<
    Array<{
      id: string;
      name: string;
      email: string;
      role: string;
      plan: string;
      status: string;
      isSuspended: boolean;
    }>
  >([]);
  const [live, setLive] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const presentation = isPresentationMode();

  const mockRows = useMemo(
    () =>
      MOCK_USERS.filter(
        (u) =>
          u.name.toLowerCase().includes(q.toLowerCase()) ||
          u.email.toLowerCase().includes(q.toLowerCase()),
      ),
    [q],
  );

  async function load() {
    if (presentation) {
      setLiveRows([]);
      setLive(false);
      setLoadError(null);
      return;
    }
    try {
      const res = await listAdminUsers({ search: q });
      setLiveRows(
        res.items.map((u) => ({
          id: u.id,
          name: u.displayName ?? u.email ?? u.id.slice(0, 8),
          email: u.email ?? '—',
          role: u.roles.map((r) => r.code).join(', ') || '—',
          plan: u.planName ?? 'Free',
          status: userStatusLabel(u.isSuspended, u.isActive),
          isSuspended: u.isSuspended,
        })),
      );
      setLive(true);
      setLoadError(null);
    } catch (e) {
      setLiveRows([]);
      setLive(false);
      setLoadError(e instanceof Error ? e.message : 'Failed to load users');
    }
  }

  useEffect(() => {
    void load();
  }, [presentation, q]);

  async function toggleSuspend(id: string, isSuspended: boolean) {
    await patchAdminUserStatus(id, { isSuspended: !isSuspended });
    await load();
  }

  const rows = presentation
    ? mockRows.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        plan: u.plan,
        status: u.status,
        isSuspended: u.status === 'SUSPENDED',
      }))
    : liveRows;

  return (
    <>
      <PageHero
        chip="Platform accounts"
        title="Users"
        blurb="Learner, staff, and operator accounts with plan and status controls."
        action={<LiveBadge live={presentation ? false : live} />}
      />
      {loadError && !presentation ? (
        <p className="muted" style={{ marginBottom: '1rem' }}>
          {loadError}
        </p>
      ) : null}
      <div className="panel filters" style={{ marginBottom: '1rem' }}>
        <input
          placeholder="Search name or email"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <section className="panel table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>User</th>
              <th>Role</th>
              <th>Plan</th>
              <th>Status</th>
              {!presentation && live ? <th /> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id}>
                <td>
                  <div className="cell-title">{u.name}</div>
                  <div className="muted" style={{ fontSize: '0.8rem' }}>
                    {u.email}
                  </div>
                </td>
                <td>{u.role}</td>
                <td>{u.plan}</td>
                <td>
                  <span
                    className={`badge ${u.status === 'ACTIVE' ? 'badge-ok' : 'badge-danger'}`}
                  >
                    {u.status}
                  </span>
                </td>
                {!presentation && live ? (
                  <td>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => void toggleSuspend(u.id, u.isSuspended)}
                    >
                      {u.isSuspended ? 'Unsuspend' : 'Suspend'}
                    </button>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

export function RolesPage() {
  const [rows, setRows] = useState<
    Array<{
      id: string;
      code: string;
      name: string;
      description: string | null;
      permissions: Array<{ code: string; description: string | null }>;
    }>
  >([]);
  const [live, setLive] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const presentation = isPresentationMode();

  async function load() {
    if (presentation) {
      setRows([]);
      setLive(false);
      setLoadError(null);
      return;
    }
    try {
      const res = await listAdminRoles();
      setRows(res);
      setLive(true);
      setLoadError(null);
    } catch (e) {
      setRows([]);
      setLive(false);
      setLoadError(e instanceof Error ? e.message : 'Failed to load roles');
    }
  }

  useEffect(() => {
    void load();
  }, [presentation]);

  return (
    <>
      <PageHero
        chip="RBAC"
        title="Roles & permissions"
        blurb="Platform role catalog with attached permission codes."
        action={<LiveBadge live={presentation ? false : live} />}
      />
      {loadError && !presentation ? (
        <p className="muted" style={{ marginBottom: '1rem' }}>
          {loadError}
        </p>
      ) : null}
      {presentation ? (
        <p className="muted">Presentation mode — open live mode to inspect seeded roles.</p>
      ) : (
        <section className="panel table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Role</th>
                <th>Code</th>
                <th>Permissions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <div className="cell-title">{r.name}</div>
                    <div className="muted" style={{ fontSize: '0.8rem' }}>
                      {r.description ?? '—'}
                    </div>
                  </td>
                  <td>
                    <code>{r.code}</code>
                  </td>
                  <td>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {r.permissions.map((p) => (
                        <span key={p.code} className="badge">
                          {p.code}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}

export function MonetizationPage() {
  const [coupons, setCoupons] = useState<
    Array<{ code: string; discount: string; uses: string | number; status: string }>
  >([]);
  const [subs, setSubs] = useState<{
    activeSubscriptions: number;
    revenueInPaise: number;
  } | null>(null);
  const [affiliates, setAffiliates] = useState<
    Array<{ id: string; name: string; clickCount: number; commissionPct: string | number }>
  >([]);
  const [banners, setBanners] = useState<
    Array<{ id: string; title: Record<string, string> | string; isActive: boolean }>
  >([]);
  const [live, setLive] = useState(false);
  const [code, setCode] = useState('');
  const [discount, setDiscount] = useState('10');

  async function load() {
    if (isPresentationMode()) {
      setCoupons(MOCK_COUPONS);
      setSubs(null);
      setAffiliates([]);
      setBanners([]);
      setLive(false);
      return;
    }
    try {
      const [c, s, a, b] = await Promise.all([
        listCoupons(),
        subscriptionAnalytics(),
        listAffiliates(),
        listBanners(),
      ]);
      setCoupons(
        c.map((x) => ({
          code: x.code,
          discount: `${x.discountValue}${x.discountType === 'PERCENT' ? '%' : '₹'}`,
          uses: `${x.usedCount}${x.maxUses != null ? ` / ${x.maxUses}` : ''}`,
          status: x.isActive ? 'ACTIVE' : 'INACTIVE',
        })),
      );
      setSubs({
        activeSubscriptions: s.activeSubscriptions,
        revenueInPaise: s.revenueInPaise,
      });
      setAffiliates(a);
      setBanners(b);
      setLive(true);
    } catch {
      setCoupons([]);
      setSubs(null);
      setAffiliates([]);
      setBanners([]);
      setLive(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function onCoupon(e: FormEvent) {
    e.preventDefault();
    if (!live || !code.trim()) return;
    await createCoupon({
      code: code.trim(),
      discountType: 'PERCENT',
      discountValue: Number(discount) || 10,
    });
    setCode('');
    await load();
  }

  return (
    <>
      <PageHero
        chip="Revenue"
        title="Monetization"
        blurb="Subscription plans, institute seat packs, and coupon campaigns."
        action={<LiveBadge live={live} />}
      />
      {isPresentationMode() ? (
        <div className="module-grid">
          {MOCK_PLANS.map((p) => (
            <article key={p.id} className="module-tile feature-card">
              <div className="chip chip-accent">₹{p.priceInr}/mo*</div>
              <h3>{p.name}</h3>
              <p>{p.seats}</p>
              <ul className="mini-list">
                {p.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      ) : null}
      {subs ? (
        <div className="card-grid" style={{ marginTop: 16 }}>
          <div className="stat-card">
            <h3>Active subs</h3>
            <p>{subs.activeSubscriptions}</p>
          </div>
          <div className="stat-card">
            <h3>Revenue</h3>
            <p>₹{(subs.revenueInPaise / 100).toLocaleString('en-IN')}</p>
          </div>
        </div>
      ) : null}
      <section className="panel" style={{ marginTop: '1rem' }}>
        <h2>Coupons</h2>
        {live ? (
          <form className="form-grid" onSubmit={onCoupon} style={{ marginBottom: 12 }}>
            <input placeholder="Code" value={code} onChange={(e) => setCode(e.target.value)} />
            <input
              placeholder="% off"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
            />
            <button className="btn btn-inline" type="submit">
              Add coupon
            </button>
          </form>
        ) : null}
        <table className="data-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Discount</th>
              <th>Uses</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {coupons.map((c) => (
              <tr key={c.code}>
                <td className="cell-title">{c.code}</td>
                <td>{c.discount}</td>
                <td>{c.uses}</td>
                <td>
                  <span
                    className={`badge ${c.status === 'ACTIVE' ? 'badge-ok' : 'badge-muted'}`}
                  >
                    {c.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {live ? (
        <div className="layout-2" style={{ marginTop: 16 }}>
          <section className="panel">
            <h2>Affiliates</h2>
            <button
              type="button"
              className="btn btn-inline"
              onClick={() =>
                createAffiliate({
                  name: 'Partner bookstore',
                  url: 'https://example.com/books',
                  commissionPct: 8,
                }).then(load)
              }
            >
              Add sample affiliate
            </button>
            <ul className="activity-list" style={{ marginTop: 12 }}>
              {affiliates.map((a) => (
                <li key={a.id} className="activity-item">
                  <span className="tone-dot tone-info" />
                  <div>
                    <strong>{a.name}</strong>
                    <div className="muted" style={{ fontSize: '0.85rem' }}>
                      {a.clickCount} clicks · {String(a.commissionPct)}% commission
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
          <section className="panel">
            <h2>Ads / banners</h2>
            <button
              type="button"
              className="btn btn-inline"
              onClick={() =>
                createBanner({
                  title: { en: 'Premium mock pack' },
                  imageUrl: 'https://placehold.co/800x240',
                  linkUrl: '/premium',
                }).then(load)
              }
            >
              Add banner
            </button>
            <ul className="activity-list" style={{ marginTop: 12 }}>
              {banners.map((b) => (
                <li key={b.id} className="activity-item">
                  <span className={`tone-dot ${b.isActive ? 'tone-ok' : 'tone-warn'}`} />
                  <div>
                    <strong>{localized(b.title)}</strong>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : null}
    </>
  );
}

export function MarketingPage() {
  const [campaigns, setCampaigns] = useState<
    Array<{
      id: string;
      name: string;
      channel: string;
      reach: number;
      openRate: string;
      status: string;
    }>
  >([]);
  const [live, setLive] = useState(false);
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');

  async function load() {
    if (isPresentationMode()) {
      setCampaigns(MOCK_CAMPAIGNS);
      setLive(false);
      return;
    }
    try {
      const rows = await listCampaigns();
      setCampaigns(
        rows.map((c) => ({
          id: c.id,
          name: c.name,
          channel: c.channel,
          reach: c.reachCount,
          openRate: `${c.openCount}`,
          status: c.status,
        })),
      );
      setLive(true);
    } catch {
      setCampaigns([]);
      setLive(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!live || !name.trim() || !title.trim()) return;
    const created = await createCampaign({
      name: name.trim(),
      channel: 'PUSH',
      title: title.trim(),
      body: title.trim(),
    });
    setName('');
    setTitle('');
    await sendCampaign(created.id);
    await load();
  }

  return (
    <>
      <PageHero
        chip="Growth"
        title="Marketing campaigns"
        blurb="Push, SMS, and in-app campaigns for mocks, fees, and launches."
        action={<LiveBadge live={live} />}
      />
      {live ? (
        <form className="panel form-grid" onSubmit={onCreate} style={{ marginBottom: 16 }}>
          <input placeholder="Campaign name" value={name} onChange={(e) => setName(e.target.value)} />
          <input placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <button className="btn btn-inline" type="submit">
            Create & send
          </button>
        </form>
      ) : null}
      <div className="card-grid">
        {campaigns.map((c) => (
          <div key={c.id} className="stat-card">
            <h3>{c.channel}</h3>
            <p style={{ fontSize: '1.25rem' }}>{c.name}</p>
            <div className="delta">
              Reach {c.reach.toLocaleString('en-IN')} · Open {c.openRate}
            </div>
            <div style={{ marginTop: 8 }}>
              <span className="badge badge-info">{c.status}</span>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

export function SystemPage() {
  const [flags, setFlags] = useState<
    Array<{ key: string; label: string; enabled: boolean }>
  >([]);
  const [tickets, setTickets] = useState<
    Array<{ id: string; subject: string; priority: string; status: string }>
  >([]);
  const [audit, setAudit] = useState<
    Array<{ id: string; action: string; entityType: string; createdAt: string }>
  >([]);
  const [reviews, setReviews] = useState<
    Array<{ id: string; entityType: string; rating: number; comment?: string | null }>
  >([]);
  const [live, setLive] = useState(false);

  async function load() {
    if (isPresentationMode()) {
      setFlags(MOCK_FEATURE_FLAGS);
      setTickets(MOCK_SUPPORT_TICKETS);
      setAudit([]);
      setReviews([]);
      setLive(false);
      return;
    }
    try {
      const [f, t, a, r] = await Promise.all([
        listFeatureFlags(),
        listSupportTickets(),
        listAuditLogs(),
        listAdminReviews(),
      ]);
      setFlags(
        f.map((x) => ({
          key: x.key,
          label: x.description || x.key,
          enabled: x.enabled,
        })),
      );
      setTickets(
        t.map((x) => ({
          id: x.id.slice(0, 8),
          subject: x.subject,
          priority: x.priority,
          status: x.status,
        })),
      );
      setAudit(a);
      setReviews(r);
      setLive(true);
    } catch {
      setFlags([]);
      setTickets([]);
      setAudit([]);
      setReviews([]);
      setLive(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <>
      <PageHero
        chip="Operations"
        title="System & flags"
        blurb="Feature flags, support tickets, audit trail, and review moderation."
        action={<LiveBadge live={live} />}
      />
      <div className="layout-2">
        <section className="panel">
          <h2>Feature flags</h2>
          <ul className="activity-list">
            {flags.map((f) => (
              <li key={f.key} className="activity-item">
                <span className={`tone-dot ${f.enabled ? 'tone-ok' : 'tone-warn'}`} />
                <div
                  style={{
                    width: '100%',
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <div>
                    <strong>{f.label}</strong>
                    <div className="muted" style={{ fontSize: '0.8rem' }}>
                      {f.key}
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`toggle ${f.enabled ? 'on' : ''}`}
                    onClick={() => {
                      if (!live) {
                        setFlags((prev) =>
                          prev.map((x) =>
                            x.key === f.key ? { ...x, enabled: !x.enabled } : x,
                          ),
                        );
                        return;
                      }
                      upsertFeatureFlag({ key: f.key, enabled: !f.enabled }).then(load);
                    }}
                    aria-label={`Toggle ${f.label}`}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section className="panel">
          <h2>Support tickets</h2>
          <ul className="activity-list">
            {tickets.map((t) => (
              <li key={t.id} className="activity-item">
                <span className="tone-dot tone-info" />
                <div>
                  <strong>
                    {t.id} · {t.subject}
                  </strong>
                  <div className="muted" style={{ fontSize: '0.85rem' }}>
                    {t.priority} · {t.status}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
      {live ? (
        <div className="layout-2" style={{ marginTop: 16 }}>
          <section className="panel">
            <h2>Audit log</h2>
            <ul className="activity-list">
              {audit.map((a) => (
                <li key={a.id} className="activity-item">
                  <span className="tone-dot tone-ok" />
                  <div>
                    <strong>{a.action}</strong>
                    <div className="muted" style={{ fontSize: '0.85rem' }}>
                      {a.entityType} · {new Date(a.createdAt).toLocaleString()}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
          <section className="panel">
            <h2>Content reviews</h2>
            <ul className="activity-list">
              {reviews.map((r) => (
                <li key={r.id} className="activity-item">
                  <span className="tone-dot tone-info" />
                  <div>
                    <strong>
                      {r.entityType} · {r.rating}/5
                    </strong>
                    <div className="muted" style={{ fontSize: '0.85rem' }}>
                      {r.comment || 'No comment'}
                    </div>
                  </div>
                </li>
              ))}
              {!reviews.length ? (
                <li className="muted">No reviews yet</li>
              ) : null}
            </ul>
          </section>
        </div>
      ) : null}
    </>
  );
}

export function TimetablePage() {
  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [live, setLive] = useState(false);
  const [title, setTitle] = useState('');
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');

  async function load() {
    if (isPresentationMode()) {
      setLive(false);
      setSlots([]);
      return;
    }
    try {
      setSlots(await listTimetable());
      setLive(true);
    } catch {
      setLive(false);
      setSlots([]);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!live || !title.trim()) return;
    await createTimetableSlot({
      dayOfWeek,
      startTime,
      endTime,
      title: title.trim(),
    });
    setTitle('');
    await load();
  }

  const byDay = DAY_NAMES.map((day, i) => ({
    day,
    slots: live
      ? slots.filter((s) => s.dayOfWeek === i)
      : isPresentationMode()
        ? (MOCK_TIMETABLE.find((d) => d.day.startsWith(day))?.slots ?? []).map(
            (label, idx) =>
              ({
                id: `${day}-${idx}`,
                dayOfWeek: i,
                startTime: '',
                endTime: '',
                title: label,
              }) as TimetableSlot,
          )
        : [],
  }));

  return (
    <>
      <PageHero
        chip="Institute calendar"
        title="Weekly timetable"
        blurb="Batch schedules for coaching centres — shareable with students and parents."
        action={
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <LiveBadge live={live} />
            {live ? (
              <button
                type="button"
                className="btn btn-inline"
                onClick={() => exportReport('students')}
              >
                Export students CSV
              </button>
            ) : null}
          </div>
        }
      />
      {live ? (
        <form className="panel form-grid" onSubmit={onCreate} style={{ marginBottom: 16 }}>
          <select
            value={dayOfWeek}
            onChange={(e) => setDayOfWeek(Number(e.target.value))}
          >
            {DAY_NAMES.map((d, i) => (
              <option key={d} value={i}>
                {d}
              </option>
            ))}
          </select>
          <input value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          <input value={endTime} onChange={(e) => setEndTime(e.target.value)} />
          <input
            placeholder="Class title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <button className="btn btn-inline" type="submit">
            Add slot
          </button>
        </form>
      ) : null}
      <div className="timetable-grid">
        {byDay.map((d) => (
          <section key={d.day} className="panel timetable-cell">
            <h2>{d.day}</h2>
            <ul className="mini-list">
              {d.slots.map((s) => (
                <li key={s.id}>
                  {s.startTime ? `${s.startTime}–${s.endTime} · ` : ''}
                  {s.title}
                  {live ? (
                    <button
                      type="button"
                      className="btn btn-inline"
                      style={{ marginLeft: 8 }}
                      onClick={() => deleteTimetableSlot(s.id).then(load)}
                    >
                      ×
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

export function LeaderboardPage() {
  const presentation = isPresentationMode();
  const rows = presentation ? MOCK_LEADERBOARD : [];
  return (
    <>
      <PageHero
        chip="Motivation"
        title="Leaderboard"
        blurb="Celebrate top scorers by batch — streaks and weekly ranks."
        action={<LiveBadge live={!presentation} />}
      />
      {!presentation ? (
        <p className="muted" style={{ marginBottom: '1rem' }}>
          Leaderboard ranks require a live API — enable presentation mode for sample
          standings.
        </p>
      ) : null}
      <section className="panel table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Rank</th>
              <th>Learner</th>
              <th>Batch</th>
              <th>Score</th>
              <th>Streak</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.rank}>
                <td>
                  <span className={`rank-badge rank-${r.rank <= 3 ? r.rank : 'n'}`}>
                    #{r.rank}
                  </span>
                </td>
                <td className="cell-title">{r.name}</td>
                <td>{r.batch}</td>
                <td>{r.score}</td>
                <td>{r.streak}d</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

export function ParentPortalPage() {
  const [links, setLinks] = useState<ParentLink[]>([]);
  const [summary, setSummary] = useState<{
    linkedPairs: number;
    uniqueParents: number;
  } | null>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    if (isPresentationMode()) {
      setLive(false);
      setLinks([]);
      setSummary(null);
      return;
    }
    Promise.all([listParentLinks(), parentPortalSummary()])
      .then(([l, s]) => {
        setLinks(l);
        setSummary(s);
        setLive(true);
      })
      .catch(() => {
        setLinks([]);
        setSummary(null);
        setLive(false);
      });
  }, []);

  return (
    <>
      <PageHero
        chip="Guardians"
        title="Parent portal"
        blurb="Summaries parents can trust — attendance, fees, and upcoming exams."
        action={
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <LiveBadge live={live} />
            {live ? (
              <button
                type="button"
                className="btn btn-inline"
                onClick={() => exportReport('dashboard')}
              >
                Export dashboard CSV
              </button>
            ) : null}
          </div>
        }
      />
      <div className="card-grid">
        <div className="stat-card">
          <h3>Linked parents</h3>
          <p>{summary?.uniqueParents ?? (live ? 0 : isPresentationMode() ? 318 : '—')}</p>
          <div className="delta">{summary?.linkedPairs ?? 0} active links</div>
        </div>
        <div className="stat-card">
          <h3>Fee visibility</h3>
          <p>{live ? 'Live' : isPresentationMode() ? '96%' : '—'}</p>
          <div className="delta">Parents with ledger access</div>
        </div>
        <div className="stat-card">
          <h3>Portal endpoints</h3>
          <p>Ready</p>
          <div className="delta">/parents/me/children + report</div>
        </div>
      </div>
      <section className="panel" style={{ marginTop: '1rem' }}>
        <h2>{live ? 'Linked pairs' : 'What parents see'}</h2>
        {live ? (
          <table className="data-table">
            <thead>
              <tr>
                <th>Parent</th>
                <th>Student</th>
                <th>Relationship</th>
              </tr>
            </thead>
            <tbody>
              {links.map((l) => (
                <tr key={l.id}>
                  <td>{l.parentUser.displayName || l.parentUser.email}</td>
                  <td>{l.student.user.displayName || l.student.user.email}</td>
                  <td>{l.relationship || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : isPresentationMode() ? (
          <ul className="checklist">
            {[
              'Live attendance % and recent absences',
              'Fee pending / receipts without staff chat',
              'Upcoming institute exams and holiday notices',
              'Weekly progress snapshot from mock attempts',
            ].map((item) => (
              <li key={item} className="activity-item">
                <span className="tone-dot tone-ok" />
                <div>{item}</div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Connect the parent portal API to list linked pairs.</p>
        )}
      </section>
    </>
  );
}

export function AnalyticsPage() {
  const [summary, setSummary] = useState<{
    eventsLast7Days: number;
    attemptsLast7Days: number;
    activeSubscriptions: number;
    byDay: Array<{ day: string; count: number }>;
    topEvents: Array<{ eventName: string; count: number }>;
  } | null>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    if (isPresentationMode()) return;
    analyticsSummary()
      .then((s) => {
        setSummary(s);
        setLive(true);
      })
      .catch(() => {
        setSummary(null);
        setLive(false);
      });
  }, []);

  const demoBars = [
    { label: 'Mon', v: 62 },
    { label: 'Tue', v: 74 },
    { label: 'Wed', v: 58 },
    { label: 'Thu', v: 81 },
    { label: 'Fri', v: 69 },
    { label: 'Sat', v: 92 },
    { label: 'Sun', v: 44 },
  ];

  const bars =
    summary?.byDay?.length
      ? summary.byDay.map((d) => ({
          label: new Date(d.day).toLocaleDateString('en-IN', { weekday: 'short' }),
          v: Math.max(8, Math.min(100, d.count * 8)),
        }))
      : isPresentationMode()
        ? demoBars
        : [];

  return (
    <>
      <PageHero
        chip="Insights"
        title="Learning analytics"
        blurb="Weekly attempt volume, accuracy, and content throughput at a glance."
        action={<LiveBadge live={live} />}
      />
      <div className="card-grid" style={{ marginBottom: 16 }}>
        <div className="stat-card">
          <h3>Events (7d)</h3>
          <p>{summary?.eventsLast7Days ?? '—'}</p>
        </div>
        <div className="stat-card">
          <h3>Attempts (7d)</h3>
          <p>{summary?.attemptsLast7Days ?? '—'}</p>
        </div>
        <div className="stat-card">
          <h3>Active subs</h3>
          <p>{summary?.activeSubscriptions ?? '—'}</p>
        </div>
      </div>
      <div className="layout-2">
        <section className="panel">
          <h2>Attempts this week</h2>
          {bars.length === 0 ? (
            <p className="muted">No attempt volume data yet.</p>
          ) : (
          <div className="bar-chart" aria-label="Weekly attempts chart">
            {bars.map((b) => (
              <div key={b.label} className="bar-col">
                <div className="bar-fill" style={{ height: `${b.v}%` }} />
                <span>{b.label}</span>
              </div>
            ))}
          </div>
          )}
        </section>
        <section className="panel">
          <h2>Top events</h2>
          <ul className="activity-list">
            {(summary?.topEvents ?? []).map((e) => (
              <li key={e.eventName} className="activity-item">
                <span className="tone-dot tone-ok" />
                <div>
                  <strong>{e.eventName}</strong>
                  <div className="muted" style={{ fontSize: '0.85rem' }}>
                    {e.count} events
                  </div>
                </div>
              </li>
            ))}
            {!summary?.topEvents?.length ? (
              <li className="activity-item">
                <span className="tone-dot tone-info" />
                <div>
                  <strong>No ingested events yet</strong>
                  <div className="muted" style={{ fontSize: '0.85rem' }}>
                    Mobile posts to /analytics/events
                  </div>
                </div>
              </li>
            ) : null}
          </ul>
        </section>
      </div>
    </>
  );
}
