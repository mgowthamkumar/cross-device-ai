import {
  BatteryCharging,
  BatteryMedium,
  Laptop,
  Monitor,
  Plug,
  Radio,
  ShieldCheck,
  Smartphone,
  Tablet,
} from 'lucide-react';
import type { Device, DeviceCapability } from '../../types';
import { Badge } from '../common/Badge';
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

interface DeviceCardProps {
  device: Device;
  onPing: (id: string) => void;
  onInspect?: (device: Device) => void;
  onToggleStatus?: (id: string) => void;
  compact?: boolean;
}

export function DeviceCard({
  device,
  onPing,
  onInspect,
  onToggleStatus,
  compact = false,
}: DeviceCardProps) {
  const Icon = getDeviceIcon(device.formFactor);
  const isWindows = device.platform === 'windows';

  return (
    <Card
      interactive
      padding={compact ? 'sm' : 'md'}
      className="flex h-full flex-col justify-between gap-4"
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`flex size-10 shrink-0 items-center justify-center rounded-xl border ${
                isWindows
                  ? 'border-blue-400/30 bg-blue-500/12 text-blue-300'
                  : 'border-purple-400/30 bg-purple-500/12 text-purple-300'
              }`}
            >
              <Icon className="size-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold text-slate-50">{device.name}</h3>
              <p className="truncate text-xs text-[var(--text-muted)]">{device.osVersion}</p>
            </div>
          </div>

          <StatusIndicator status={device.status} />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Badge variant={isWindows ? 'blue' : 'purple'}>
            {isWindows ? 'Windows' : 'Android'}
          </Badge>
          {device.trusted && (
            <Badge variant="neutral">
              <ShieldCheck className="size-3 text-emerald-300" aria-hidden="true" />
              <span>Trusted</span>
            </Badge>
          )}
        </div>

        <dl className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/80 p-2.5 text-xs">
          <div>
            <dt className="text-[var(--text-muted)]">Power</dt>
            <dd className="mt-0.5 flex items-center gap-1 font-mono text-slate-100 tabular-nums">
              {device.batteryPercent === null ? (
                <>
                  <Plug className="size-3 text-blue-300 shrink-0" aria-hidden="true" />
                  <span>AC</span>
                </>
              ) : device.isCharging ? (
                <>
                  <BatteryCharging className="size-3 text-emerald-300 shrink-0" aria-hidden="true" />
                  <span>{device.batteryPercent}%</span>
                </>
              ) : (
                <>
                  <BatteryMedium className="size-3 text-slate-300 shrink-0" aria-hidden="true" />
                  <span>{device.batteryPercent}%</span>
                </>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--text-muted)]">Latency</dt>
            <dd className="mt-0.5 font-mono text-slate-100 tabular-nums">
              {device.latencyMs !== null ? `${device.latencyMs} ms` : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--text-muted)]">Seen</dt>
            <dd className="mt-0.5 truncate text-slate-100">{device.lastSeen}</dd>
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

      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--border-subtle)]">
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
            onClick={() => onToggleStatus(device.id)}
            aria-label={`Mark ${device.name} ${device.status === 'offline' ? 'online' : 'offline'}`}
          >
            {device.status === 'offline' ? 'Go Online' : 'Go Offline'}
          </Button>
        )}

        {onInspect && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onInspect(device)}
            aria-label={`Inspect ${device.name}`}
          >
            Inspect
          </Button>
        )}
      </div>
    </Card>
  );
}
