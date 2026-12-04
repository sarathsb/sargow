import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { StatCard } from '@/components/common/StatCard';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Segmented } from '@/components/ui/tabs';
import { setActiveOrganizationId } from '@/lib/api';
import { createOrganization } from '../../organizations/api';
import { institutes as api, rupees, type InstituteRow } from '../api';

type Tab = 'institutes' | 'students' | 'enquiries';
type Filter = { search: string; organizationId: string; page: number };

const count = (n: number) => n.toLocaleString('en-IN');
const NO_FILTER: Filter = { search: '', organizationId: '', page: 1 };

function Grid({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <Card className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            {head.map((h, i) => (
              <TableHead key={h || i}>{h}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>{children}</TableBody>
      </Table>
    </Card>
  );
}

function Pager({ page, total, onPage }: { page: number; total: number; onPage: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / 50));
  return (
    <div className="flex items-center justify-end gap-2 text-sm">
      <span className="text-muted-foreground">
        {count(total)} total · page {page} of {pages}
      </span>
      <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </Button>
      <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Next
      </Button>
    </div>
  );
}

function Name({ title, sub }: { title: string; sub?: string | null }) {
  return (
    <>
      <div className="font-medium">{title}</div>
      {sub ? <div className="text-xs text-muted-foreground">{sub}</div> : null}
    </>
  );
}

function InstituteTable({ rows }: { rows: InstituteRow[] }) {
  const navigate = useNavigate();
  if (!rows.length) return <EmptyState title="No institutes yet" />;
  return (
    <Grid head={['Institute', 'Status', 'Students', 'Staff', 'Batches', 'Open enquiries', 'Fees collected', 'Fees pending', '']}>
      {rows.map((org) => (
        <TableRow key={org.id}>
          <TableCell>
            <Name title={org.name} sub={org.code} />
          </TableCell>
          <TableCell>
            <Badge variant={org.status === 'ACTIVE' ? 'success' : 'warning'}>{org.status}</Badge>
          </TableCell>
          <TableCell className="tabular">{count(org.students)}</TableCell>
          <TableCell className="tabular">{count(org.staff)}</TableCell>
          <TableCell className="tabular">{count(org.batches)}</TableCell>
          <TableCell className="tabular">{count(org.openLeads)}</TableCell>
          <TableCell className="tabular">{rupees(org.feesCollectedInPaise)}</TableCell>
          <TableCell className="tabular">{rupees(org.feesPendingInPaise)}</TableCell>
          <TableCell className="text-right">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setActiveOrganizationId(org.id);
                navigate('/institute-dashboard');
              }}
            >
              Manage
            </Button>
          </TableCell>
        </TableRow>
      ))}
    </Grid>
  );
}

function Students({ filter, onPage }: { filter: Filter; onPage: (page: number) => void }) {
  const rows = useQuery({
    queryKey: ['institutes', 'students', filter],
    queryFn: () => api.students(filter),
    placeholderData: keepPreviousData,
  });
  if (rows.isPending) return <Skeleton className="h-48 w-full" />;
  if (rows.isError) return <ErrorState error={rows.error} onRetry={() => void rows.refetch()} />;
  if (!rows.data.items.length) return <EmptyState title="No students found" />;
  return (
    <>
      <Grid head={['Student', 'Institute', 'Branch', 'Admission no.', 'Phone', 'Status']}>
        {rows.data.items.map((s) => (
          <TableRow key={s.id}>
            <TableCell>
              <Name title={s.user.displayName ?? '—'} sub={s.user.email} />
            </TableCell>
            <TableCell>{s.organization.name}</TableCell>
            <TableCell>{s.branch?.name ?? '—'}</TableCell>
            <TableCell>{s.admissionNumber ?? '—'}</TableCell>
            <TableCell className="tabular">{s.user.phone ?? '—'}</TableCell>
            <TableCell>{s.status}</TableCell>
          </TableRow>
        ))}
      </Grid>
      <Pager page={filter.page} total={rows.data.meta.total} onPage={onPage} />
    </>
  );
}

function Enquiries({ filter, onPage }: { filter: Filter; onPage: (page: number) => void }) {
  const rows = useQuery({
    queryKey: ['institutes', 'leads', filter],
    queryFn: () => api.leads(filter),
    placeholderData: keepPreviousData,
  });
  if (rows.isPending) return <Skeleton className="h-48 w-full" />;
  if (rows.isError) return <ErrorState error={rows.error} onRetry={() => void rows.refetch()} />;
  if (!rows.data.items.length) return <EmptyState title="No enquiries found" />;
  return (
    <>
      <Grid head={['Student', 'Institute', 'Interested in', 'Phone', 'Stage']}>
        {rows.data.items.map((l) => (
          <TableRow key={l.id}>
            <TableCell>
              <Name title={l.studentName} sub={l.parentName ? `Parent: ${l.parentName}` : null} />
            </TableCell>
            <TableCell>{l.organization.name}</TableCell>
            <TableCell>{l.courseInterest ?? '—'}</TableCell>
            <TableCell className="tabular">{l.phone}</TableCell>
            <TableCell>{l.status.replace('_', ' ')}</TableCell>
          </TableRow>
        ))}
      </Grid>
      <Pager page={filter.page} total={rows.data.meta.total} onPage={onPage} />
    </>
  );
}

function NewInstitute({ onDone }: { onDone: () => void }) {
  const client = useQueryClient();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const create = useMutation({
    mutationFn: () => createOrganization({ name: name.trim(), code: code.trim() }),
    onSuccess: () => {
      toast.success('Institute added');
      void client.invalidateQueries({ queryKey: ['institutes'] });
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Card className="p-4">
      <form
        className="grid items-end gap-3 sm:grid-cols-[2fr_1fr_auto]"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          create.mutate();
        }}
      >
        <div className="grid gap-1.5">
          <Label htmlFor="institute-name">Institute name</Label>
          <Input id="institute-name" required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="institute-code">Short code</Label>
          <Input id="institute-code" required placeholder="BRILLIANT-TSR" value={code} onChange={(e) => setCode(e.target.value)} />
        </div>
        <Button type="submit" disabled={create.isPending}>
          Add institute
        </Button>
      </form>
    </Card>
  );
}

export function AllInstitutesPage() {
  const [tab, setTab] = useState<Tab>('institutes');
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>(NO_FILTER);
  const overview = useQuery({ queryKey: ['institutes', 'overview'], queryFn: () => api.overview() });
  const totals = overview.data?.totals;
  const onPage = (page: number) => setFilter((f) => ({ ...f, page }));

  return (
    <>
      <PageHeader
        title="All institutes"
        description="Every institute, student and enquiry on the platform in one place."
        actions={<Button onClick={() => setAdding((v) => !v)}>{adding ? 'Close' : 'New institute'}</Button>}
      />
      <div className="grid gap-4">
        {adding ? <NewInstitute onDone={() => setAdding(false)} /> : null}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Institutes" value={totals ? count(totals.institutes) : '—'} />
          <StatCard label="Students" value={totals ? count(totals.students) : '—'} />
          <StatCard label="Open enquiries" value={totals ? count(totals.openLeads) : '—'} />
          <StatCard
            label="Fees collected"
            value={totals ? rupees(totals.feesCollectedInPaise) : '—'}
            hint={totals ? `${rupees(totals.feesPendingInPaise)} pending` : undefined}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented
            label="View"
            value={tab}
            onChange={(next: Tab) => {
              setTab(next);
              setSearch('');
              setFilter(NO_FILTER);
            }}
            options={[
              { value: 'institutes', label: 'Institutes' },
              { value: 'students', label: 'All students' },
              { value: 'enquiries', label: 'All enquiries' },
            ]}
          />
          {tab !== 'institutes' ? (
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                setFilter((f) => ({ ...f, search, page: 1 }));
              }}
            >
              <Input
                type="search"
                aria-label="Search"
                className="w-64"
                placeholder={tab === 'students' ? 'Name, email, phone or admission no.' : 'Student name or phone'}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select
                aria-label="Institute"
                className="h-9 rounded-md border border-input bg-card px-3 text-sm"
                value={filter.organizationId}
                onChange={(e) => setFilter((f) => ({ ...f, organizationId: e.target.value, page: 1 }))}
              >
                <option value="">All institutes</option>
                {overview.data?.institutes.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name}
                  </option>
                ))}
              </select>
              <Button type="submit" variant="outline">
                Search
              </Button>
            </form>
          ) : null}
        </div>
        {tab === 'students' ? (
          <Students filter={filter} onPage={onPage} />
        ) : tab === 'enquiries' ? (
          <Enquiries filter={filter} onPage={onPage} />
        ) : overview.isPending ? (
          <Skeleton className="h-48 w-full" />
        ) : overview.isError ? (
          <ErrorState error={overview.error} onRetry={() => void overview.refetch()} />
        ) : (
          <InstituteTable rows={overview.data.institutes} />
        )}
      </div>
    </>
  );
}
