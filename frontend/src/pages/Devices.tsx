import { useMemo, useState } from 'react';
import { Monitor, Plus, Search, Smartphone, Wifi, WifiOff, X } from 'lucide-react';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { PageHeader } from '../components/common/PageHeader';
import { SegmentedControl } from '../components/common/SegmentedControl';
import { StatTile } from '../components/common/StatTile';
import { DeviceCard } from '../components/dashboard/DeviceCard';
import { DeviceDetailDialog } from '../components/devices/DeviceDetailDrawer';
import { PairDeviceDialog } from '../components/devices/PairDeviceDialog';
import { useApp } from '../context/AppContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import type { Device } from '../types';

type FilterTab = 'all' | 'online' | 'offline' | 'windows' | 'android';

export function Devices() {
  useDocumentTitle('Connected Devices');
  const {
    devices,
    pingDevice,
    sendMockHandoff,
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

  const filterTabs = useMemo(
    () => [
      { id: 'all' as FilterTab, label: 'All', count: counts.total },
      { id: 'online' as FilterTab, label: 'Online', count: counts.online + counts.standby },
      { id: 'offline' as FilterTab, label: 'Offline', count: counts.offline },
      { id: 'windows' as FilterTab, label: 'Windows', count: counts.windows },
      { id: 'android' as FilterTab, label: 'Android', count: counts.android },
    ],
    [counts],
  );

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
        description="View mock Windows desktops, laptops, Android phones, and tablets with live simulated pairing and disconnect controls."
        actions={
          <Button variant="primary" size="md" onClick={() => setPairOpen(true)}>
            <Plus className="size-4" aria-hidden="true" />
            <span>Pair Mock Device</span>
          </Button>
        }
      />

      {/* Summary Metrics */}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile
          label="Online"
          value={counts.online}
          meta={counts.standby > 0 ? `+${counts.standby} standby` : undefined}
          icon={Wifi}
          iconClassName="text-emerald-300"
        />
        <StatTile
          label="Offline"
          value={counts.offline}
          icon={WifiOff}
          iconClassName="text-slate-400"
        />
        <StatTile
          label="Windows"
          value={counts.windows}
          icon={Monitor}
          iconClassName="text-blue-300"
        />
        <StatTile
          label="Android"
          value={counts.android}
          icon={Smartphone}
          iconClassName="text-purple-300"
        />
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
            className="synapse-input pr-9 pl-10"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear device search"
              className="absolute top-1/2 right-2 inline-flex min-h-7 min-w-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-[#102620] hover:text-white"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <SegmentedControl
          ariaLabel="Filter devices"
          options={filterTabs}
          value={filter}
          onChange={setFilter}
        />
      </div>

      <p className="text-xs text-[var(--text-muted)]">
        Showing <span className="font-mono text-slate-200 tabular-nums">{filteredDevices.length}</span>{' '}
        of <span className="font-mono text-slate-200 tabular-nums">{devices.length}</span> devices
      </p>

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
        onHandoff={sendMockHandoff}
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
