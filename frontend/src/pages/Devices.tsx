import { useMemo, useState } from 'react';
import { Monitor, Plus, Search, Smartphone, Wifi, WifiOff } from 'lucide-react';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { PageHeader } from '../components/common/PageHeader';
import { DeviceCard } from '../components/dashboard/DeviceCard';
import { DeviceDetailDialog } from '../components/devices/DeviceDetailDrawer';
import { PairDeviceDialog } from '../components/devices/PairDeviceDialog';
import { useApp } from '../context/AppContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import type { Device } from '../types';

type FilterTab = 'all' | 'online' | 'offline' | 'windows' | 'android';

const filterTabs: { id: FilterTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'online', label: 'Online' },
  { id: 'offline', label: 'Offline' },
  { id: 'windows', label: 'Windows' },
  { id: 'android', label: 'Android' },
];

export function Devices() {
  useDocumentTitle('Connected Devices');
  const {
    devices,
    pingDevice,
    toggleDeviceStatus,
    toggleDeviceTrust,
    pairMockDevice,
    removeDevice,
  } = useApp();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterTab>('all');
  const [pairOpen, setPairOpen] = useState(false);
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<Device | null>(null);

  const inspectedDevice = useMemo(
    () => devices.find((d) => d.id === inspectedId) ?? null,
    [devices, inspectedId],
  );

  const counts = useMemo(() => {
    const online = devices.filter((d) => d.status === 'online').length;
    const standby = devices.filter((d) => d.status === 'standby').length;
    const offline = devices.filter((d) => d.status === 'offline').length;
    const windows = devices.filter((d) => d.platform === 'windows').length;
    const android = devices.filter((d) => d.platform === 'android').length;
    return { total: devices.length, online, standby, offline, windows, android };
  }, [devices]);

  const filteredDevices = useMemo(() => {
    const term = query.trim().toLowerCase();
    return devices.filter((device) => {
      const matchesFilter =
        filter === 'all'
          ? true
          : filter === 'online'
            ? device.status === 'online' || device.status === 'standby'
            : filter === 'offline'
              ? device.status === 'offline'
              : device.platform === filter;

      if (!matchesFilter) return false;
      if (!term) return true;
      return (
        device.name.toLowerCase().includes(term) ||
        device.model.toLowerCase().includes(term) ||
        device.osVersion.toLowerCase().includes(term)
      );
    });
  }, [devices, filter, query]);

  return (
    <>
      <PageHeader
        eyebrow="Device Mesh"
        title="Connected Devices"
        description="View mock Windows desktops, laptops, Android phones, and tablets with live simulated status toggling."
        actions={
          <Button variant="primary" size="md" onClick={() => setPairOpen(true)}>
            <Plus className="size-4" aria-hidden="true" />
            <span>Pair Mock Device</span>
          </Button>
        }
      />

      {/* Summary Metrics */}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card padding="sm">
          <dt className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <Wifi className="size-3.5 text-emerald-300" aria-hidden="true" />
            <span>Online</span>
          </dt>
          <dd className="mt-1 font-mono text-2xl font-semibold text-slate-50 tabular-nums">
            {counts.online}
            <span className="ml-1.5 text-xs font-sans font-normal text-amber-300">
              +{counts.standby} standby
            </span>
          </dd>
        </Card>

        <Card padding="sm">
          <dt className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <WifiOff className="size-3.5 text-slate-400" aria-hidden="true" />
            <span>Offline</span>
          </dt>
          <dd className="mt-1 font-mono text-2xl font-semibold text-slate-50 tabular-nums">
            {counts.offline}
          </dd>
        </Card>

        <Card padding="sm">
          <dt className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <Monitor className="size-3.5 text-blue-300" aria-hidden="true" />
            <span>Windows</span>
          </dt>
          <dd className="mt-1 font-mono text-2xl font-semibold text-slate-50 tabular-nums">
            {counts.windows}
          </dd>
        </Card>

        <Card padding="sm">
          <dt className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <Smartphone className="size-3.5 text-purple-300" aria-hidden="true" />
            <span>Android</span>
          </dt>
          <dd className="mt-1 font-mono text-2xl font-semibold text-slate-50 tabular-nums">
            {counts.android}
          </dd>
        </Card>
      </dl>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative flex-1 max-w-md">
          <label htmlFor="device-search" className="visually-hidden">
            Search devices by name, model, or operating system
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            id="device-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name, model, or OS…"
            className="min-h-10 w-full rounded-xl border border-[var(--border-default)] bg-[#071310]/86 pr-3.5 pl-10 text-sm text-slate-100 placeholder:text-[var(--text-muted)]"
          />
        </div>

        <div
          role="group"
          aria-label="Filter devices"
          className="flex flex-wrap gap-1 rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/84 p-1"
        >
          {filterTabs.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(tab.id)}
                className={`min-h-8 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-gradient-to-r from-blue-600/90 to-purple-600/90 text-white'
                    : 'text-[var(--text-secondary)] hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Devices Grid */}
      {filteredDevices.length === 0 ? (
        <Card padding="lg" className="text-center">
          <p className="text-base font-medium text-slate-100">No devices match your filter</p>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Try clearing your search query or pair a new mock device.
          </p>
          <div className="mt-4 flex justify-center gap-2.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setQuery('');
                setFilter('all');
              }}
            >
              Reset Filters
            </Button>
            <Button variant="primary" size="sm" onClick={() => setPairOpen(true)}>
              Pair Mock Device
            </Button>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredDevices.map((device) => (
            <DeviceCard
              key={device.id}
              device={device}
              onPing={pingDevice}
              onToggleStatus={toggleDeviceStatus}
              onInspect={(item) => setInspectedId(item.id)}
            />
          ))}
        </div>
      )}

      <PairDeviceDialog
        open={pairOpen}
        onClose={() => setPairOpen(false)}
        onPair={pairMockDevice}
      />

      <DeviceDetailDialog
        device={inspectedDevice}
        onClose={() => setInspectedId(null)}
        onPing={pingDevice}
        onToggleTrust={toggleDeviceTrust}
        onToggleStatus={toggleDeviceStatus}
        onRequestRemove={(device) => setRemoveTarget(device)}
      />

      <ConfirmDialog
        open={removeTarget !== null}
        title={removeTarget ? `Remove ${removeTarget.name}?` : 'Remove device?'}
        description="This deletes the simulated device entry from your local mock workspace."
        confirmLabel="Remove Device"
        destructive
        onConfirm={() => {
          if (removeTarget) removeDevice(removeTarget.id);
          setRemoveTarget(null);
        }}
        onCancel={() => setRemoveTarget(null)}
      />
    </>
  );
}
