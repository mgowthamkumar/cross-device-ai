import {
  AlertTriangle,
  Laptop,
  Monitor,
  Power,
  Radio,
  Smartphone,
  Tablet,
  WifiOff,
} from 'lucide-react';
import type { Device } from '../../types';
import { Badge } from '../common/Badge';
import { BatteryLevel } from '../common/BatteryLevel';
import { Button } from '../common/Button';
import { Card } from '../common/Card';
import { StatusIndicator } from '../common/StatusIndicator';

interface DeviceSelectorProps {
  devices: Device[];
  selectedTargetId: string;
  onSelectTarget: (targetId: string) => void;
  onReconnectDevice: (deviceId: string) => void;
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

export function DeviceSelector({
  devices,
  selectedTargetId,
  onSelectTarget,
  onReconnectDevice,
}: DeviceSelectorProps) {
  const selectedDevice =
    selectedTargetId !== 'all' ? devices.find((d) => d.id === selectedTargetId) : undefined;
  const onlineDevices = devices.filter((d) => d.status === 'online');
  const reachableDevices = devices.filter((d) => d.status !== 'offline');
  const firstOnline = onlineDevices[0] ?? reachableDevices[0];

  const isUnavailable =
    (selectedDevice && selectedDevice.status === 'offline') ||
    (selectedTargetId === 'all' && reachableDevices.length === 0);

  const isStandby = selectedDevice?.status === 'standby';
  const SelectedIcon = selectedDevice ? getDeviceIcon(selectedDevice.formFactor) : Radio;

  return (
    <Card glass padding="md" className="space-y-3.5">
      <div>
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="target-device-select"
            className="text-xs font-medium text-[var(--text-secondary)]"
          >
            Connected target device
          </label>
          <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
            {onlineDevices.length}/{devices.length} online
          </span>
        </div>
        <select
          id="target-device-select"
          value={selectedTargetId}
          onChange={(event) => onSelectTarget(event.target.value)}
          className="synapse-input mt-1.5"
        >
          <option value="all">
            All Online Devices (Mesh Auto-Route · {reachableDevices.length} reachable)
          </option>
          {devices.map((device) => (
            <option key={device.id} value={device.id}>
              {device.name} — {device.platform === 'windows' ? 'Windows' : 'Android'} ({device.status})
            </option>
          ))}
        </select>
      </div>

      {/* Selected Device Summary */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/80 p-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className={`flex size-9 shrink-0 items-center justify-center rounded-xl border ${
                !selectedDevice
                  ? 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300'
                  : selectedDevice.platform === 'windows'
                    ? 'border-blue-400/35 bg-blue-500/12 text-blue-300'
                    : 'border-purple-400/35 bg-purple-500/12 text-purple-300'
              }`}
              aria-hidden="true"
            >
              <SelectedIcon className="size-4.5" />
            </div>

            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-50">
                {selectedDevice ? selectedDevice.name : 'All Online Devices'}
              </p>
              <p className="truncate text-xs text-[var(--text-muted)]">
                {selectedDevice
                  ? selectedDevice.osVersion
                  : `${onlineDevices.length} online · ${devices.length - reachableDevices.length} offline`}
              </p>
            </div>
          </div>

          {selectedDevice ? (
            <StatusIndicator status={selectedDevice.status} compact />
          ) : (
            <Badge variant={reachableDevices.length > 0 ? 'success' : 'danger'}>
              {reachableDevices.length > 0 ? 'Auto-Route' : 'Offline'}
            </Badge>
          )}
        </div>

        {selectedDevice && (
          <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-xs">
            <div>
              <dt className="text-[11px] text-[var(--text-muted)]">Latency</dt>
              <dd className="mt-0.5 font-mono text-slate-100 tabular-nums">
                {selectedDevice.latencyMs !== null ? `${selectedDevice.latencyMs} ms` : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-[var(--text-muted)]">Power</dt>
              <dd className="mt-0.5">
                <BatteryLevel
                  percent={selectedDevice.batteryPercent}
                  isCharging={selectedDevice.isCharging}
                />
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-[var(--text-muted)]">Seen</dt>
              <dd className="mt-0.5 truncate text-slate-100" title={selectedDevice.lastSeen}>
                {selectedDevice.lastSeen}
              </dd>
            </div>
          </dl>
        )}
      </div>

      {/* Offline Warning Banner */}
      {isUnavailable && (
        <div
          role="alert"
          className="space-y-2.5 rounded-xl border border-rose-400/40 bg-rose-500/10 p-3 text-xs text-rose-100"
        >
          <div className="flex items-start gap-2">
            <WifiOff className="mt-0.5 size-4 shrink-0 text-rose-300" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-semibold text-rose-200">
                {selectedDevice
                  ? `${selectedDevice.name} is offline`
                  : 'All connected devices are offline'}
              </p>
              <p className="mt-0.5 leading-relaxed text-rose-100/90">
                {selectedDevice
                  ? `Last seen ${selectedDevice.lastSeen}. Commands directed here will simulate an unavailable error until reconnected.`
                  : 'Bring a mock device online to route simulated voice commands.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {selectedDevice && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onReconnectDevice(selectedDevice.id)}
              >
                <Power className="size-3.5 text-emerald-300" aria-hidden="true" />
                <span>Simulate Reconnect</span>
              </Button>
            )}
            {firstOnline && firstOnline.id !== selectedDevice?.id && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onSelectTarget(firstOnline.id)}
                className="text-rose-100 hover:bg-rose-500/20"
              >
                Switch to {firstOnline.name}
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Standby Notice */}
      {isStandby && selectedDevice && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 p-2.5 text-xs text-amber-100"
        >
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-300" aria-hidden="true" />
          <p className="leading-relaxed">
            <span className="font-medium text-amber-200">{selectedDevice.name}</span> is on standby.
            Commands will queue a simulated wake-on-mesh signal.
          </p>
        </div>
      )}
    </Card>
  );
}
