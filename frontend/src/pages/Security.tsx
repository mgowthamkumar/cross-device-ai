import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  Fingerprint,
  History,
  KeyRound,
  Laptop,
  LockKeyhole,
  LogOut,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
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
import { AuthSimulators } from '../components/security/AuthSimulators';
import { useApp } from '../context/AppContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import type {
  AppPreferences,
  AuthorizedUser,
  PermissionSetting,
  UserAccessStatus,
  UserRole,
} from '../types';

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
  const [role, setRole] = useState<UserRole>('Secondary User');
  const [error, setError] = useState('');

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError('Enter the user’s full name.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Enter a valid mock email address (e.g. name@example.local).');
      return;
    }
    onAdd({ name, email, role });
    setName('');
    setEmail('');
    setRole('Secondary User');
    setError('');
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      title="Add Authorised User (Mock)"
      subtitle="No email is sent; this adds a local mock profile for role & device permission previews."
      closeLabel="Close add user dialog"
      onClose={() => {
        setError('');
        onClose();
      }}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label htmlFor="mock-user-name" className="block text-xs font-medium text-slate-200">
            Full name <span className="text-rose-300">*</span>
          </label>
          <input
            id="mock-user-name"
            type="text"
            autoFocus
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (error) setError('');
            }}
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
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (error) setError('');
            }}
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
            <option value="Secondary User">Secondary User</option>
            <option value="Guest">Guest</option>
            <option value="Primary Admin">Primary Admin</option>
          </select>
        </div>
        {error && (
          <p role="alert" className="text-xs text-rose-300">
            {error}
          </p>
        )}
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

const statusBadge: Record<
  UserAccessStatus,
  { variant: 'success' | 'warning' | 'danger' | 'neutral'; label: string }
> = {
  active: { variant: 'success', label: 'Active' },
  pending: { variant: 'warning', label: 'Pending' },
  suspended: { variant: 'warning', label: 'Suspended' },
  revoked: { variant: 'danger', label: 'Revoked' },
};

export function Security() {
  useDocumentTitle('Security');
  const {
    devices,
    users,
    sessions,
    loginHistory,
    securityEvents,
    authMethods,
    permissions,
    preferences,
    addMockUser,
    approveMockUser,
    toggleUserSuspension,
    revokeUserAccess,
    restoreUserAccess,
    revokeUser,
    toggleUserDeviceAccess,
    revokeSession,
    revokeOtherSessions,
    logLoginEvent,
    acknowledgeSecurityEvent,
    simulateSuspiciousAlert,
    toggleAuthMethod,
    togglePermission,
    updatePreferences,
    notify,
  } = useApp();

  const [addUserOpen, setAddUserOpen] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<AuthorizedUser | null>(null);
  const [removeTarget, setRemoveTarget] = useState<AuthorizedUser | null>(null);
  const [revokeAllSessionsOpen, setRevokeAllSessionsOpen] = useState(false);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [permissionFilter, setPermissionFilter] = useState<PermissionFilter>('all');
  const [permUserId, setPermUserId] = useState<string>(() => users[0]?.id ?? '');

  const selectedPermUser = useMemo(
    () => users.find((u) => u.id === permUserId) ?? users[0] ?? null,
    [permUserId, users],
  );

  const unacknowledgedAlerts = useMemo(
    () => securityEvents.filter((e) => !e.acknowledged && e.severity !== 'info'),
    [securityEvents],
  );

  const roleOptions = useMemo(
    () => [
      { id: 'all' as RoleFilter, label: 'All', count: users.length },
      {
        id: 'Primary Admin' as RoleFilter,
        label: 'Primary Admin',
        count: users.filter((u) => u.role === 'Primary Admin').length,
      },
      {
        id: 'Secondary User' as RoleFilter,
        label: 'Secondary',
        count: users.filter((u) => u.role === 'Secondary User').length,
      },
      {
        id: 'Guest' as RoleFilter,
        label: 'Guest',
        count: users.filter((u) => u.role === 'Guest').length,
      },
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
  const activeSessionsCount = sessions.filter((s) => s.status === 'active').length;
  const otherActiveSessionsCount = sessions.filter((s) => s.status === 'active' && !s.current).length;

  const handleSimulatedAuthResult = (method: string, success: boolean) => {
    logLoginEvent({
      userName: preferences.displayName,
      deviceName: 'Web Console',
      method,
      location: '192.168.1.42 · Local Preview',
      status: success ? 'success' : 'failed',
    });
    notify({
      title: success ? `${method} verified (simulated)` : `${method} failed (simulated)`,
      description: 'Preview only — no real biometric or credential check occurred.',
      variant: success ? 'success' : 'error',
      kind: 'system',
    });
  };

  return (
    <>
      <PageHeader
        eyebrow="Access & Trust"
        title="Security"
        description="Manage authorised user roles, mock biometric simulators, PIN/MFA rules, device-specific permissions, sessions, and security alerts."
        actions={
          <>
            <Button variant="secondary" size="md" onClick={simulateSuspiciousAlert}>
              <ShieldAlert className="size-4 text-amber-300" aria-hidden="true" />
              <span>Simulate Alert</span>
            </Button>
            <Button variant="primary" size="md" onClick={() => setAddUserOpen(true)}>
              <UserPlus className="size-4" aria-hidden="true" />
              <span>Add Mock User</span>
            </Button>
          </>
        }
      />

      <InfoBanner tone="purple">
        <strong>Simulated Security UI Only:</strong> Fingerprint scanning, voice authentication,
        PIN/MFA toggles, and session revocation are interactive frontend previews. No real
        biometric sensors, credentials, or backend identity enforcement are active.
      </InfoBanner>

      {/* Suspicious Access Warning Banner */}
      {unacknowledgedAlerts.length > 0 && (
        <div
          role="alert"
          className="space-y-3 rounded-2xl border border-rose-400/45 bg-rose-500/10 p-4 text-rose-100"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 size-5 shrink-0 text-rose-300" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-rose-100">
                  {unacknowledgedAlerts.length} suspicious or unverified security{' '}
                  {unacknowledgedAlerts.length === 1 ? 'alert requires' : 'alerts require'} review
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-rose-100/90">
                  {unacknowledgedAlerts[0].title}: {unacknowledgedAlerts[0].description}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => unacknowledgedAlerts.forEach((a) => acknowledgeSecurityEvent(a.id))}
              >
                <Check className="size-3.5 text-emerald-300" aria-hidden="true" />
                <span>Acknowledge All</span>
              </Button>
              {otherActiveSessionsCount > 0 && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => setRevokeAllSessionsOpen(true)}
                >
                  End Other Sessions
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Security Summary */}
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Security Posture"
          value={unacknowledgedAlerts.length > 0 ? 'Review' : 'Protected'}
          meta={unacknowledgedAlerts.length > 0 ? `${unacknowledgedAlerts.length} alert(s)` : undefined}
          icon={unacknowledgedAlerts.length > 0 ? ShieldAlert : ShieldCheck}
          iconClassName={unacknowledgedAlerts.length > 0 ? 'text-amber-300' : 'text-emerald-300'}
        />
        <StatTile
          label="Authorised Users"
          value={`${activeUsersCount} / ${users.length}`}
          icon={KeyRound}
          iconClassName="text-purple-300"
        />
        <StatTile
          label="Active Sessions"
          value={activeSessionsCount}
          icon={Laptop}
          iconClassName="text-blue-300"
        />
        <StatTile
          label="Auth Methods Enabled"
          value={`${activeAuthCount} / ${authMethods.length}`}
          icon={Fingerprint}
          iconClassName="text-emerald-300"
        />
      </dl>

      {/* Authorised Users */}
      <Card padding="md" className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-50">Authorised Users &amp; Roles</h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Manage primary administrator, secondary user, and guest profiles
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
        <div className="mt-4 hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <caption className="visually-hidden">
              Mock authorised users with roles, linked devices, and access status
            </caption>
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-xs font-medium text-[var(--text-muted)]">
                <th scope="col" className="pr-4 pb-3">User</th>
                <th scope="col" className="pr-4 pb-3">Role</th>
                <th scope="col" className="pr-4 pb-3">Devices</th>
                <th scope="col" className="pr-4 pb-3">Access Status</th>
                <th scope="col" className="pr-4 pb-3">Last Verified</th>
                <th scope="col" className="pb-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredUsers.map((user) => {
                const badge = statusBadge[user.status];
                const isPrimary = user.role === 'Primary Admin';
                return (
                  <tr
                    key={user.id}
                    className="align-middle transition-colors hover:bg-[#091915]/55"
                  >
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
                          isPrimary
                            ? 'purple'
                            : user.role === 'Secondary User'
                              ? 'blue'
                              : 'neutral'
                        }
                      >
                        {user.role}
                      </Badge>
                    </td>
                    <td className="py-3.5 pr-4 font-mono text-xs text-slate-200 tabular-nums">
                      {user.allowedDeviceIds.length}
                    </td>
                    <td className="py-3.5 pr-4">
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </td>
                    <td className="py-3.5 pr-4 text-xs text-[var(--text-secondary)]">
                      {user.lastVerified}
                    </td>
                    <td className="py-3.5 text-right">
                      {isPrimary ? (
                        <span className="text-xs text-[var(--text-muted)]">Protected Admin</span>
                      ) : (
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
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
                          {user.status === 'revoked' ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => restoreUserAccess(user.id)}
                            >
                              <RotateCcw className="size-3.5 text-emerald-300" aria-hidden="true" />
                              <span>Restore</span>
                            </Button>
                          ) : (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => toggleUserSuspension(user.id)}
                              >
                                {user.status === 'suspended' ? 'Unsuspend' : 'Suspend'}
                              </Button>
                              <Button
                                variant="danger"
                                size="sm"
                                onClick={() => setRevokeTarget(user)}
                              >
                                Revoke
                              </Button>
                            </>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Remove ${user.name}`}
                            onClick={() => setRemoveTarget(user)}
                          >
                            <Trash2 className="size-3.5 text-rose-300" aria-hidden="true" />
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
            const isPrimary = user.role === 'Primary Admin';
            return (
              <li
                key={user.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[#071310]/85 p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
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
                  <Badge variant={isPrimary ? 'purple' : 'blue'}>{user.role}</Badge>
                  <span className="font-mono tabular-nums">
                    {user.allowedDeviceIds.length} devices
                  </span>
                  <span>· {user.lastVerified}</span>
                </div>
                {!isPrimary && (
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
                    {user.status === 'revoked' ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        className="flex-1"
                        onClick={() => restoreUserAccess(user.id)}
                      >
                        Restore Access
                      </Button>
                    ) : (
                      <>
                        <Button
                          variant="secondary"
                          size="sm"
                          className="flex-1"
                          onClick={() => toggleUserSuspension(user.id)}
                        >
                          {user.status === 'suspended' ? 'Unsuspend' : 'Suspend'}
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          className="flex-1"
                          onClick={() => setRevokeTarget(user)}
                        >
                          Revoke
                        </Button>
                      </>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setRemoveTarget(user)}
                      aria-label={`Remove ${user.name}`}
                    >
                      <Trash2 className="size-3.5 text-rose-300" aria-hidden="true" />
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      {/* Simulated Biometric & Voice Authentication */}
      <section aria-labelledby="auth-sim-heading" className="space-y-3.5">
        <div>
          <h2 id="auth-sim-heading" className="text-lg font-semibold text-slate-50">
            Biometric &amp; Voice Authentication Preview
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Interactive mock verification interfaces (no real scanning or microphone capture)
          </p>
        </div>
        <AuthSimulators
          activeUserName={preferences.displayName}
          onResult={handleSimulatedAuthResult}
        />
      </section>

      {/* PIN / Password & MFA Settings */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card padding="md" className="space-y-4">
          <div className="flex items-center gap-2.5 border-b border-[var(--border-subtle)] pb-3">
            <LockKeyhole className="size-4.5 text-[var(--accent-primary)]" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-slate-50">
                PIN, Password &amp; MFA Policies
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Synced with Settings · mock preferences only (no secrets stored)
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <ToggleSwitch
              label="Require PIN / password unlock (mock)"
              description="Simulated unlock policy for elevated cross-device actions."
              checked={preferences.pinAuthEnabled}
              onChange={(next) => updatePreferences({ pinAuthEnabled: next })}
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="sec-pin-length" className="block text-xs font-medium text-slate-200">
                  Minimum PIN length
                </label>
                <select
                  id="sec-pin-length"
                  value={preferences.pinLength}
                  onChange={(event) =>
                    updatePreferences({
                      pinLength: Number(event.target.value) as AppPreferences['pinLength'],
                    })
                  }
                  disabled={!preferences.pinAuthEnabled}
                  className="synapse-input mt-1.5"
                >
                  <option value={4}>4 digits</option>
                  <option value={6}>6 digits (Recommended)</option>
                  <option value={8}>8 digits</option>
                </select>
              </div>

              <div>
                <label htmlFor="sec-mfa-method" className="block text-xs font-medium text-slate-200">
                  MFA factor preference
                </label>
                <select
                  id="sec-mfa-method"
                  value={preferences.mfaMethod}
                  onChange={(event) =>
                    updatePreferences({
                      mfaMethod: event.target.value as AppPreferences['mfaMethod'],
                    })
                  }
                  disabled={!preferences.mfaEnabled}
                  className="synapse-input mt-1.5"
                >
                  <option value="Authenticator App">Authenticator App</option>
                  <option value="Hardware Key">Hardware Key (FIDO2)</option>
                  <option value="Backup Codes">Backup Codes</option>
                </select>
              </div>
            </div>

            <ToggleSwitch
              label="Multi-factor authentication (MFA)"
              description="Require a second verification step for new device pairing (mock)."
              checked={preferences.mfaEnabled}
              onChange={(next) => updatePreferences({ mfaEnabled: next })}
            />
            <ToggleSwitch
              label="Require uppercase & symbol in passwords"
              description="Policy flag prepared for future account auth backend."
              checked={preferences.passwordRequireUpper}
              onChange={(next) => updatePreferences({ passwordRequireUpper: next })}
            />
            <ToggleSwitch
              label="Flag suspicious access attempts"
              description="Show warnings for unrecognised mock client handshakes."
              checked={preferences.suspiciousLoginAlerts}
              onChange={(next) => updatePreferences({ suspiciousLoginAlerts: next })}
            />
          </div>
        </Card>

        {/* Device-Specific User Permissions */}
        <Card padding="md" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-50">
                Device-Specific User Access
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Choose which registered mock devices each user can control
              </p>
            </div>
            <label htmlFor="perm-user-select" className="sr-only">
              Select user to edit device access
            </label>
            <select
              id="perm-user-select"
              value={selectedPermUser?.id ?? ''}
              onChange={(event) => setPermUserId(event.target.value)}
              className="synapse-input min-h-9 w-auto max-w-52"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.role})
                </option>
              ))}
            </select>
          </div>

          {selectedPermUser ? (
            <div className="space-y-2.5">
              {devices.map((device) => {
                const allowed = selectedPermUser.allowedDeviceIds.includes(device.id);
                const DeviceIcon = device.platform === 'windows' ? Laptop : Smartphone;
                return (
                  <div
                    key={device.id}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${
                      allowed
                        ? 'border-emerald-300/25 bg-[#071813]/80'
                        : 'border-[var(--border-subtle)] bg-[#050c0b]/70'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <DeviceIcon
                        className={`size-4 shrink-0 ${
                          device.platform === 'windows' ? 'text-blue-300' : 'text-purple-300'
                        }`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-slate-100">
                          {device.name}
                        </p>
                        <p className="truncate text-[11px] text-[var(--text-muted)]">
                          {device.osVersion} · {device.status}
                        </p>
                      </div>
                    </div>
                    <ToggleSwitch
                      label=""
                      ariaLabel={`Allow ${selectedPermUser.name} access to ${device.name}`}
                      checked={allowed}
                      disabled={selectedPermUser.status === 'revoked'}
                      onChange={() => toggleUserDeviceAccess(selectedPermUser.id, device.id)}
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="py-8 text-center text-xs text-[var(--text-muted)]">
              Add a mock user to configure device access.
            </p>
          )}
        </Card>
      </div>

      {/* Session Management */}
      <Card padding="md" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <div>
            <h2 className="text-base font-semibold text-slate-50">Active Sessions</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Inspect mock client sessions and sign out remote endpoints
            </p>
          </div>
          {otherActiveSessionsCount > 0 && (
            <Button
              variant="danger"
              size="sm"
              onClick={() => setRevokeAllSessionsOpen(true)}
            >
              <LogOut className="size-3.5" aria-hidden="true" />
              <span>Sign Out Others</span>
            </Button>
          )}
        </div>

        <ul className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {sessions.map((session) => {
            const DeviceIcon = session.platform === 'windows' ? Laptop : Smartphone;
            const isRevoked = session.status === 'revoked';
            return (
              <li
                key={session.id}
                className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 ${
                  isRevoked
                    ? 'border-dashed border-slate-500/35 bg-[#050c0b]/70 opacity-75'
                    : session.current
                      ? 'border-emerald-300/40 bg-[#081b15]/85'
                      : 'border-[var(--border-subtle)] bg-[#040c0b]/85'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <DeviceIcon
                        className={`size-4 shrink-0 ${
                          session.platform === 'windows' ? 'text-blue-300' : 'text-purple-300'
                        }`}
                        aria-hidden="true"
                      />
                      <p className="truncate text-sm font-semibold text-slate-100">
                        {session.deviceName}
                      </p>
                    </div>
                    <Badge
                      variant={
                        isRevoked ? 'danger' : session.current ? 'success' : 'blue'
                      }
                    >
                      {isRevoked ? 'Ended' : session.current ? 'Current' : 'Active'}
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">{session.userName}</p>
                  <p className="font-mono text-[11px] text-[var(--text-muted)]">
                    {session.ipAddress} · {session.location}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Started {session.startedAt} · {session.lastActive}
                  </p>
                </div>

                {!session.current && !isRevoked && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => revokeSession(session.id)}
                    className="w-full"
                  >
                    <LogOut className="size-3.5" aria-hidden="true" />
                    <span>Sign Out</span>
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      {/* Login Activity & Security Event History */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card padding="md" className="space-y-3.5">
          <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-3">
            <History className="size-4.5 text-[var(--accent-primary)]" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-slate-50">Login Activity History</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Recent mock verification and sign-in attempts
              </p>
            </div>
          </div>
          <ul className="divide-y divide-[var(--border-subtle)]">
            {loginHistory.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-1.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-medium text-slate-100">
                    {item.userName} · {item.deviceName}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {item.method} · {item.location} · {item.timestamp}
                  </p>
                </div>
                <Badge
                  variant={
                    item.status === 'success'
                      ? 'success'
                      : item.status === 'suspicious'
                        ? 'danger'
                        : 'warning'
                  }
                >
                  {item.status === 'success'
                    ? 'Success'
                    : item.status === 'suspicious'
                      ? 'Suspicious'
                      : 'Failed'}
                </Badge>
              </li>
            ))}
          </ul>
        </Card>

        <Card padding="md" className="space-y-3.5">
          <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-3">
            <ShieldAlert className="size-4.5 text-amber-300" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-slate-50">Security Event History</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Audit log of flagged access alerts and trust changes
              </p>
            </div>
          </div>
          <ul className="space-y-2.5">
            {securityEvents.map((event) => (
              <li
                key={event.id}
                className={`rounded-xl border p-3 text-xs ${
                  !event.acknowledged && event.severity === 'critical'
                    ? 'border-rose-400/40 bg-rose-500/10'
                    : !event.acknowledged && event.severity === 'warning'
                      ? 'border-amber-400/35 bg-amber-500/8'
                      : 'border-[var(--border-subtle)] bg-[#040c0b]/85'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-slate-100">{event.title}</p>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                      {event.timestamp}
                    </span>
                    <Badge
                      variant={
                        event.severity === 'critical'
                          ? 'danger'
                          : event.severity === 'warning'
                            ? 'warning'
                            : 'blue'
                      }
                    >
                      {event.severity}
                    </Badge>
                  </div>
                </div>
                <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">
                  {event.description}
                </p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-[var(--text-muted)]">{event.sourceDevice}</span>
                  {event.acknowledged ? (
                    <span className="text-[11px] font-medium text-emerald-300">Acknowledged</span>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => acknowledgeSecurityEvent(event.id)}
                    >
                      Acknowledge
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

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
              Global Permission Policies
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Workspace-wide mock policies across paired Windows and Android devices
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
        description="Marks this mock user as revoked and disables access until restored by the primary admin."
        confirmLabel="Revoke Access"
        destructive
        onConfirm={() => {
          if (revokeTarget) revokeUserAccess(revokeTarget.id);
          setRevokeTarget(null);
        }}
        onCancel={() => setRevokeTarget(null)}
      />

      <ConfirmDialog
        open={removeTarget !== null}
        title={removeTarget ? `Remove ${removeTarget.name}?` : 'Remove user?'}
        description="Permanently deletes this profile from the local mock authorised users directory."
        confirmLabel="Remove User"
        destructive
        onConfirm={() => {
          if (removeTarget) revokeUser(removeTarget.id);
          setRemoveTarget(null);
        }}
        onCancel={() => setRemoveTarget(null)}
      />

      <ConfirmDialog
        open={revokeAllSessionsOpen}
        title="Sign out all other sessions?"
        description="Ends every active mock session except this browser console."
        confirmLabel="Sign Out Others"
        destructive
        onConfirm={() => {
          setRevokeAllSessionsOpen(false);
          revokeOtherSessions();
        }}
        onCancel={() => setRevokeAllSessionsOpen(false)}
      />
    </>
  );
}
