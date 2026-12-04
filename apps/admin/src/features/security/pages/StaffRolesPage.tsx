import { useState, type FormEvent } from 'react';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { PermissionGate } from '@/components/common/PermissionGate';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/overlays';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { usePermission } from '@/lib/session';
import { formatDateTime } from '@/lib/utils';
import {
  useDeleteRole,
  useInviteStaff,
  usePermissionList,
  useRoles,
  useSaveRole,
  useSetRoles,
  useStaff,
  type Role,
  type StaffUser,
} from '../api';

function CheckList({
  options,
  value,
  onChange,
  disabled,
}: {
  options: Array<{ value: string; label: string }>;
  value: string[];
  onChange: (v: string[]) => void;
  disabled?: boolean;
}) {
  return (
    <div className="grid max-h-72 grid-cols-1 gap-1.5 overflow-y-auto rounded-md border p-3 sm:grid-cols-2">
      {options.map((o) => (
        <label key={o.value} className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={value.includes(o.value)}
            disabled={disabled}
            onChange={(e) => onChange(e.target.checked ? [...value, o.value] : value.filter((v) => v !== o.value))}
          />
          <span className="truncate" title={o.label}>
            {o.label}
          </span>
        </label>
      ))}
    </div>
  );
}

/** Roles of one person, or a new staff invite when `user` is null. */
function StaffDialog({ user, roles, onClose }: { user: StaffUser | null; roles: Role[]; onClose: () => void }) {
  const invite = useInviteStaff();
  const setRoles = useSetRoles();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [codes, setCodes] = useState<string[]>(user?.roles.map((r) => r.code) ?? []);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (user) setRoles.mutate({ userId: user.id, roleCodes: codes }, { onSuccess: onClose });
    else invite.mutate({ email, displayName: name || undefined, roleCodes: codes }, { onSuccess: onClose });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{user ? `Roles for ${user.displayName ?? user.email}` : 'Invite staff'}</DialogTitle>
          <DialogDescription>
            {user ? 'Changes apply on their next request.' : 'They set a password with “Forgot password” on the sign-in page.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3">
          {user ? null : (
            <>
              <div className="grid gap-1.5">
                <Label htmlFor="staff-email">Email</Label>
                <Input id="staff-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="staff-name">Name</Label>
                <Input id="staff-name" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
            </>
          )}
          <CheckList options={roles.map((r) => ({ value: r.code, label: r.name }))} value={codes} onChange={setCodes} />
          <Button type="submit" disabled={invite.isPending || setRoles.isPending || !codes.length}>
            {user ? 'Save roles' : 'Send invite'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** `role` null creates a new one. */
function RoleDialog({ role, onClose }: { role: Role | null; onClose: () => void }) {
  const canManage = usePermission('role.manage');
  const permissions = usePermissionList(canManage);
  const save = useSaveRole();
  const remove = useDeleteRole();
  const [code, setCode] = useState(role?.code ?? '');
  const [name, setName] = useState(role?.name ?? '');
  const [codes, setCodes] = useState<string[]>(role?.permissions.map((p) => p.code) ?? []);
  const [confirm, setConfirm] = useState(false);
  const locked = !canManage || role?.code === 'SUPER_ADMIN';
  const options = (permissions.data ?? role?.permissions ?? []).map((p) => ({ value: p.code, label: p.code }));

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{role ? role.name : 'New role'}</DialogTitle>
          <DialogDescription>
            {role?.code === 'SUPER_ADMIN'
              ? 'Super admins can do everything; this cannot be changed.'
              : 'You can only grant permissions you hold.'}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate({ id: role?.id, code, name, permissions: codes }, { onSuccess: onClose });
          }}
          className="grid gap-3"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="role-name">Name</Label>
              <Input id="role-name" value={name} onChange={(e) => setName(e.target.value)} disabled={locked} required minLength={2} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="role-code">Code</Label>
              <Input
                id="role-code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_'))}
                disabled={!!role}
                required
              />
            </div>
          </div>
          {permissions.isError ? (
            <ErrorState error={permissions.error} />
          ) : (
            <CheckList options={options} value={codes} onChange={setCodes} disabled={locked} />
          )}
          <div className="flex justify-between gap-2">
            {role && !role.builtIn && canManage ? (
              <Button type="button" variant="destructive" onClick={() => setConfirm(true)}>
                Delete role
              </Button>
            ) : (
              <span />
            )}
            {locked ? null : (
              <Button type="submit" disabled={save.isPending}>
                Save role
              </Button>
            )}
          </div>
        </form>
        {role ? (
          <ConfirmDialog
            open={confirm}
            onOpenChange={setConfirm}
            title={`Delete ${role.name}?`}
            description="This cannot be undone."
            actionLabel="Delete"
            onConfirm={() => remove.mutate(role.id, { onSuccess: onClose })}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export function StaffRolesPage() {
  const roles = useRoles();
  const staff = useStaff();
  const canAssign = usePermission('user.roles');
  const [editingStaff, setEditingStaff] = useState<StaffUser | null | undefined>(undefined);
  const [editingRole, setEditingRole] = useState<Role | null | undefined>(undefined);

  return (
    <>
      <PageHeader title="Staff & roles" description="Who can use this console, and what each role may do." />
      <Tabs defaultValue="staff">
        <TabsList>
          <TabsTrigger value="staff">Staff</TabsTrigger>
          <TabsTrigger value="roles">Roles</TabsTrigger>
        </TabsList>

        <TabsContent value="staff" className="grid gap-3">
          <PermissionGate permission="user.roles">
            <Button className="justify-self-end" onClick={() => setEditingStaff(null)}>
              Invite staff
            </Button>
          </PermissionGate>
          <Card className="overflow-x-auto">
            {staff.isPending ? (
              <Skeleton className="m-4 h-32" />
            ) : staff.isError ? (
              <ErrorState error={staff.error} onRetry={() => void staff.refetch()} />
            ) : !staff.data.items.length ? (
              <EmptyState title="No staff yet" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Roles</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Last sign-in</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {staff.data.items.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell>
                        <div className="font-medium">{u.displayName ?? '—'}</div>
                        <div className="text-xs text-muted-foreground">{u.email}</div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {u.roles.map((r) => (
                            <Badge key={r.code}>{r.name}</Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell>{u.status}</TableCell>
                      <TableCell className="tabular whitespace-nowrap">
                        {u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Never'}
                      </TableCell>
                      <TableCell className="text-right">
                        {canAssign ? (
                          <Button size="sm" variant="outline" onClick={() => setEditingStaff(u)}>
                            Edit roles
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="roles" className="grid gap-3">
          <PermissionGate permission="role.manage">
            <Button className="justify-self-end" onClick={() => setEditingRole(null)}>
              New role
            </Button>
          </PermissionGate>
          <Card className="overflow-x-auto">
            {roles.isPending ? (
              <Skeleton className="m-4 h-32" />
            ) : roles.isError ? (
              <ErrorState error={roles.error} onRetry={() => void roles.refetch()} />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Role</TableHead>
                    <TableHead>Permissions</TableHead>
                    <TableHead>People</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {roles.data.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        <div className="font-medium">{r.name}</div>
                        <div className="font-mono text-xs text-muted-foreground">{r.code}</div>
                      </TableCell>
                      <TableCell className="tabular">{r.code === 'SUPER_ADMIN' ? 'All' : r.permissions.length}</TableCell>
                      <TableCell className="tabular">{r.userCount}</TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="outline" onClick={() => setEditingRole(r)}>
                          Open
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </TabsContent>
      </Tabs>

      {editingStaff !== undefined ? (
        <StaffDialog user={editingStaff} roles={roles.data ?? []} onClose={() => setEditingStaff(undefined)} />
      ) : null}
      {editingRole !== undefined ? <RoleDialog role={editingRole} onClose={() => setEditingRole(undefined)} /> : null}
    </>
  );
}
