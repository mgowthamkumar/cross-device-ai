import React, { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Fingerprint,
  KeyRound,
  LockKeyhole,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { InfoBanner } from '../components/common/InfoBanner';
import { ModalDialog } from '../components/common/ModalDialog';
import { PageHeader } from '../components/common/PageHeader';
import { SegmentedControl } from '../components/common/SegmentedControl';
import { StatTile } from '../components/common/StatTile';
import { ToggleSwitch } from '../components/common/ToggleSwitch';
import { useApp } from '../context/AppContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import type { AuthorizedUser, PermissionSetting, UserRole } from '../types';

type RoleFilter = 'all' | UserRole;
type PermissionFilter = 'all' | 'enabled' | 'disabled' | 'elevated';

function AddUserDialog({
  open,
  onClose,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  onAdd: (input: { name: string; email: string; role: UserRole }) => void;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('Trusted Member');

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
    <ModalDialog
      open={open}
      title="Add Authorised User (Mock)"
      subtitle="No email is sent; this adds a preview profile to the local directory."
      closeLabel="Close add user dialog"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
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
            className="synapse-input mt-1.5 min-h-11"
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
            className="synapse-input mt-1.5 min-h-11"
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
            className="synapse-input mt-1.5 min-h-11"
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
    </ModalDialog>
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
    approveMockUser,
    toggleUserSuspension,
    revokeUser,
    toggleAuthMethod,
    togglePermission,
  } = useApp();

  const [addUserOpen, setAddUserOpen] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<AuthorizedUser | null>(null);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [permissionFilter, setPermissionFilter] = useState<PermissionFilter>('all');

  const roleOptions = useMemo(
    () => [
      { id: 'all' as RoleFilter, label: 'All', count: users.length },
      { id: 'Owner' as RoleFilter, label: 'Owner', count: users.filter((u) => u.role === 'Owner').length },
      {
        id: 'Trusted Member' as RoleFilter,
        label: 'Trusted',
        count: users.filter((u) => u.role === 'Trusted Member').length,
      },
      { id: 'Guest' as RoleFilter, label: 'Guest', count: users.filter((u) => u.role === 'Guest').length },
    ],
    [users],
  );

  const filteredUsers = useMemo(
    () => (roleFilter === 'all' ? users : users.filter((u) => u.role === roleFilter)),
    [roleFilter, users],
  );

  const permissionFilterOptions = useMemo(
    () => [
      { id: 'all' as PermissionFilter, label: 'All', count: permissions.length },
      {
        id: 'enabled' as PermissionFilter,
        label: 'Allowed',
        count: permissions.filter((p) => p.enabled).length,
      },
      {
        id: 'disabled' as PermissionFilter,
        label: 'Disabled',
        count: permissions.filter((p) => !p.enabled).length,
      },
      {
        id: 'elevated' as PermissionFilter,
        label: 'Elevated',
        count: permissions.filter((p) => p.riskLevel === 'elevated').length,
      },
    ],
    [permissions],
  );

  const groupedPermissions = useMemo(() => {
    const groups: Record<PermissionSetting['category'], PermissionSetting[]> = {
      'Sync & Transfer': [],
      'Device Control': [],
      'Privacy & Discovery': [],
    };
    permissions.forEach((perm) => {
      const matches =
        permissionFilter === 'all'
          ? true
          : permissionFilter === 'enabled'
            ? perm.enabled
            : permissionFilter === 'disabled'
              ? !perm.enabled
              : perm.riskLevel === 'elevated';
      if (matches) groups[perm.category].push(perm);
    });
    return groups;
  }, [permissions, permissionFilter]);

  const activeAuthCount = authMethods.filter((m) => m.enabled).length;
  const activeUsersCount = users.filter((u) => u.status === 'active').length;
  const enabledPermCount = permissions.filter((p) => p.enabled).length;

  return (
    <>
      <PageHeader
        eyebrow="Access & Trust"
        title="Security"
        description="Manage mock authorised users, authentication methods, and cross-device permission policies."
        actions={
          <Button variant="primary" size="md" onClick={() => setAddUserOpen(true)}>
            <UserPlus className="size-4" aria-hidden="true" />
            <span>Add Mock User</span>
          </Button>
        }
      />

      <InfoBanner tone="purple">
        <strong>Mock UI Only:</strong> Authentication methods, user access records, and permission
        toggles are interactive visual previews with no real authentication or cloud enforcement
        yet.
      </InfoBanner>

      {/* Security Summary */}
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile
          label="Mock Posture"
          value="Protected"
          suffix={`${enabledPermCount}/${permissions.length} perms`}
          icon={ShieldCheck}
          iconClassName="text-emerald-300"
        />
        <StatTile
          label="Auth Methods Enabled"
          value={`${activeAuthCount} / ${authMethods.length}`}
          icon={Fingerprint}
          iconClassName="text-blue-300"
        />
        <StatTile
          label="Active Authorised Users"
          value={`${activeUsersCount} / ${users.length}`}
          icon={KeyRound}
          iconClassName="text-purple-300"
        />
      </dl>

      {/* Authorised Users */}
      <Card padding="md" className="overflow-hidden">
        <div className="flex flex-col gap-3 pb-4 border-b border-[var(--border-subtle)] sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-50">Authorised Users</h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Simulated accounts permitted to interact with paired devices
            </p>
          </div>
          <SegmentedControl
            ariaLabel="Filter users by role"
            options={roleOptions}
            value={roleFilter}
            onChange={setRoleFilter}
            size="sm"
            tone="neutral"
          />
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
              {filteredUsers.map((user) => {
                const badge = statusBadge[user.status];
                return (
                  <tr key={user.id} className="align-middle transition-colors hover:bg-[#091915]/55">
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-3">
                        <span
                          aria-hidden="true"
                          className="flex size-9 shrink-0 items-center justify-center rounded-full border border-emerald-300/30 bg-gradient-to-br from-blue-500/20 to-emerald-500/20 text-xs font-semibold text-slate-100"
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
                      <Badge
                        variant={
                          user.role === 'Owner'
                            ? 'purple'
                            : user.role === 'Trusted Member'
                              ? 'blue'
                              : 'neutral'
                        }
                      >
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
                          {user.status === 'pending' && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => approveMockUser(user.id)}
                            >
                              <UserCheck className="size-3.5" aria-hidden="true" />
                              <span>Activate</span>
                            </Button>
                          )}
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
          {filteredUsers.map((user) => {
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
                      className="flex size-9 shrink-0 items-center justify-center rounded-full border border-emerald-300/30 bg-blue-500/15 text-xs font-semibold text-slate-100"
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
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-3">
                    {user.status === 'pending' && (
                      <Button
                        variant="primary"
                        size="sm"
                        className="flex-1"
                        onClick={() => approveMockUser(user.id)}
                      >
                        Activate
                      </Button>
                    )}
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
            <Card
              key={method.id}
              padding="md"
              className={`flex flex-col justify-between gap-4 transition-colors ${
                method.enabled
                  ? 'border-emerald-300/25'
                  : 'border-dashed border-slate-500/35 opacity-85'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant={method.enabled ? 'success' : 'neutral'}>
                    {method.enabled ? (
                      <>
                        <CheckCircle2 className="size-3" aria-hidden="true" />
                        <span>Enabled</span>
                      </>
                    ) : (
                      <>
                        <Ban className="size-3" aria-hidden="true" />
                        <span>Disabled</span>
                      </>
                    )}
                  </Badge>
                  <span className="text-[11px] text-[var(--text-muted)]">{method.platformScope}</span>
                </div>
                <ToggleSwitch
                  label={method.name}
                  description={method.description}
                  checked={method.enabled}
                  onChange={() => toggleAuthMethod(method.id)}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
                <Badge
                  variant={
                    method.strength === 'Hardware-backed'
                      ? 'blue'
                      : method.strength === 'Biometric'
                        ? 'purple'
                        : 'neutral'
                  }
                >
                  <LockKeyhole className="size-3" aria-hidden="true" />
                  <span>{method.strength}</span>
                </Badge>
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
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="permissions-heading" className="text-lg font-semibold text-slate-50">
              Permission Settings
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Clearly distinguish allowed vs disabled mock capabilities across paired devices
            </p>
          </div>
          <SegmentedControl
            ariaLabel="Filter permissions"
            options={permissionFilterOptions}
            value={permissionFilter}
            onChange={setPermissionFilter}
            size="sm"
            tone="neutral"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          {(
            Object.entries(groupedPermissions) as [
              PermissionSetting['category'],
              PermissionSetting[],
            ][]
          ).map(([category, items]) => {
            const totalInCategory = permissions.filter((p) => p.category === category).length;
            const enabledInCategory = permissions.filter(
              (p) => p.category === category && p.enabled,
            ).length;

            return (
              <Card key={category} padding="md" className="flex flex-col gap-3.5">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                  <h3 className="text-sm font-semibold text-slate-100">{category}</h3>
                  <span className="rounded-full border border-[var(--border-subtle)] bg-[#071512] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                    {enabledInCategory}/{totalInCategory} on
                  </span>
                </div>

                {items.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--border-subtle)] py-6 text-center text-xs text-[var(--text-muted)]">
                    No matching permissions in this category.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {items.map((perm) => (
                      <div
                        key={perm.id}
                        className={`rounded-xl border p-3 transition-colors ${
                          perm.enabled
                            ? 'border-emerald-300/28 bg-[#071813]/82'
                            : 'border-dashed border-slate-500/35 bg-[#050c0b]/70'
                        }`}
                      >
                        <ToggleSwitch
                          label={perm.name}
                          description={perm.description}
                          checked={perm.enabled}
                          onChange={() => togglePermission(perm.id)}
                        />
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          <Badge variant={perm.enabled ? 'success' : 'neutral'}>
                            {perm.enabled ? (
                              <>
                                <CheckCircle2 className="size-3" aria-hidden="true" />
                                <span>Allowed</span>
                              </>
                            ) : (
                              <>
                                <Ban className="size-3" aria-hidden="true" />
                                <span>Disabled</span>
                              </>
                            )}
                          </Badge>
                          {perm.riskLevel === 'elevated' && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300">
                              <ShieldAlert className="size-3" aria-hidden="true" />
                              <span>Elevated</span>
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            );
          })}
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
