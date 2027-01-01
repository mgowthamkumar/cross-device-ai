import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Clock3,
  Copy,
  FileUp,
  KeyRound,
  Laptop,
  Lock,
  Monitor,
  Pencil,
  Power,
  Radio,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Tablet,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { DEVICE_PERMISSION_DEFINITIONS } from '../../data/mockData';
import type { ConnectionHistoryEvent, Device, DevicePermissionKey } from '../../types';
import { Badge } from '../common/Badge';
import { BatteryLevel } from '../common/BatteryLevel';
import { Button } from '../common/Button';
import { Card } from '../common/Card';
import { InfoBanner } from '../common/InfoBanner';
import { StatusIndicator } from '../common/StatusIndicator';
import { ToggleSwitch } from '../common/ToggleSwitch';

export type InspectorTab = 'overview' | 'permissions' | 'monitoring' | 'security';

interface DeviceInspectorPanelProps {
  devices: Device[];
  device: Device;
  onSelectDevice: (deviceId: string) => void;
  onRename: (deviceId: string, nextName: string) => void;
  onPing: (deviceId: string) => void;
  onSync: (deviceId: string) => void;
  onToggleStatus: (deviceId: string) => void;
  onHandoff: (deviceId: string, payloadType: 'clipboard' | 'file') => void;
  onTogglePermission: (deviceId: string, key: DevicePermissionKey) => void;
  onSetAllPermissions: (deviceId: string, enabled: boolean) => void;
  onVerify: (deviceId: string) => void;
  onAuthorise: (deviceId: string) => void;
  onRequestRevoke: (device: Device) => void;
  onRequestRemove: (device: Device) => void;
  onCopySuccess?: (label: string) => void;
}

function getDeviceIcon(formFactor: Device['formFactor']) {
  switch (formFactor) {
    case 'desktop':
      return Monitor;
    case 'laptop':
      return Laptop;
    case 'tablet':
      return Tablet;
    default:
      return Smartphone;
  }
}

function getConnectionQuality(device: Device): {
  label: string;
  bars: number;
  textClass: string;
  barClass: string;
} {
  if (device.status === 'offline' || device.latencyMs === null) {
    return { label: 'Offline', bars: 0, textClass: 'text-rose-300', barClass: 'bg-rose-400' };
  }
  if (device.latencyMs <= 20) {
    return { label: 'Excellent', bars: 4, textClass: 'text-emerald-300', barClass: 'bg-emerald-400' };
  }
  if (device.latencyMs <= 35) {
    return { label: 'Good', bars: 3, textClass: 'text-blue-300', barClass: 'bg-blue-400' };
  }
  if (device.latencyMs <= 60) {
    return { label: 'Fair', bars: 2, textClass: 'text-amber-300', barClass: 'bg-amber-400' };
  }
  return { label: 'Weak', bars: 1, textClass: 'text-rose-300', barClass: 'bg-rose-400' };
}

const HISTORY_EVENT_META: Record<
  ConnectionHistoryEvent['event'],
  { label: string; Icon: typeof Wifi; badge: 'success' | 'blue' | 'warning' | 'danger' | 'neutral' | 'purple' }
> = {
  connected: { label: 'Connected', Icon: Wifi, badge: 'success' },
  reconnected: { label: 'Reconnected', Icon: RefreshCw, badge: 'success' },
  disconnected: { label: 'Disconnected', Icon: WifiOff, badge: 'danger' },
  standby: { label: 'Standby', Icon: Clock3, badge: 'warning' },
  heartbeat: { label: 'Heartbeat', Icon: Activity, badge: 'blue' },
  synced: { label: 'Synced', Icon: CheckCircle2, badge: 'purple' },
  warning: { label: 'Warning', Icon: AlertTriangle, badge: 'warning' },
  revoked: { label: 'Revoked', Icon: Ban, badge: 'danger' },
  authorised: { label: 'Authorised', Icon: ShieldCheck, badge: 'success' },
};

export function DeviceInspectorPanel({
  devices,
  device,
  onSelectDevice,
  onRename,
  onPing,
  onSync,
  onToggleStatus,
  onHandoff,
  onTogglePermission,
  onSetAllPermissions,
  onVerify,
  onAuthorise,
  onRequestRevoke,
  onRequestRemove,
  onCopySuccess,
}: DeviceInspectorPanelProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('overview');
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState(device.name);
  const [renameError, setRenameError] = useState('');
  const [copiedId, setCopiedId] = useState(false);

  // Sync rename editor when switching selected devices
  useEffect(() => {
    setIsRenaming(false);
    setRenameDraft(device.name);
    setRenameError('');
    setCopiedId(false);
  }, [device.id, device.name]);

  const Icon = getDeviceIcon(device.formFactor);
  const isWindows = device.platform === 'windows';
  const isAuthorised = device.authorizationStatus === 'authorised';
  const isRevoked = device.verificationStatus === 'revoked';
  const quality = getConnectionQuality(device);

  const enabledPermissionsCount = DEVICE_PERMISSION_DEFINITIONS.filter(
    (def) => device.devicePermissions[def.key],
  ).length;

  const handleRenameSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = renameDraft.trim();
    if (!trimmed) {
      setRenameError('Device name cannot be empty.');
      return;
    }
    onRename(device.id, trimmed);
    setIsRenaming(false);
    setRenameError('');
  };

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(device.deviceCode);
      setCopiedId(true);
      onCopySuccess?.(`Copied ${device.deviceCode}`);
      window.setTimeout(() => setCopiedId(false), 1500);
    } catch {
      onCopySuccess?.('Clipboard unavailable in this preview');
    }
  };

  const tabs: { id: InspectorTab; label: string; meta: string }[] = [
    { id: 'overview', label: 'Details', meta: device.platform === 'windows' ? 'Win' : 'And' },
    {
      id: 'permissions',
      label: 'Permissions',
      meta: `${enabledPermissionsCount}/${DEVICE_PERMISSION_DEFINITIONS.length}`,
    },
    {
      id: 'monitoring',
      label: 'Monitoring',
      meta: device.latencyMs !== null ? `${device.latencyMs}ms` : 'Off',
    },
    {
      id: 'security',
      label: 'Security',
      meta: isAuthorised ? (device.verificationStatus === 'verified' ? 'Verified' : 'Pending') : 'Blocked',
    },
  ];

  return (
    <Card
      glass
      padding="none"
      className="overflow-hidden border-emerald-200/20"
      aria-label={`Managing device ${device.name}`}
    >
      {/* Quick Device Switcher Bar */}
      <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] bg-[#040b09]/75 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="shrink-0 text-xs font-medium text-[var(--text-muted)]">
            Active device:
          </span>
          <div className="hidden flex-wrap gap-1.5 sm:flex" role="group" aria-label="Switch active device">
            {devices.map((item) => {
              const active = item.id === device.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelectDevice(item.id)}
                  className={`inline-flex min-h-7 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-emerald-300/55 bg-emerald-500/15 text-emerald-100'
                      : 'border-[var(--border-subtle)] bg-[#06120f]/80 text-[var(--text-secondary)] hover:border-[var(--border-default)] hover:text-white'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`size-1.5 rounded-full ${
                      item.status === 'online'
                        ? 'bg-emerald-400'
                        : item.status === 'standby'
                          ? 'bg-amber-400'
                          : 'bg-slate-500'
                    }`}
                  />
                  <span className="max-w-32 truncate">{item.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        <label className="sr-only" htmlFor="inspector-device-select">
          Switch selected device
        </label>
        <select
          id="inspector-device-select"
          value={device.id}
          onChange={(event) => onSelectDevice(event.target.value)}
          className="synapse-input min-h-9 w-full sm:hidden"
        >
          {devices.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name} ({item.status})
            </option>
          ))}
        </select>
      </div>

      {/* Header + Inline Rename + Actions */}
      <div className="space-y-4 border-b border-[var(--border-subtle)] p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <div
              className={`relative flex size-12 shrink-0 items-center justify-center rounded-2xl border ${
                isWindows
                  ? 'border-blue-400/35 bg-blue-500/12 text-blue-300'
                  : 'border-purple-400/35 bg-purple-500/12 text-purple-300'
              }`}
              aria-hidden="true"
            >
              <Icon className="size-6" />
              <span
                className={`absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-[#060d0c] ${
                  device.status === 'online'
                    ? 'bg-emerald-400'
                    : device.status === 'standby'
                      ? 'bg-amber-400'
                      : 'bg-slate-500'
                }`}
              />
            </div>

            <div className="min-w-0 flex-1">
              {isRenaming ? (
                <form onSubmit={handleRenameSubmit} className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <label htmlFor="rename-device-input" className="visually-hidden">
                      New device name
                    </label>
                    <input
                      id="rename-device-input"
                      type="text"
                      value={renameDraft}
                      onChange={(event) => {
                        setRenameDraft(event.target.value);
                        if (renameError) setRenameError('');
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') {
                          setIsRenaming(false);
                          setRenameDraft(device.name);
                          setRenameError('');
                        }
                      }}
                      autoFocus
                      className={`synapse-input min-h-9 w-full max-w-xs ${
                        renameError ? 'border-rose-400/60' : ''
                      }`}
                    />
                    <Button type="submit" variant="primary" size="sm">
                      <Check className="size-3.5" aria-hidden="true" />
                      <span>Save</span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setIsRenaming(false);
                        setRenameDraft(device.name);
                        setRenameError('');
                      }}
                    >
                      <X className="size-3.5" aria-hidden="true" />
                      <span>Cancel</span>
                    </Button>
                  </div>
                  {renameError && (
                    <p className="text-xs text-rose-300" role="alert">
                      {renameError}
                    </p>
                  )}
                </form>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold text-slate-50 sm:text-xl">
                    {device.name}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setIsRenaming(true)}
                    aria-label={`Rename ${device.name}`}
                    className="inline-flex min-h-7 items-center gap-1 rounded-lg border border-transparent px-2 py-1 text-xs font-medium text-[var(--text-muted)] transition-colors hover:border-[var(--border-subtle)] hover:bg-[#0e221c] hover:text-white"
                  >
                    <Pencil className="size-3" aria-hidden="true" />
                    <span>Rename</span>
                  </button>
                </div>
              )}

              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {device.osVersion} · {device.model}
              </p>

              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <StatusIndicator status={device.status} />
                <Badge variant={isWindows ? 'blue' : 'purple'}>
                  {isWindows ? 'Windows' : 'Android'} · {device.formFactor}
                </Badge>
                <Badge variant={isAuthorised ? 'success' : isRevoked ? 'danger' : 'warning'}>
                  {isAuthorised ? (
                    <>
                      <ShieldCheck className="size-3" aria-hidden="true" />
                      <span>Authorised</span>
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="size-3" aria-hidden="true" />
                      <span>{isRevoked ? 'Access Revoked' : 'Unauthorised'}</span>
                    </>
                  )}
                </Badge>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onToggleStatus(device.id)}
              disabled={device.status === 'offline' && isRevoked}
              title={
                device.status === 'offline' && isRevoked
                  ? 'Restore device access before reconnecting'
                  : undefined
              }
            >
              <Power className="size-3.5" aria-hidden="true" />
              <span>{device.status === 'offline' ? 'Reconnect' : 'Disconnect'}</span>
            </Button>
            <Button variant="primary" size="sm" onClick={() => onPing(device.id)}>
              <Radio className="size-3.5" aria-hidden="true" />
              <span>Ping</span>
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => onRequestRemove(device)}
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              <span>Remove</span>
            </Button>
          </div>
        </div>

        {/* Offline / Revoked Warning */}
        {device.status === 'offline' && (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-xl border border-rose-400/35 bg-rose-500/10 p-3 text-xs text-rose-100 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2.5">
              <WifiOff className="mt-0.5 size-4 shrink-0 text-rose-300" aria-hidden="true" />
              <div>
                <p className="font-semibold text-rose-200">
                  {isRevoked
                    ? `${device.name} access has been revoked`
                    : `${device.name} is currently offline`}
                </p>
                <p className="mt-0.5 text-rose-100/90">
                  {isRevoked
                    ? 'Restore authorisation in the Security tab before reconnecting this device.'
                    : `Last heartbeat: ${device.lastHeartbeat}. Reconnect to resume simulated mesh sync.`}
                </p>
              </div>
            </div>
            {isRevoked ? (
              <Button variant="secondary" size="sm" onClick={() => setActiveTab('security')}>
                Open Security
              </Button>
            ) : (
              <Button variant="secondary" size="sm" onClick={() => onToggleStatus(device.id)}>
                <Power className="size-3.5 text-emerald-300" aria-hidden="true" />
                <span>Reconnect Device</span>
              </Button>
            )}
          </div>
        )}

        {/* Section Tabs */}
        <div
          role="tablist"
          aria-label="Device management sections"
          className="flex flex-wrap gap-1 rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/85 p-1"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex min-h-9 flex-1 items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:flex-initial ${
                  active
                    ? 'bg-gradient-to-r from-[var(--accent-primary-solid)] to-[var(--accent-secondary-solid)] text-white shadow-sm'
                    : 'text-[var(--text-secondary)] hover:bg-[#0c1e19] hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                    active ? 'bg-white/18 text-white' : 'bg-[#081512] text-[var(--text-muted)]'
                  }`}
                >
                  {tab.meta}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content */}
      <div role="tabpanel" aria-label={`${activeTab} details for ${device.name}`} className="p-4 sm:p-5">
        {activeTab === 'overview' && (
          <div className="space-y-5">
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/85 p-3.5 text-xs">
                <dt className="text-[var(--text-muted)]">Device Name</dt>
                <dd className="mt-1 font-semibold text-slate-100">{device.name}</dd>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/85 p-3.5 text-xs">
                <dt className="text-[var(--text-muted)]">Operating System</dt>
                <dd className="mt-1 font-medium text-slate-100">{device.osVersion}</dd>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/85 p-3.5 text-xs">
                <dt className="text-[var(--text-muted)]">Connection Status</dt>
                <dd className="mt-1.5">
                  <StatusIndicator status={device.status} />
                </dd>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/85 p-3.5 text-xs">
                <dt className="text-[var(--text-muted)]">Battery / Power</dt>
                <dd className="mt-1.5">
                  <BatteryLevel
                    percent={device.batteryPercent}
                    isCharging={device.isCharging}
                    showBar={device.batteryPercent !== null}
                  />
                </dd>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/85 p-3.5 text-xs">
                <dt className="text-[var(--text-muted)]">Network Status</dt>
                <dd className="mt-1 font-medium text-slate-100">{device.networkStatus}</dd>
                <span className="mt-0.5 block font-mono text-[11px] text-[var(--text-muted)]">
                  {device.localAddress}
                </span>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/85 p-3.5 text-xs">
                <dt className="text-[var(--text-muted)]">Last Synchronisation</dt>
                <dd className="mt-1 font-medium text-slate-100">{device.lastSynced}</dd>
                <span className="mt-0.5 block text-[11px] text-[var(--text-muted)]">
                  Agent {device.agentVersion}
                </span>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/85 p-3.5 text-xs sm:col-span-2">
                <dt className="text-[var(--text-muted)]">Mock Device Identifier</dt>
                <dd className="mt-1 flex flex-wrap items-center justify-between gap-2">
                  <code className="font-mono text-sm font-medium text-emerald-200">
                    {device.deviceCode}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyId()}
                    aria-label="Copy mock device identifier"
                    className="inline-flex min-h-7 items-center gap-1 rounded-lg border border-[var(--border-default)] bg-[#071512] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-[#102620]"
                  >
                    {copiedId ? (
                      <>
                        <Check className="size-3 text-emerald-300" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="size-3" aria-hidden="true" />
                        <span>Copy ID</span>
                      </>
                    )}
                  </button>
                </dd>
              </div>
            </dl>

            {/* Available Permissions Summary */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[#071310]/82 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">Available Permissions</h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    {enabledPermissionsCount} of {DEVICE_PERMISSION_DEFINITIONS.length} mock
                    permissions enabled on this device
                  </p>
                </div>
                <Button variant="secondary" size="sm" onClick={() => setActiveTab('permissions')}>
                  Manage Permissions
                </Button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {DEVICE_PERMISSION_DEFINITIONS.map((def) => {
                  const allowed = device.devicePermissions[def.key];
                  return (
                    <Badge key={def.key} variant={allowed ? 'success' : 'neutral'}>
                      {allowed ? (
                        <CheckCircle2 className="size-3" aria-hidden="true" />
                      ) : (
                        <Ban className="size-3" aria-hidden="true" />
                      )}
                      <span>{def.label}</span>
                    </Badge>
                  );
                })}
              </div>
            </div>

            {/* Simulated Handoff Quick Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[#050e0c]/75 p-4">
              <div>
                <p className="text-xs font-semibold text-slate-100">Simulated Handoff Actions</p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Preview cross-device transfer without touching system files or clipboard
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onHandoff(device.id, 'clipboard')}
                >
                  <ClipboardCopy className="size-3.5" aria-hidden="true" />
                  <span>Send Mock Clipboard</span>
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onHandoff(device.id, 'file')}
                >
                  <FileUp className="size-3.5" aria-hidden="true" />
                  <span>Send Sample File</span>
                </Button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'permissions' && (
          <div className="space-y-4">
            <InfoBanner tone="purple">
              <strong>Mock settings only:</strong> These switches represent planned per-device
              Synapse capabilities and do not grant actual Windows or Android OS permissions.
            </InfoBanner>

            {!isAuthorised && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-xs text-amber-100"
              >
                <Lock className="mt-0.5 size-4 shrink-0 text-amber-300" aria-hidden="true" />
                <p>
                  This device is currently <strong>{isRevoked ? 'revoked' : 'unauthorised'}</strong>.
                  Restore access in the Security tab before enabling remote permissions.
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-[var(--text-secondary)]">
                <span className="font-mono text-emerald-300 tabular-nums">
                  {enabledPermissionsCount}/{DEVICE_PERMISSION_DEFINITIONS.length}
                </span>{' '}
                mock permissions allowed
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!isAuthorised}
                  onClick={() => onSetAllPermissions(device.id, true)}
                >
                  Allow All
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={!isAuthorised}
                  onClick={() => onSetAllPermissions(device.id, false)}
                >
                  Block All
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {DEVICE_PERMISSION_DEFINITIONS.map((def) => {
                const enabled = device.devicePermissions[def.key];
                return (
                  <div
                    key={def.key}
                    className={`rounded-xl border p-3.5 transition-colors ${
                      enabled
                        ? 'border-emerald-300/30 bg-[#071813]/85'
                        : 'border-dashed border-slate-500/35 bg-[#050c0b]/70'
                    }`}
                  >
                    <ToggleSwitch
                      label={def.label}
                      description={def.description}
                      checked={enabled}
                      disabled={!isAuthorised}
                      onChange={() => onTogglePermission(device.id, def.key)}
                    />
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <Badge variant={enabled ? 'success' : 'neutral'}>
                        {enabled ? (
                          <>
                            <CheckCircle2 className="size-3" aria-hidden="true" />
                            <span>Allowed (Mock)</span>
                          </>
                        ) : (
                          <>
                            <Ban className="size-3" aria-hidden="true" />
                            <span>Blocked</span>
                          </>
                        )}
                      </Badge>
                      {def.riskLevel === 'elevated' && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300">
                          <ShieldAlert className="size-3" aria-hidden="true" />
                          <span>Elevated</span>
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'monitoring' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/85 p-3.5">
                <p className="text-xs text-[var(--text-muted)]">Connection Quality</p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className={`text-sm font-semibold ${quality.textClass}`}>
                    {quality.label}
                  </span>
                  <div className="flex items-end gap-1" aria-hidden="true">
                    {[1, 2, 3, 4].map((bar) => (
                      <span
                        key={bar}
                        style={{ height: `${6 + bar * 4}px` }}
                        className={`w-1.5 rounded-sm transition-colors ${
                          bar <= quality.bars ? quality.barClass : 'bg-slate-700/70'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/85 p-3.5">
                <p className="text-xs text-[var(--text-muted)]">Latency</p>
                <p className="mt-1.5 font-mono text-lg font-semibold text-slate-50 tabular-nums">
                  {device.latencyMs !== null ? `${device.latencyMs} ms` : '—'}
                </p>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/85 p-3.5">
                <p className="text-xs text-[var(--text-muted)]">Last Heartbeat</p>
                <p className="mt-1.5 text-sm font-semibold text-slate-100">
                  {device.lastHeartbeat}
                </p>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/85 p-3.5">
                <p className="text-xs text-[var(--text-muted)]">Last Synchronisation</p>
                <p className="mt-1.5 text-sm font-semibold text-slate-100">{device.lastSynced}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[#071310]/80 p-3.5">
              <div className="text-xs">
                <p className="font-medium text-slate-100">Network: {device.networkStatus}</p>
                <p className="mt-0.5 text-[var(--text-muted)]">
                  Simulated telemetry · Local IP <span className="font-mono">{device.localAddress}</span>
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={() => onSync(device.id)}>
                  <RefreshCw className="size-3.5" aria-hidden="true" />
                  <span>Sync Now (Mock)</span>
                </Button>
                <Button variant="primary" size="sm" onClick={() => onPing(device.id)}>
                  <Radio className="size-3.5" aria-hidden="true" />
                  <span>Send Ping</span>
                </Button>
              </div>
            </div>

            {/* Connection History */}
            <div>
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-100">Connection History</h3>
                <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                  {device.connectionHistory.length} events
                </span>
              </div>

              {device.connectionHistory.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[var(--border-subtle)] py-6 text-center text-xs text-[var(--text-muted)]">
                  No simulated connection events recorded yet.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/85">
                  {device.connectionHistory.map((item) => {
                    const meta = HISTORY_EVENT_META[item.event];
                    const EventIcon = meta.Icon;
                    return (
                      <li
                        key={item.id}
                        className="flex flex-col gap-2 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-start gap-2.5">
                          <EventIcon
                            className="mt-0.5 size-4 shrink-0 text-[var(--accent-primary)]"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="font-medium text-slate-100">{item.detail}</p>
                            <p className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                              {item.timestamp}
                              {item.latencyMs !== undefined && item.latencyMs !== null
                                ? ` · ${item.latencyMs} ms`
                                : ''}
                            </p>
                          </div>
                        </div>
                        <Badge variant={meta.badge}>{meta.label}</Badge>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}

        {activeTab === 'security' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/85 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[var(--text-muted)]">Authorisation State</span>
                  <Badge variant={isAuthorised ? 'success' : 'danger'}>
                    {isAuthorised ? 'Authorised' : 'Unauthorised'}
                  </Badge>
                </div>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  {isAuthorised
                    ? `${device.name} is authorised to join the local mock mesh and use enabled permissions.`
                    : `${device.name} is blocked from simulated mesh actions until re-authorised by the owner.`}
                </p>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/85 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[var(--text-muted)]">Verification Status</span>
                  <Badge
                    variant={
                      device.verificationStatus === 'verified'
                        ? 'success'
                        : device.verificationStatus === 'pending'
                          ? 'warning'
                          : 'danger'
                    }
                  >
                    {device.verificationStatus === 'verified'
                      ? 'Verified'
                      : device.verificationStatus === 'pending'
                        ? 'Pending Verification'
                        : device.verificationStatus === 'revoked'
                          ? 'Revoked'
                          : 'Unverified'}
                  </Badge>
                </div>
                <p className="font-mono text-[11px] break-all text-slate-200">
                  {device.keyFingerprint}
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Mock key fingerprint preview · no real certificate store connected
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-3 rounded-xl border border-[var(--border-subtle)] bg-[#071310]/82 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <KeyRound
                  className="mt-0.5 size-4.5 shrink-0 text-[var(--accent-secondary)]"
                  aria-hidden="true"
                />
                <div className="text-xs">
                  <p className="font-semibold text-slate-100">Access &amp; Verification Controls</p>
                  <p className="mt-0.5 text-[var(--text-muted)]">
                    Revoking access or removing a device requires confirmation.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {device.verificationStatus !== 'verified' && isAuthorised && (
                  <Button variant="primary" size="sm" onClick={() => onVerify(device.id)}>
                    <ShieldCheck className="size-3.5" aria-hidden="true" />
                    <span>Verify Device</span>
                  </Button>
                )}

                {!isAuthorised ? (
                  <Button variant="primary" size="sm" onClick={() => onAuthorise(device.id)}>
                    <ShieldCheck className="size-3.5" aria-hidden="true" />
                    <span>Restore Access</span>
                  </Button>
                ) : (
                  <Button variant="danger" size="sm" onClick={() => onRequestRevoke(device)}>
                    <Ban className="size-3.5" aria-hidden="true" />
                    <span>Revoke Access</span>
                  </Button>
                )}

                <Button variant="secondary" size="sm" onClick={() => onRequestRemove(device)}>
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  <span>Remove Device</span>
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
