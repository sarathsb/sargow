import { useEffect, useState, type FormEvent } from 'react';
import {
  createAcademicYear,
  createBranch,
  createOrganization,
  getOrganization,
  listAcademicYears,
  listBranches,
  listMyOrganizations,
  updateOrganization,
  type AcademicYear,
  type Branch,
  type Organization,
} from '../api';
import {
  getActiveOrganizationId,
  setActiveOrganizationId,
} from '../../../lib/api';

export function InstitutePage() {
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [activeId, setActiveId] = useState(getActiveOrganizationId());
  const [org, setOrg] = useState<Organization | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const [branchName, setBranchName] = useState('');
  const [branchCode, setBranchCode] = useState('');
  const [yearName, setYearName] = useState('2026-2027');
  const [yearStart, setYearStart] = useState('2026-06-01');
  const [yearEnd, setYearEnd] = useState('2027-05-31');
  const [newOrgName, setNewOrgName] = useState('');
  const [newOrgCode, setNewOrgCode] = useState('');

  async function refreshList() {
    const mine = await listMyOrganizations();
    setOrgs(mine);
    return mine;
  }

  async function loadActive(id: string) {
    setLoading(true);
    setError('');
    try {
      const [detail, branchList, yearList] = await Promise.all([
        getOrganization(id),
        listBranches(id),
        listAcademicYears(id),
      ]);
      setOrg(detail);
      setBranches(branchList);
      setYears(yearList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load institute');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refreshList()
      .then((mine) => {
        const selected =
          activeId && mine.some((o) => o.id === activeId)
            ? activeId
            : mine[0]?.id ?? null;
        if (selected) {
          setActiveOrganizationId(selected);
          setActiveId(selected);
          return loadActive(selected);
        }
        setLoading(false);
      })
      .catch((err: Error) => {
        setError(err.message);
        setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onSwitch(id: string) {
    setActiveOrganizationId(id);
    setActiveId(id);
    await loadActive(id);
  }

  async function onCreateOrg(e: FormEvent) {
    e.preventDefault();
    try {
      const created = await createOrganization({
        name: newOrgName,
        code: newOrgCode,
      });
      setNewOrgName('');
      setNewOrgCode('');
      await refreshList();
      await onSwitch(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create failed');
    }
  }

  async function onSaveOrg(e: FormEvent) {
    e.preventDefault();
    if (!org || !activeId) return;
    try {
      const updated = await updateOrganization(activeId, {
        name: org.name,
        description: org.description,
        contactEmail: org.contactEmail,
        phone: org.phone,
        address: org.address,
      });
      setOrg(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    }
  }

  async function onCreateBranch(e: FormEvent) {
    e.preventDefault();
    if (!activeId) return;
    try {
      await createBranch(activeId, { name: branchName, code: branchCode });
      setBranchName('');
      setBranchCode('');
      setBranches(await listBranches(activeId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Branch create failed');
    }
  }

  async function onCreateYear(e: FormEvent) {
    e.preventDefault();
    if (!activeId) return;
    try {
      await createAcademicYear(activeId, {
        name: yearName,
        startDate: yearStart,
        endDate: yearEnd,
        isCurrent: true,
        status: 'ACTIVE',
      });
      setYears(await listAcademicYears(activeId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Year create failed');
    }
  }

  return (
    <>
      <div className="topbar">
        <div>
          <h1 style={{ margin: 0 }}>Institute</h1>
          <p className="muted" style={{ margin: '0.35rem 0 0' }}>
            Multi-tenant organization profile, branches, and academic years.
          </p>
        </div>
      </div>

      {error ? <div className="error">{error}</div> : null}

      <div className="panel" style={{ marginBottom: '1rem' }}>
        <h2>Active institute</h2>
        {orgs.length === 0 ? (
          <p className="muted">No institutes yet. Create one below (requires platform permission).</p>
        ) : (
          <select
            value={activeId ?? ''}
            onChange={(e) => void onSwitch(e.target.value)}
          >
            {orgs.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} ({item.code})
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="card-grid">
        <form className="panel" onSubmit={onCreateOrg}>
          <h2>Create institute</h2>
          <label className="field">
            <span>Name</span>
            <input
              required
              value={newOrgName}
              onChange={(e) => setNewOrgName(e.target.value)}
            />
          </label>
          <label className="field">
            <span>Code</span>
            <input
              required
              value={newOrgCode}
              onChange={(e) => setNewOrgCode(e.target.value.toUpperCase())}
            />
          </label>
          <button className="btn btn-inline">Create</button>
        </form>

        {loading ? (
          <div className="panel">
            <p className="muted">Loading institute…</p>
          </div>
        ) : org ? (
          <form className="panel" onSubmit={onSaveOrg}>
            <h2>Profile</h2>
            <label className="field">
              <span>Name</span>
              <input
                value={org.name}
                onChange={(e) => setOrg({ ...org, name: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Code</span>
              <input value={org.code} disabled />
            </label>
            <label className="field">
              <span>Contact email</span>
              <input
                value={org.contactEmail ?? ''}
                onChange={(e) =>
                  setOrg({ ...org, contactEmail: e.target.value })
                }
              />
            </label>
            <label className="field">
              <span>Phone</span>
              <input
                value={org.phone ?? ''}
                onChange={(e) => setOrg({ ...org, phone: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Address</span>
              <input
                value={org.address ?? ''}
                onChange={(e) => setOrg({ ...org, address: e.target.value })}
              />
            </label>
            <p className="muted">
              Members: {org._count?.memberships ?? '—'} · Branches:{' '}
              {org._count?.branches ?? branches.length} · Years:{' '}
              {org._count?.academicYears ?? years.length}
            </p>
            <button className="btn btn-inline">Save profile</button>
          </form>
        ) : null}
      </div>

      {activeId ? (
        <div className="card-grid" style={{ marginTop: '1rem' }}>
          <div className="panel">
            <h2>Branches</h2>
            <ul>
              {branches.map((b) => (
                <li key={b.id}>
                  <strong>{b.name}</strong> ({b.code}) — {b.status}
                </li>
              ))}
            </ul>
            <form onSubmit={onCreateBranch}>
              <label className="field">
                <span>Branch name</span>
                <input
                  required
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                />
              </label>
              <label className="field">
                <span>Branch code</span>
                <input
                  required
                  value={branchCode}
                  onChange={(e) => setBranchCode(e.target.value.toUpperCase())}
                />
              </label>
              <button className="btn btn-inline">Add branch</button>
            </form>
          </div>

          <div className="panel">
            <h2>Academic years</h2>
            <ul>
              {years.map((y) => (
                <li key={y.id}>
                  <strong>{y.name}</strong> {y.isCurrent ? '(current)' : ''} —{' '}
                  {y.status}
                </li>
              ))}
            </ul>
            <form onSubmit={onCreateYear}>
              <label className="field">
                <span>Name</span>
                <input
                  required
                  value={yearName}
                  onChange={(e) => setYearName(e.target.value)}
                />
              </label>
              <label className="field">
                <span>Start</span>
                <input
                  type="date"
                  required
                  value={yearStart}
                  onChange={(e) => setYearStart(e.target.value)}
                />
              </label>
              <label className="field">
                <span>End</span>
                <input
                  type="date"
                  required
                  value={yearEnd}
                  onChange={(e) => setYearEnd(e.target.value)}
                />
              </label>
              <button className="btn btn-inline">Add academic year</button>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
