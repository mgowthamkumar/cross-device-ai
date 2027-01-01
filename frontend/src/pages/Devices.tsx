import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Monitor,
  Plus,
  Search,
  ShieldCheck,
  Smartphone,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { InfoBanner } from '../components/common/InfoBanner';
import { PageHeader } from '../components/common/PageHeader';
import { SegmentedControl } from '../components/common/SegmentedControl';
import { StatTile } from '../components/common/StatTile';
import { DeviceCard } from '../components/dashboard/DeviceCard';
import { DeviceInspectorPanel } from '../components/devices/DeviceInspectorPanel';
import { PairDeviceDialog } from '../components/devices/PairDeviceDialog';
import { useApp } from '../context/AppContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import type { Device } from '../types';

type FilterTab =
  | 'all'
  | 'online'
  | 'standby'
  | 'offline'
  | 'windows'
  | 'android'
  | 'unauthorised';

export function Devices() {
  useDocumentTitle('Connected Devices');
  const {
    devices,
    pingDevice,
    syncDevice,
    renameDevice,
    sendMockHandoff,
    toggleDeviceStatus,
    toggleDevicePermission,
    setAllDevicePermissions,
    verifyDevice,
    revokeDeviceAccess,
    authoriseDevice,
    pairMockDevice,
    removeDevice,
    notify,
  } = useApp();

  const [searchParams] = useSearchParams();
  const requestedDeviceId = searchParams.get('device');

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterTab>('all');
  const [pairOpen, setPairOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    if (requestedDeviceId && devices.some((d) => d.id === requestedDeviceId)) {
      return requestedDeviceId;
    }
    return devices[0]?.id ?? null;
  });
  const [removeTarget, setRemoveTarget] = useState<Device | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<Device | null>(null);
  const inspectorRef = useRef<HTMLDivElement>(null);

  // Sync selection if navigated from Dashboard with ?device=<id>
  useEffect(() => {
    if (requestedDeviceId && devices.some((d) => d.id === requestedDeviceId)) {
      setSelectedId(requestedDeviceId);
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.setTimeout(() => {
        inspectorRef.current?.scrollIntoView({
          behavior: prefersReduced ? 'auto' : 'smooth',
          block: 'start',
        });
      }, 100);
    }
  }, [devices, requestedDeviceId]);

  // Keep a valid selected device whenever devices are added/removed
  useEffect(() => {
    if (selectedId && devices.some((d) => d.id === selectedId)) return;
    setSelectedId(devices[0]?.id ?? null);
  }, [devices, selectedId]);

  const selectedDevice = useMemo(
    () => devices.find((d) => d.id === selectedId) ?? null,
    [devices, selectedId],
  );

  const counts = useMemo(() => {
    const online = devices.filter((d) => d.status === 'online').length;
    const standby = devices.filter((d) => d.status === 'standby').length;
    const offline = devices.filter((d) => d.status === 'offline').length;
    const windows = devices.filter((d) => d.platform === 'windows').length;
    const android = devices.filter((d) => d.platform === 'android').length;
    const authorised = devices.filter((d) => d.authorizationStatus === 'authorised').length;
    const unauthorised = devices.length - authorised;
    return {
      total: devices.length,
      online,
      standby,
      offline,
      windows,
      android,
      authorised,
      unauthorised,
    };
  }, [devices]);

  const filterTabs = useMemo(
    () => [
      { id: 'all' as FilterTab, label: 'All', count: counts.total },
      { id: 'online' as FilterTab, label: 'Online', count: counts.online },
      { id: 'standby' as FilterTab, label: 'Standby', count: counts.standby },
      { id: 'offline' as FilterTab, label: 'Offline', count: counts.offline },
      { id: 'windows' as FilterTab, label: 'Windows', count: counts.windows },
      { id: 'android' as FilterTab, label: 'Android', count: counts.android },
      { id: 'unauthorised' as FilterTab, label: 'Unauthorised', count: counts.unauthorised },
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
            ? device.status === 'online'
            : filter === 'standby'
              ? device.status === 'standby'
              : filter === 'offline'
                ? device.status === 'offline'
                : filter === 'unauthorised'
                  ? device.authorizationStatus !== 'authorised'
                  : device.platform === filter;

      if (!matchesFilter) return false;
      if (!term) return true;
      return (
        device.name.toLowerCase().includes(term) ||
        device.model.toLowerCase().includes(term) ||
        device.osVersion.toLowerCase().includes(term) ||
        device.deviceCode.toLowerCase().includes(term)
      );
    });
  }, [devices, filter, query]);

  const handleSelectDevice = (device: Device, scrollToInspector = false) => {
    setSelectedId(device.id);
    if (scrollToInspector) {
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      inspectorRef.current?.scrollIntoView({
        behavior: prefersReduced ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Device Mesh"
        title="Connected Devices"
        description="Register, monitor, authorise, and manage mock Windows laptops and Android smartphones from one unified console."
        actions={
          <Button variant="primary" size="md" onClick={() => setPairOpen(true)}>
            <Plus className="size-4" aria-hidden="true" />
            <span>Add New Device</span>
          </Button>
        }
      />

      <InfoBanner tone="blue">
        All device discovery, pairing codes, permissions, heartbeats, and verification states are
        simulated locally with mock data. No real Windows or Android connections are established.
      </InfoBanner>

      {/* Summary Metrics */}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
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
          iconClassName={counts.offline > 0 ? 'text-rose-300' : 'text-slate-400'}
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
        <StatTile
          label="Authorised"
          value={`${counts.authorised}/${counts.total}`}
          icon={ShieldCheck}
          iconClassName="text-emerald-300"
        />
      </dl>

      {/* Global Offline Warning Banner */}
      {counts.offline > 0 && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-100 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-300" aria-hidden="true" />
            <p className="leading-relaxed">
              <strong className="text-amber-200">
                {counts.offline} {counts.offline === 1 ? 'device is' : 'devices are'} offline.
              </strong>{' '}
              Select an offline endpoint below to inspect its last heartbeat or simulate reconnection.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setFilter('offline')}
            className="shrink-0"
          >
            View Offline
          </Button>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="relative max-w-md flex-1">
          <label htmlFor="device-search" className="visually-hidden">
            Search devices by name, model, operating system, or device ID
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
            placeholder="Search name, model, OS, or ID…"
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
          size="sm"
        />
      </div>

      <p className="text-xs text-[var(--text-muted)]">
        Showing{' '}
        <span className="font-mono text-slate-200 tabular-nums">{filteredDevices.length}</span> of{' '}
        <span className="font-mono text-slate-200 tabular-nums">{devices.length}</span> registered
        devices
      </p>

      {/* Registered Devices Grid */}
      {filteredDevices.length === 0 ? (
        <Card padding="lg" className="text-center">
          <p className="text-base font-medium text-slate-100">No devices match your filter</p>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Try clearing your search query or pair a new simulated device.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2.5">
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
              Add New Device
            </Button>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredDevices.map((device) => (
            <DeviceCard
              key={device.id}
              device={device}
              selected={selectedId === device.id}
              onPing={pingDevice}
              onToggleStatus={toggleDeviceStatus}
              onSelect={(item) => handleSelectDevice(item, true)}
            />
          ))}
        </div>
      )}

      {/* Selected Device Management Inspector */}
      <section
        ref={inspectorRef}
        aria-label="Selected device details and management"
        className="scroll-mt-20 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-slate-50">Device Inspector &amp; Controls</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Inspect details, manage 6 mock permissions, monitor connectivity, and control access
            </p>
          </div>
        </div>

        {selectedDevice ? (
          <DeviceInspectorPanel
            devices={devices}
            device={selectedDevice}
            onSelectDevice={(id) => setSelectedId(id)}
            onRename={renameDevice}
            onPing={pingDevice}
            onSync={syncDevice}
            onToggleStatus={toggleDeviceStatus}
            onHandoff={sendMockHandoff}
            onTogglePermission={toggleDevicePermission}
            onSetAllPermissions={setAllDevicePermissions}
            onVerify={verifyDevice}
            onAuthorise={authoriseDevice}
            onRequestRevoke={(device) => setRevokeTarget(device)}
            onRequestRemove={(device) => setRemoveTarget(device)}
            onCopySuccess={(label) =>
              notify({
                title: label,
                variant: 'info',
                kind: 'system',
              })
            }
          />
        ) : (
          <Card padding="lg" className="text-center">
            <p className="text-base font-medium text-slate-100">No devices registered</p>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Pair a mock Windows laptop or Android smartphone to start managing it here.
            </p>
            <div className="mt-4">
              <Button variant="primary" size="sm" onClick={() => setPairOpen(true)}>
                <Plus className="size-4" aria-hidden="true" />
                <span>Add New Device</span>
              </Button>
            </div>
          </Card>
        )}
      </section>

      <PairDeviceDialog
        open={pairOpen}
        onClose={() => setPairOpen(false)}
        onPair={pairMockDevice}
        onPairedSelect={(deviceId) => {
          setSelectedId(deviceId);
          setFilter('all');
          setQuery('');
          window.setTimeout(() => {
            const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            inspectorRef.current?.scrollIntoView({
              behavior: prefersReduced ? 'auto' : 'smooth',
              block: 'start',
            });
          }, 100);
        }}
      />

      <ConfirmDialog
        open={removeTarget !== null}
        title={removeTarget ? `Remove ${removeTarget.name}?` : 'Remove device?'}
        description="This permanently removes the simulated device and its mock history from your local workspace."
        confirmLabel="Remove Device"
        destructive
        onConfirm={() => {
          if (removeTarget) removeDevice(removeTarget.id);
          setRemoveTarget(null);
        }}
        onCancel={() => setRemoveTarget(null)}
      />

      <ConfirmDialog
        open={revokeTarget !== null}
        title={revokeTarget ? `Revoke access for ${revokeTarget.name}?` : 'Revoke device access?'}
        description="Disconnects this mock device, marks it unauthorised, and blocks all 6 simulated permissions until access is restored."
        confirmLabel="Revoke Access"
        destructive
        onConfirm={() => {
          if (revokeTarget) revokeDeviceAccess(revokeTarget.id);
          setRevokeTarget(null);
        }}
        onCancel={() => setRevokeTarget(null)}
      />
    </>
  );
}
