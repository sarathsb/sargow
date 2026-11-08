import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link, Outlet } from 'react-router-dom';
import {
  getActiveOrganizationId,
  ORG_CHANGED_EVENT,
  setActiveOrganizationId,
} from '../../lib/api';
import { listMyOrganizations, type Organization } from '../organizations/api';

function subscribe(listener: () => void) {
  window.addEventListener(ORG_CHANGED_EVENT, listener);
  return () => window.removeEventListener(ORG_CHANGED_EVENT, listener);
}

/** Pages that work on one institute. Asks which one when none is selected. */
export function InstituteRoute() {
  const orgId = useSyncExternalStore(subscribe, getActiveOrganizationId);
  if (orgId) return <Outlet key={orgId} />;
  return <ChooseInstitute />;
}

function ChooseInstitute() {
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    listMyOrganizations()
      .then(setOrgs)
      .catch((err: Error) => setError(err.message || 'Failed to load institutes'));
  }, []);

  return (
    <section className="panel">
      <h2>Choose an institute</h2>
      <p className="muted">
        This page manages one institute at a time. To see everything together, go
        to <Link className="link" to="/institutes">All institutes</Link>.
      </p>
      {error ? <p className="error">{error}</p> : null}
      <div className="module-grid" style={{ marginTop: '1rem' }}>
        {orgs.map((org) => (
          <button
            key={org.id}
            type="button"
            className="module-tile institute-tile"
            onClick={() => setActiveOrganizationId(org.id)}
          >
            <h3>{org.name}</h3>
            <p>{org.code}</p>
          </button>
        ))}
      </div>
    </section>
  );
}
