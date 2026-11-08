import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { setActiveOrganizationId } from '../../../lib/api';
import { createOrganization } from '../../organizations/api';
import {
  institutes as institutesApi,
  rupees,
  type AllLeadRow,
  type AllStudentRow,
  type InstituteOverview,
} from '../api';

type Tab = 'institutes' | 'students' | 'enquiries';

const TABS: Array<[Tab, string]> = [
  ['institutes', 'Institutes'],
  ['students', 'All students'],
  ['enquiries', 'All enquiries'],
];

function Pager({
  page,
  total,
  onPage,
}: {
  page: number;
  total: number;
  onPage: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / 50));
  return (
    <div className="pager">
      <span className="muted">
        {total.toLocaleString('en-IN')} total · page {page} of {pages}
      </span>
      <button
        type="button"
        className="btn btn-ghost"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
      >
        Previous
      </button>
      <button
        type="button"
        className="btn btn-ghost"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
      >
        Next
      </button>
    </div>
  );
}

export function AllInstitutesPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('institutes');
  const [overview, setOverview] = useState<InstituteOverview | null>(null);
  const [students, setStudents] = useState<AllStudentRow[]>([]);
  const [leads, setLeads] = useState<AllLeadRow[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [applied, setApplied] = useState('');
  const [organizationId, setOrganizationId] = useState('');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState({ name: '', code: '' });
  const [adding, setAdding] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOverview = useCallback(async () => {
    setOverview(await institutesApi.overview());
  }, []);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError('');
    const params = { search: applied, organizationId, page };
    const work =
      tab === 'institutes'
        ? loadOverview()
        : tab === 'students'
          ? Promise.all([
              overview ? null : loadOverview(),
              institutesApi.students(params).then((res) => {
                if (!current) return;
                setStudents(res.items);
                setTotal(res.meta.total);
              }),
            ])
          : Promise.all([
              overview ? null : loadOverview(),
              institutesApi.leads(params).then((res) => {
                if (!current) return;
                setLeads(res.items);
                setTotal(res.meta.total);
              }),
            ]);
    Promise.resolve(work)
      .catch((err: Error) => {
        if (current) setError(err.message || 'Failed to load');
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
    // overview is only read to avoid refetching it on every page change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, applied, organizationId, page, loadOverview]);

  function switchTab(next: Tab) {
    setTab(next);
    setPage(1);
    setSearch('');
    setApplied('');
    setOrganizationId('');
  }

  function manage(id: string) {
    setActiveOrganizationId(id);
    navigate('/institute-dashboard');
  }

  async function addInstitute(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await createOrganization({
        name: form.name.trim(),
        code: form.code.trim(),
      });
      setForm({ name: '', code: '' });
      setAdding(false);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add institute');
    }
  }

  const totals = overview?.totals;

  return (
    <>
      <div className="page-hero">
        <div>
          <div className="chip" style={{ marginBottom: '0.65rem' }}>
            Super admin
          </div>
          <h1>All institutes</h1>
          <p>Every institute, student and enquiry on the platform in one place.</p>
        </div>
        <button
          type="button"
          className="btn btn-inline"
          onClick={() => setAdding((v) => !v)}
        >
          {adding ? 'Close' : '+ New institute'}
        </button>
      </div>
      {error ? <p className="error">{error}</p> : null}

      {adding ? (
        <section className="panel" style={{ marginBottom: '1rem' }}>
          <h2>New institute</h2>
          <form className="form-grid" onSubmit={addInstitute}>
            <label className="field">
              <span>Institute name</span>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Short code</span>
              <input
                required
                placeholder="BRILLIANT-TSR"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
              />
            </label>
            <div className="full">
              <button className="btn btn-inline" type="submit">
                Add institute
              </button>
            </div>
          </form>
        </section>
      ) : null}

      <div className="card-grid">
        <div className="stat-card">
          <h3>Institutes</h3>
          <p>{totals?.institutes.toLocaleString('en-IN') ?? '—'}</p>
        </div>
        <div className="stat-card">
          <h3>Students</h3>
          <p>{totals?.students.toLocaleString('en-IN') ?? '—'}</p>
        </div>
        <div className="stat-card">
          <h3>Open enquiries</h3>
          <p>{totals?.openLeads.toLocaleString('en-IN') ?? '—'}</p>
        </div>
        <div className="stat-card">
          <h3>Fees collected</h3>
          <p>{totals ? rupees(totals.feesCollectedInPaise) : '—'}</p>
          {totals ? (
            <div className="delta">{rupees(totals.feesPendingInPaise)} pending</div>
          ) : null}
        </div>
      </div>

      <div className="pill-tabs" style={{ margin: '1rem 0' }}>
        {TABS.map(([code, label]) => (
          <button
            key={code}
            type="button"
            className={`pill-tab${code === tab ? ' active' : ''}`}
            onClick={() => switchTab(code)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab !== 'institutes' ? (
        <form
          className="filters-row"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setApplied(search);
          }}
        >
          <input
            type="search"
            aria-label="Search"
            placeholder={
              tab === 'students'
                ? 'Name, email, phone or admission no.'
                : 'Student name or phone'
            }
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            aria-label="Institute"
            value={organizationId}
            onChange={(e) => {
              setPage(1);
              setOrganizationId(e.target.value);
            }}
          >
            <option value="">All institutes</option>
            {overview?.institutes.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
          </select>
          <button className="btn btn-inline" type="submit">
            Search
          </button>
        </form>
      ) : null}

      <section className="panel table-scroll">
        {loading ? <p className="muted">Loading…</p> : null}

        {tab === 'institutes' && overview ? (
          overview.institutes.length === 0 ? (
            <p className="muted">No institutes yet.</p>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Institute</th>
                  <th>Status</th>
                  <th>Students</th>
                  <th>Staff</th>
                  <th>Batches</th>
                  <th>Open enquiries</th>
                  <th>Fees collected</th>
                  <th>Fees pending</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {overview.institutes.map((org) => (
                  <tr key={org.id}>
                    <td className="cell-title">
                      {org.name}
                      <div className="muted" style={{ fontSize: '0.8rem' }}>
                        {org.code}
                      </div>
                    </td>
                    <td>
                      <span
                        className={`badge ${org.status === 'ACTIVE' ? 'badge-ok' : 'badge-warn'}`}
                      >
                        {org.status}
                      </span>
                    </td>
                    <td>{org.students.toLocaleString('en-IN')}</td>
                    <td>{org.staff.toLocaleString('en-IN')}</td>
                    <td>{org.batches.toLocaleString('en-IN')}</td>
                    <td>{org.openLeads.toLocaleString('en-IN')}</td>
                    <td>{rupees(org.feesCollectedInPaise)}</td>
                    <td>{rupees(org.feesPendingInPaise)}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => manage(org.id)}
                      >
                        Manage
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        ) : null}

        {tab === 'students' && !loading ? (
          students.length === 0 ? (
            <p className="muted">No students found.</p>
          ) : (
            <>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Institute</th>
                    <th>Branch</th>
                    <th>Admission no.</th>
                    <th>Phone</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((s) => (
                    <tr key={s.id}>
                      <td className="cell-title">
                        {s.user.displayName ?? '—'}
                        <div className="muted" style={{ fontSize: '0.8rem' }}>
                          {s.user.email}
                        </div>
                      </td>
                      <td>{s.organization.name}</td>
                      <td>{s.branch?.name ?? '—'}</td>
                      <td>{s.admissionNumber ?? '—'}</td>
                      <td>{s.user.phone ?? '—'}</td>
                      <td>{s.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pager page={page} total={total} onPage={setPage} />
            </>
          )
        ) : null}

        {tab === 'enquiries' && !loading ? (
          leads.length === 0 ? (
            <p className="muted">No enquiries found.</p>
          ) : (
            <>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Institute</th>
                    <th>Interested in</th>
                    <th>Phone</th>
                    <th>Stage</th>
                  </tr>
                </thead>
                <tbody>
                  {leads.map((l) => (
                    <tr key={l.id}>
                      <td className="cell-title">
                        {l.studentName}
                        {l.parentName ? (
                          <div className="muted" style={{ fontSize: '0.8rem' }}>
                            Parent: {l.parentName}
                          </div>
                        ) : null}
                      </td>
                      <td>{l.organization.name}</td>
                      <td>{l.courseInterest ?? '—'}</td>
                      <td>{l.phone}</td>
                      <td>{l.status.replace('_', ' ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pager page={page} total={total} onPage={setPage} />
            </>
          )
        ) : null}
      </section>
    </>
  );
}
