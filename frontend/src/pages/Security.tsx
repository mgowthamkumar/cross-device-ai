import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Fingerprint,
  Info,
  KeyRound,
  LockKeyhole,
  ShieldCheck,
  ShieldAlert,
  UserPlus,
  X,
} from 'lucide-react';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { PageHeader } from '../components/common/PageHeader';
import { ToggleSwitch } from '../components/common/ToggleSwitch';
import { useApp } from '../context/AppContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import type { AuthorizedUser, PermissionSetting, UserRole } from '../types';

function AddUserDialog({
  open,
  onClose,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  onAdd: (input: { name: string; email: string; role: UserRole }) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('Trusted Member');

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !email.trim()) return;
    onAdd({ name, email, role });
    setName('');
    setEmail('');
    setRole('Trusted Member');
    onClose();
  };

  return (
    <dialog ref={ref} aria-labelledby={titleId} onClose={onClose} className="app-dialog">
      <div className="p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 id={titleId} className="text-lg font-semibold text-slate-50">
              Add Authorised User (Mock)
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              No email is sent; this adds a preview profile to the local table.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add user dialog"
            className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="size-4.5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="mock-user-name" className="block text-xs font-medium text-slate-200">
              Full name <span className="text-rose-300">*</span>
            </label>
            <input
              id="mock-user-name"
              type="text"
              required
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Priya Sharma"
              className="mt-1.5 min-h-11 w-full rounded-xl border border-[var(--border-default)] bg-[#071310]/90 px-3.5 text-sm text-slate-100 placeholder:text-[var(--text-muted)]"
            />
          </div>
          <div>
            <label htmlFor="mock-user-email" className="block text-xs font-medium text-slate-200">
              Email <span className="text-rose-300">*</span>
            </label>
            <input
              id="mock-user-email"
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="priya@example.local"
              className="mt-1.5 min-h-11 w-full rounded-xl border border-[var(--border-default)] bg-[#071310]/90 px-3.5 text-sm text-slate-100 placeholder:text-[var(--text-muted)]"
            />
          </div>
          <div>
            <label htmlFor="mock-user-role" className="block text-xs font-medium text-slate-200">
              Role
            </label>
            <select
              id="mock-user-role"
              value={role}
              onChange={(event) => setRole(event.target.value as UserRole)}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-[var(--border-default)] bg-[#071310]/90 px-3 text-sm text-slate-100"
            >
              <option value="Trusted Member">Trusted Member</option>
              <option value="Guest">Guest</option>
              <option value="Owner">Owner</option>
            </select>
          </div>
          <div className="mt-6 flex justify-end gap-2.5 border-t border-[var(--border-subtle)] pt-4">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Add Mock User
            </Button>
          </div>
        </form>
      </div>
    </dialog>
  );
}

const statusBadge = {
  active: { variant: 'success' as const, label: 'Active' },
  pending: { variant: 'warning' as const, label: 'Pending' },
  suspended: { variant: 'danger' as const, label: 'Suspended' },
};

export function Security() {
  useDocumentTitle('Security');
  const {
    users,
    authMethods,
    permissions,
    addMockUser,
    toggleUserSuspension,
    revokeUser,
    toggleAuthMethod,
    togglePermission,
  } = useApp();

  const [addUserOpen, setAddUserOpen] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<AuthorizedUser | null>(null);

  const groupedPermissions = useMemo(() => {
    const groups: Record<PermissionSetting['category'], PermissionSetting[]> = {
      'Sync & Transfer': [],
      'Device Control': [],
      'Privacy & Discovery': [],
    };
    permissions.forEach((perm) => groups[perm.category].push(perm));
    return groups;
  }, [permissions]);

  const activeAuthCount = authMethods.filter((m) => m.enabled).length;
  const activeUsersCount = users.filter((u) => u.status === 'active').length;

  return (
    <>
      <PageHeader
        eyebrow="Access & Trust"
        title="Security"
        description="Preview authorised users, authentication methods, and cross-device permission controls."
        actions={
          <Button variant="primary" size="md" onClick={() => setAddUserOpen(true)}>
            <UserPlus className="size-4" aria-hidden="true" />
            <span>Add Mock User</span>
          </Button>
        }
      />

      <div className="flex items-start gap-2.5 rounded-xl border border-purple-400/25 bg-purple-500/8 px-4 py-3 text-xs leading-relaxed text-purple-100">
        <Info className="mt-0.5 size-4 shrink-0 text-purple-300" aria-hidden="true" />
        <p>
          <strong>Mock UI Only:</strong> Authentication methods, user access records, and
          permission toggles are interactive visual previews with no real authentication or cloud
          enforcement yet.
        </p>
      </div>

      {/* Security Summary */}
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card padding="sm" className="flex items-center gap-3.5">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/35 bg-emerald-500/12 text-emerald-300">
            <ShieldCheck className="size-5" aria-hidden="true" />
          </div>
          <div>
            <dt className="text-xs text-[var(--text-muted)]">Mock Posture</dt>
            <dd className="text-base font-semibold text-slate-50">Zero-Trust Ready</dd>
          </div>
        </Card>

        <Card padding="sm" className="flex items-center gap-3.5">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-blue-400/35 bg-blue-500/12 text-blue-300">
            <Fingerprint className="size-5" aria-hidden="true" />
          </div>
          <div>
            <dt className="text-xs text-[var(--text-muted)]">Auth Methods Enabled</dt>
            <dd className="font-mono text-base font-semibold text-slate-50 tabular-nums">
              {activeAuthCount} / {authMethods.length}
            </dd>
          </div>
        </Card>

        <Card padding="sm" className="flex items-center gap-3.5">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-purple-400/35 bg-purple-500/12 text-purple-300">
            <KeyRound className="size-5" aria-hidden="true" />
          </div>
          <div>
            <dt className="text-xs text-[var(--text-muted)]">Active Authorised Users</dt>
            <dd className="font-mono text-base font-semibold text-slate-50 tabular-nums">
              {activeUsersCount} / {users.length}
            </dd>
          </div>
        </Card>
      </dl>

      {/* Authorised Users */}
      <Card padding="md" className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[var(--border-subtle)]">
          <div>
            <h2 className="text-base font-semibold text-slate-50">Authorised Users</h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Simulated accounts permitted to interact with paired devices
            </p>
          </div>
        </div>

        {/* Desktop Table */}
        <div className="mt-4 hidden md:block overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="visually-hidden">
              Mock authorised users with roles, linked devices, and status
            </caption>
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-xs font-medium text-[var(--text-muted)]">
                <th scope="col" className="pb-3 pr-4">User</th>
                <th scope="col" className="pb-3 pr-4">Role</th>
                <th scope="col" className="pb-3 pr-4">Devices</th>
                <th scope="col" className="pb-3 pr-4">Status</th>
                <th scope="col" className="pb-3 pr-4">Last Verified</th>
                <th scope="col" className="pb-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {users.map((user) => {
                const badge = statusBadge[user.status];
                return (
                  <tr key={user.id} className="align-middle">
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-3">
                        <span
                          aria-hidden="true"
                          className="flex size-9 shrink-0 items-center justify-center rounded-full border border-blue-400/30 bg-gradient-to-br from-blue-500/20 to-purple-500/20 text-xs font-semibold text-slate-100"
                        >
                          {user.initials}
                        </span>
                        <div className="min-w-0">
                          <p className="font-medium text-slate-100">{user.name}</p>
                          <p className="text-xs text-[var(--text-muted)]">{user.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 pr-4">
                      <Badge variant={user.role === 'Owner' ? 'purple' : user.role === 'Trusted Member' ? 'blue' : 'neutral'}>
                        {user.role}
                      </Badge>
                    </td>
                    <td className="py-3.5 pr-4 font-mono text-xs text-slate-200 tabular-nums">
                      {user.linkedDevices}
                    </td>
                    <td className="py-3.5 pr-4">
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </td>
                    <td className="py-3.5 pr-4 text-xs text-[var(--text-secondary)]">
                      {user.lastVerified}
                    </td>
                    <td className="py-3.5 text-right">
                      {user.role === 'Owner' ? (
                        <span className="text-xs text-[var(--text-muted)]">Protected</span>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => toggleUserSuspension(user.id)}
                          >
                            {user.status === 'suspended' ? 'Restore' : 'Suspend'}
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => setRevokeTarget(user)}
                          >
                            Revoke
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Stacked List */}
        <ul className="mt-4 space-y-3 md:hidden">
          {users.map((user) => {
            const badge = statusBadge[user.status];
            return (
              <li
                key={user.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[#071310]/85 p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      aria-hidden="true"
                      className="flex size-9 shrink-0 items-center justify-center rounded-full border border-blue-400/30 bg-blue-500/15 text-xs font-semibold text-slate-100"
                    >
                      {user.initials}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-100">{user.name}</p>
                      <p className="truncate text-xs text-[var(--text-muted)]">{user.email}</p>
                    </div>
                  </div>
                  <Badge variant={badge.variant}>{badge.label}</Badge>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <Badge variant={user.role === 'Owner' ? 'purple' : 'blue'}>{user.role}</Badge>
                  <span className="font-mono tabular-nums">{user.linkedDevices} devices</span>
                  <span>· {user.lastVerified}</span>
                </div>
                {user.role !== 'Owner' && (
                  <div className="mt-3 flex gap-2 border-t border-[var(--border-subtle)] pt-3">
                    <Button
                      variant="secondary"
                      size="sm"
                      className="flex-1"
                      onClick={() => toggleUserSuspension(user.id)}
                    >
                      {user.status === 'suspended' ? 'Restore' : 'Suspend'}
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      className="flex-1"
                      onClick={() => setRevokeTarget(user)}
                    >
                      Revoke
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      {/* Authentication Methods */}
      <section aria-labelledby="auth-methods-heading" className="space-y-3.5">
        <div>
          <h2 id="auth-methods-heading" className="text-lg font-semibold text-slate-50">
            Authentication Methods
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Planned verification providers for Windows and Android clients
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {authMethods.map((method) => (
            <Card key={method.id} padding="md" className="flex flex-col justify-between gap-4">
              <ToggleSwitch
                label={method.name}
                description={method.description}
                checked={method.enabled}
                onChange={() => toggleAuthMethod(method.id)}
              />
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={method.strength === 'Hardware-backed' ? 'blue' : method.strength === 'Biometric' ? 'purple' : 'neutral'}>
                    <LockKeyhole className="size-3" aria-hidden="true" />
                    <span>{method.strength}</span>
                  </Badge>
                  <span className="text-[var(--text-muted)]">{method.platformScope}</span>
                </div>
                <span className="font-mono text-[var(--text-muted)] tabular-nums">
                  {method.configuredCount} configured · {method.lastUsed}
                </span>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* Permission Settings Matrix */}
      <section aria-labelledby="permissions-heading" className="space-y-3.5">
        <div>
          <h2 id="permissions-heading" className="text-lg font-semibold text-slate-50">
            Permission Settings
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Control which mock cross-device capabilities Synapse AI is allowed to perform
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          {(Object.entries(groupedPermissions) as [PermissionSetting['category'], PermissionSetting[]][]).map(
            ([category, items]) => (
              <Card key={category} padding="md" className="flex flex-col gap-4">
                <h3 className="text-sm font-semibold text-slate-100 border-b border-[var(--border-subtle)] pb-2.5">
                  {category}
                </h3>
                <div className="space-y-4">
                  {items.map((perm) => (
                    <div key={perm.id} className="space-y-1.5">
                      <ToggleSwitch
                        label={perm.name}
                        description={perm.description}
                        checked={perm.enabled}
                        onChange={() => togglePermission(perm.id)}
                      />
                      {perm.riskLevel === 'elevated' && (
                        <div className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300">
                          <ShieldAlert className="size-3" aria-hidden="true" />
                          <span>Elevated permission</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </Card>
            ),
          )}
        </div>
      </section>

      <AddUserDialog
        open={addUserOpen}
        onClose={() => setAddUserOpen(false)}
        onAdd={addMockUser}
      />

      <ConfirmDialog
        open={revokeTarget !== null}
        title={revokeTarget ? `Revoke access for ${revokeTarget.name}?` : 'Revoke access?'}
        description="Removes this user from the local mock authorised users table."
        confirmLabel="Revoke Access"
        destructive
        onConfirm={() => {
          if (revokeTarget) revokeUser(revokeTarget.id);
          setRevokeTarget(null);
        }}
        onCancel={() => setRevokeTarget(null)}
      />
    </>
  );
}
