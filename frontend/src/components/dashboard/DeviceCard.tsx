import {
  Laptop,
  Monitor,
  Power,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Tablet,
} from 'lucide-react';
import type { Device, DeviceCapability } from '../../types';
import { Badge } from '../common/Badge';
import { BatteryLevel } from '../common/BatteryLevel';
import { Button } from '../common/Button';
import { Card } from '../common/Card';
import { StatusIndicator } from '../common/StatusIndicator';

const capabilityLabels: Record<DeviceCapability, string> = {
  voice: 'Voice',
  clipboard: 'Clipboard',
  files: 'Files',
  media: 'Media',
  notifications: 'Alerts',
  lock: 'Lock',
};

const formFactorLabels: Record<Device['formFactor'], string> = {
  desktop: 'Desktop',
  laptop: 'Laptop',
  phone: 'Phone',
  tablet: 'Tablet',
};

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

function getLatencyQuality(ms: number | null): { label: string; color: string } {
  if (ms === null) return { label: 'Unreachable', color: 'text-[var(--text-muted)]' };
  if (ms <= 20) return { label: 'Excellent', color: 'text-emerald-300' };
  if (ms <= 35) return { label: 'Good', color: 'text-blue-300' };
  return { label: 'Fair', color: 'text-amber-300' };
}

interface DeviceCardProps {
  device: Device;
  onPing: (id: string) => void;
  onInspect?: (device: Device) => void;
  onSelect?: (device: Device) => void;
  onToggleStatus?: (id: string) => void;
  selected?: boolean;
  compact?: boolean;
}

export function DeviceCard({
  device,
  onPing,
  onInspect,
  onSelect,
  onToggleStatus,
  selected = false,
  compact = false,
}: DeviceCardProps) {
  const Icon = getDeviceIcon(device.formFactor);
  const isWindows = device.platform === 'windows';
  const quality = getLatencyQuality(device.latencyMs);
  const isAuthorised = device.authorizationStatus === 'authorised';
  const isRevoked = device.verificationStatus === 'revoked';

  const handleCardSelect = () => {
    if (onSelect) {
      onSelect(device);
    } else if (onInspect) {
      onInspect(device);
    }
  };

  return (
    <Card
      interactive
      padding={compact ? 'sm' : 'md'}
      className={`card-lift flex h-full flex-col justify-between gap-4 transition-all ${
        selected
          ? 'border-emerald-300/60 bg-[#0a1d18]/92 shadow-md shadow-emerald-950/50 ring-1 ring-emerald-300/25'
          : ''
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={`relative flex size-10 shrink-0 items-center justify-center rounded-xl border ${
                isWindows
                  ? 'border-blue-400/30 bg-blue-500/12 text-blue-300'
                  : 'border-purple-400/30 bg-purple-500/12 text-purple-300'
              }`}
            >
              <Icon className="size-5" aria-hidden="true" />
              <span
                aria-hidden="true"
                className={`absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-[#060d0c] ${
                  device.status === 'online'
                    ? 'bg-emerald-400'
                    : device.status === 'standby'
                      ? 'bg-amber-400'
                      : 'bg-slate-500'
                }`}
              />
            </div>
            <div className="min-w-0">
              {onSelect ? (
                <button
                  type="button"
                  onClick={handleCardSelect}
                  aria-pressed={selected}
                  className="block max-w-full truncate text-left text-sm font-semibold text-slate-50 transition-colors hover:text-emerald-200 focus-visible:outline-none"
                >
                  {device.name}
                </button>
              ) : (
                <h3 className="truncate text-sm font-semibold text-slate-50">{device.name}</h3>
              )}
              <p className="truncate text-xs text-[var(--text-muted)]">{device.osVersion}</p>
            </div>
          </div>

          <StatusIndicator status={device.status} />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Badge variant={isWindows ? 'blue' : 'purple'}>
            {isWindows ? 'Windows' : 'Android'} · {formFactorLabels[device.formFactor]}
          </Badge>
          {isAuthorised ? (
            <Badge variant="neutral">
              <ShieldCheck className="size-3 text-emerald-300" aria-hidden="true" />
              <span>{device.verificationStatus === 'verified' ? 'Authorised' : 'Pending'}</span>
            </Badge>
          ) : (
            <Badge variant={isRevoked ? 'danger' : 'warning'}>
              <ShieldAlert className="size-3" aria-hidden="true" />
              <span>{isRevoked ? 'Revoked' : 'Unauthorised'}</span>
            </Badge>
          )}
          {selected && <Badge variant="success">Selected</Badge>}
        </div>

        <dl className="mt-4 grid grid-cols-3 gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/80 p-2.5 text-xs">
          <div>
            <dt className="text-[var(--text-muted)]">Power</dt>
            <dd className="mt-0.5">
              <BatteryLevel
                percent={device.batteryPercent}
                isCharging={device.isCharging}
                showBar={!compact && device.batteryPercent !== null}
              />
            </dd>
          </div>
          <div>
            <dt className="text-[var(--text-muted)]">Latency</dt>
            <dd className="mt-0.5 font-mono text-slate-100 tabular-nums">
              {device.latencyMs !== null ? `${device.latencyMs} ms` : '—'}
              <span className={`block font-sans text-[10px] ${quality.color}`}>
                {quality.label}
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-[var(--text-muted)]">Last Seen</dt>
            <dd className="mt-0.5 truncate text-slate-100" title={device.lastSeen}>
              {device.lastSeen}
            </dd>
          </div>
        </dl>

        {!compact && (
          <div className="mt-3.5 flex flex-wrap gap-1.5" aria-label="Capabilities">
            {device.capabilities.map((cap) => (
              <span
                key={cap}
                className="rounded-md border border-[var(--border-subtle)] bg-[#0c1a16] px-2 py-0.5 text-[11px] font-medium text-slate-300"
              >
                {capabilityLabels[cap]}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onPing(device.id)}
          aria-label={`Ping ${device.name}`}
          className="flex-1"
        >
          <Radio className="size-3.5" aria-hidden="true" />
          <span>Ping</span>
        </Button>

        {onToggleStatus && (
          <Button
            variant="ghost"
            size="sm"
            disabled={device.status === 'offline' && isRevoked}
            title={
              device.status === 'offline' && isRevoked
                ? 'Restore device access before reconnecting'
                : undefined
            }
            onClick={() => onToggleStatus(device.id)}
            aria-label={`${device.status === 'offline' ? 'Reconnect' : 'Disconnect'} ${device.name}`}
          >
            <Power className="size-3.5" aria-hidden="true" />
            <span>{device.status === 'offline' ? 'Reconnect' : 'Disconnect'}</span>
          </Button>
        )}

        {(onSelect || onInspect) && (
          <Button
            variant={selected ? 'primary' : 'ghost'}
            size="sm"
            onClick={handleCardSelect}
            aria-label={`${selected ? 'Viewing' : 'Manage'} ${device.name}`}
          >
            {selected ? 'Managing' : 'Details'}
          </Button>
        )}
      </div>
    </Card>
  );
}
