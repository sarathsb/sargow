import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { TextField } from '@/components/common/Field';
import { QueryList } from '@/components/common/QueryList';
import { ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { getActiveOrganizationId, setActiveOrganizationId } from '@/lib/api';
import {
  createAcademicYear,
  createBranch,
  createOrganization,
  getOrganization,
  listAcademicYears,
  listBranches,
  updateOrganization,
  type Organization,
} from '../api';
import { useInstituteWrite } from '../useInstitute';

const submit = (write: () => void) => (e: FormEvent) => {
  e.preventDefault();
  write();
};

function Profile({ org }: { org: Organization }) {
  const [form, setForm] = useState({
    name: org.name,
    contactEmail: org.contactEmail ?? '',
    phone: org.phone ?? '',
    address: org.address ?? '',
  });
  const save = useInstituteWrite(
    () => updateOrganization(org.id, { ...form, description: org.description }),
    'Profile saved',
  );
  const set = (key: keyof typeof form) => (value: string) => setForm({ ...form, [key]: value });
  return (
    <Card className="p-4">
      <h2 className="text-lg font-bold">Profile</h2>
      <form className="mt-3 grid gap-3" onSubmit={submit(() => save.mutate())}>
        <TextField label="Name" required value={form.name} onValue={set('name')} />
        <TextField label="Code" disabled value={org.code} onValue={() => undefined} />
        <TextField label="Contact email" type="email" value={form.contactEmail} onValue={set('contactEmail')} />
        <TextField label="Phone" type="tel" value={form.phone} onValue={set('phone')} />
        <TextField label="Address" value={form.address} onValue={set('address')} />
        <p className="text-xs text-muted-foreground">
          {org._count?.memberships ?? '—'} members · {org._count?.branches ?? '—'} branches · {org._count?.academicYears ?? '—'} academic years
        </p>
        <Button type="submit" className="justify-self-start" disabled={save.isPending}>
          Save profile
        </Button>
      </form>
    </Card>
  );
}

function NewInstitute() {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const create = useInstituteWrite(
    () => createOrganization({ name, code }),
    'Institute created',
    (created: Organization) => setActiveOrganizationId(created.id),
  );
  return (
    <Card className="p-4">
      <h2 className="text-lg font-bold">Create another institute</h2>
      <form className="mt-3 grid gap-3" onSubmit={submit(() => create.mutate())}>
        <TextField label="Name" required value={name} onValue={setName} />
        <TextField label="Code" required value={code} onValue={(v) => setCode(v.toUpperCase())} />
        <Button type="submit" variant="outline" className="justify-self-start" disabled={create.isPending}>
          Create
        </Button>
      </form>
    </Card>
  );
}

export function InstitutePage() {
  const orgId = getActiveOrganizationId() ?? '';
  const org = useQuery({ queryKey: ['institute', orgId, 'profile'], queryFn: () => getOrganization(orgId) });
  const branches = useQuery({ queryKey: ['institute', orgId, 'branches'], queryFn: () => listBranches(orgId) });
  const years = useQuery({ queryKey: ['institute', orgId, 'years'], queryFn: () => listAcademicYears(orgId) });
  const [branch, setBranch] = useState({ name: '', code: '' });
  const [year, setYear] = useState({ name: '', startDate: '', endDate: '' });
  const addBranch = useInstituteWrite(() => createBranch(orgId, branch), 'Branch added', () => setBranch({ name: '', code: '' }));
  const addYear = useInstituteWrite(
    () => createAcademicYear(orgId, { ...year, isCurrent: true, status: 'ACTIVE' }),
    'Academic year added',
    () => setYear({ name: '', startDate: '', endDate: '' }),
  );

  return (
    <>
      <PageHeader title="Institute" description="Profile, branches and academic years." />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {org.isPending ? (
          <Skeleton className="h-64 w-full" />
        ) : org.isError ? (
          <ErrorState error={org.error} onRetry={() => void org.refetch()} />
        ) : (
          <Profile key={org.data.id} org={org.data} />
        )}
        <NewInstitute />
        <Card className="grid gap-3 p-4">
          <h2 className="text-lg font-bold">Branches</h2>
          <QueryList query={branches} empty="No branches yet">
            {(rows) => (
              <ul className="divide-y text-sm">
                {rows.map((b) => (
                  <li key={b.id} className="flex justify-between gap-2 py-2">
                    <span>
                      {b.name} ({b.code})
                    </span>
                    <Badge variant="secondary">{b.status}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </QueryList>
          <form className="grid gap-3 border-t pt-3" onSubmit={submit(() => addBranch.mutate())}>
            <TextField label="Branch name" required value={branch.name} onValue={(name) => setBranch({ ...branch, name })} />
            <TextField label="Branch code" required value={branch.code} onValue={(code) => setBranch({ ...branch, code: code.toUpperCase() })} />
            <Button type="submit" className="justify-self-start" disabled={addBranch.isPending}>
              Add branch
            </Button>
          </form>
        </Card>
        <Card className="grid gap-3 p-4">
          <h2 className="text-lg font-bold">Academic years</h2>
          <QueryList query={years} empty="No academic years yet">
            {(rows) => (
              <ul className="divide-y text-sm">
                {rows.map((y) => (
                  <li key={y.id} className="flex justify-between gap-2 py-2">
                    <span>{y.name}</span>
                    <span className="flex gap-2">
                      {y.isCurrent ? <Badge variant="success">Current</Badge> : null}
                      <Badge variant="secondary">{y.status}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </QueryList>
          <form className="grid gap-3 border-t pt-3" onSubmit={submit(() => addYear.mutate())}>
            <TextField label="Name" required placeholder="2026-2027" value={year.name} onValue={(name) => setYear({ ...year, name })} />
            <TextField label="Start" type="date" required value={year.startDate} onValue={(startDate) => setYear({ ...year, startDate })} />
            <TextField label="End" type="date" required min={year.startDate} value={year.endDate} onValue={(endDate) => setYear({ ...year, endDate })} />
            <p className="text-xs text-muted-foreground">A new year becomes the current one.</p>
            <Button type="submit" className="justify-self-start" disabled={addYear.isPending}>
              Add academic year
            </Button>
          </form>
        </Card>
      </div>
    </>
  );
}
