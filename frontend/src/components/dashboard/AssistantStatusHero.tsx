import { Link } from 'react-router-dom';
import { Activity, Cpu, Mic, Radio, ShieldCheck } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { AssistantMode } from '../../types';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { Card } from '../common/Card';

const modes: { id: AssistantMode; label: string }[] = [
  { id: 'online', label: 'Online' },
  { id: 'standby', label: 'Standby' },
  { id: 'dnd', label: 'Focus / DND' },
];

export function AssistantStatusHero() {
  const { devices, assistantMode, setAssistantMode, preferences } = useApp();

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
            <div
              aria-hidden="true"
              className="absolute inset-2 rounded-full border border-purple-300/30 border-dashed"
            />
            <div className="flex size-13 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-purple-600 shadow-lg shadow-blue-950/60">
              <Cpu className="size-6 text-white" aria-hidden="true" />
            </div>
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={assistantMode === 'online' ? 'success' : assistantMode === 'standby' ? 'warning' : 'purple'}>
                <Radio className="size-3" aria-hidden="true" />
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
          <div
            role="group"
            aria-label="Assistant mode"
            className="inline-flex flex-wrap rounded-xl border border-[var(--border-default)] bg-[#040c0b]/85 p-1 gap-1"
          >
            {modes.map((mode) => {
              const active = assistantMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setAssistantMode(mode.id)}
                  className={`min-h-8 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white'
                      : 'text-[var(--text-secondary)] hover:bg-slate-800/80 hover:text-white'
                  }`}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>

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
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/78 px-3.5 py-2.5">
          <dt className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <Radio className="size-3.5 text-emerald-300" aria-hidden="true" />
            <span>Devices Reachable</span>
          </dt>
          <dd className="mt-1 font-mono text-lg font-semibold text-slate-50 tabular-nums">
            {onlineDevices.length + standbyDevices.length}{' '}
            <span className="text-xs font-normal text-[var(--text-muted)]">of {devices.length}</span>
          </dd>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/78 px-3.5 py-2.5">
          <dt className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <Activity className="size-3.5 text-blue-300" aria-hidden="true" />
            <span>Avg Mesh Latency</span>
          </dt>
          <dd className="mt-1 font-mono text-lg font-semibold text-slate-50 tabular-nums">
            {avgLatency > 0 ? `${avgLatency} ms` : '—'}
          </dd>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/78 px-3.5 py-2.5">
          <dt className="text-xs text-[var(--text-muted)]">Platform Mix</dt>
          <dd className="mt-1 font-mono text-lg font-semibold text-slate-50 tabular-nums">
            {windowsCount} <span className="text-xs font-sans font-normal text-[var(--text-muted)]">Win</span>
            <span className="mx-1.5 text-slate-600">·</span>
            {androidCount} <span className="text-xs font-sans font-normal text-[var(--text-muted)]">And</span>
          </dd>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/78 px-3.5 py-2.5">
          <dt className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <ShieldCheck className="size-3.5 text-purple-300" aria-hidden="true" />
            <span>Session Posture</span>
          </dt>
          <dd className="mt-1 text-sm font-semibold text-slate-100">Trusted (Mock)</dd>
        </div>
      </dl>
    </Card>
  );
}
