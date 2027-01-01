import { Link } from 'react-router-dom';
import { Activity, Cpu, Mic, Radio, ShieldCheck } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { AssistantMode } from '../../types';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { Card } from '../common/Card';
import { SegmentedControl } from '../common/SegmentedControl';
import { StatTile } from '../common/StatTile';

const modes: readonly { id: AssistantMode; label: string }[] = [
  { id: 'online', label: 'Online' },
  { id: 'standby', label: 'Standby' },
  { id: 'dnd', label: 'Focus / DND' },
];

export function AssistantStatusHero() {
  const { devices, securityEvents, assistantMode, setAssistantMode, preferences } = useApp();

  const openAlerts = securityEvents.filter((e) => !e.acknowledged && e.severity !== 'info').length;

  const onlineDevices = devices.filter((d) => d.status === 'online');
  const standbyDevices = devices.filter((d) => d.status === 'standby');
  const windowsCount = devices.filter((d) => d.platform === 'windows').length;
  const androidCount = devices.filter((d) => d.platform === 'android').length;

  const avgLatency =
    onlineDevices.length > 0
      ? Math.round(
          onlineDevices.reduce((sum, d) => sum + (d.latencyMs ?? 0), 0) / onlineDevices.length,
        )
      : 0;

  const headline =
    assistantMode === 'online'
      ? 'Neural core synchronized'
      : assistantMode === 'standby'
        ? 'Core resting on standby'
        : 'Do Not Disturb active';

  const description =
    assistantMode === 'online'
      ? `Listening for "${preferences.wakePhrase}" across simulated Windows and Android endpoints.`
      : assistantMode === 'standby'
        ? 'Quick actions remain available. Voice wake relay is paused until resumed.'
        : 'Notifications and mirrored alerts are muted across the mock workspace.';

  return (
    <Card
      glass
      padding="lg"
      className="relative overflow-hidden border-emerald-200/20 bg-gradient-to-br from-[#040c16]/86 via-[#050e0c]/84 to-[#081d14]/82"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-16 size-64 rounded-full bg-gradient-to-br from-sky-500/20 to-emerald-400/18 blur-3xl"
      />

      <div className="relative flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center min-w-0">
          {/* Core Status Ring */}
          <div className="relative flex size-22 shrink-0 items-center justify-center rounded-full border border-blue-400/35 bg-gradient-to-br from-blue-500/18 to-purple-500/20">
            {assistantMode === 'online' && (
              <div
                aria-hidden="true"
                className="animate-core-breathe absolute -inset-1.5 rounded-full border border-emerald-300/35"
              />
            )}
            <div
              aria-hidden="true"
              className={`absolute inset-2 rounded-full border border-dashed ${
                assistantMode === 'online'
                  ? 'border-emerald-300/40 orb-spinner-active'
                  : 'border-purple-300/30'
              }`}
            />
            <div className="flex size-13 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-purple-600 shadow-lg shadow-blue-950/60">
              <Cpu className="size-6 text-white" aria-hidden="true" />
            </div>
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant={
                  assistantMode === 'online'
                    ? 'success'
                    : assistantMode === 'standby'
                      ? 'warning'
                      : 'purple'
                }
              >
                <span className="relative flex size-2 shrink-0" aria-hidden="true">
                  {assistantMode === 'online' && (
                    <span className="animate-status-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  )}
                  <span
                    className={`relative inline-flex size-2 rounded-full ${
                      assistantMode === 'online'
                        ? 'bg-emerald-400'
                        : assistantMode === 'standby'
                          ? 'bg-amber-400'
                          : 'bg-purple-400'
                    }`}
                  />
                </span>
                <span>
                  {assistantMode === 'online'
                    ? 'Active'
                    : assistantMode === 'standby'
                      ? 'Standby'
                      : 'DND'}
                </span>
              </Badge>
              <Badge variant="blue">Simulated Local Mesh</Badge>
            </div>

            <h2 className="mt-2.5 text-xl font-semibold tracking-tight text-slate-50 sm:text-2xl">
              {headline}
            </h2>
            <p className="mt-1 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
              {description}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:items-start xl:items-end shrink-0">
          <SegmentedControl
            ariaLabel="Assistant mode"
            options={modes}
            value={assistantMode}
            onChange={setAssistantMode}
          />

          <div className="flex flex-wrap gap-2.5">
            <Link
              to="/voice"
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium btn-accent-gradient"
            >
              <Mic className="size-4" aria-hidden="true" />
              <span>Launch Voice Assistant</span>
            </Link>
            <Link to="/devices">
              <Button variant="secondary" size="md">
                Manage Devices
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* Telemetry Strip */}
      <dl className="relative mt-6 grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-5 sm:grid-cols-4">
        <StatTile
          variant="inset"
          label="Devices Reachable"
          value={onlineDevices.length + standbyDevices.length}
          suffix={`of ${devices.length}`}
          icon={Radio}
          iconClassName="text-emerald-300"
        />
        <StatTile
          variant="inset"
          label="Avg Mesh Latency"
          value={avgLatency > 0 ? `${avgLatency} ms` : '—'}
          icon={Activity}
          iconClassName="text-blue-300"
        />
        <StatTile
          variant="inset"
          label="Platform Mix"
          value={`${windowsCount}W · ${androidCount}A`}
          suffix="Win / And"
        />
        <StatTile
          variant="inset"
          label="Security Posture"
          value={openAlerts > 0 ? 'Review' : 'Protected'}
          suffix={openAlerts > 0 ? `${openAlerts} alert(s)` : 'Mock'}
          icon={ShieldCheck}
          iconClassName={openAlerts > 0 ? 'text-amber-300' : 'text-purple-300'}
        />
      </dl>
    </Card>
  );
}
