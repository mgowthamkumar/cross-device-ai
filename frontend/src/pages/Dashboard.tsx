import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Clock3,
  MessageSquare,
  Mic,
  MonitorSmartphone,
  Settings as SettingsIcon,
  ShieldAlert,
  ShieldCheck,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { Badge } from '../components/common/Badge';
import { Card } from '../components/common/Card';
import { PageHeader } from '../components/common/PageHeader';
import { StatTile } from '../components/common/StatTile';
import { AssistantStatusHero } from '../components/dashboard/AssistantStatusHero';
import { DeviceCard } from '../components/dashboard/DeviceCard';
import { QuickActionsPanel } from '../components/dashboard/QuickActionsPanel';
import { RecentActivityFeed } from '../components/dashboard/RecentActivityFeed';
import { useApp } from '../context/AppContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const QUICK_NAV = [
  {
    to: '/voice',
    label: 'Open Voice Assistant',
    description: 'Run simulated voice or text commands',
    Icon: Mic,
    accent: 'border-blue-400/35 bg-blue-500/12 text-blue-300',
  },
  {
    to: '/devices',
    label: 'View Connected Devices',
    description: 'Pair, monitor, and manage endpoints',
    Icon: MonitorSmartphone,
    accent: 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300',
  },
  {
    to: '/security',
    label: 'Manage Security',
    description: 'Users, roles, MFA, and sessions',
    Icon: ShieldCheck,
    accent: 'border-purple-400/35 bg-purple-500/12 text-purple-300',
  },
  {
    to: '/settings',
    label: 'View Settings',
    description: 'Profile, voice, device, and privacy',
    Icon: SettingsIcon,
    accent: 'border-cyan-400/35 bg-sky-500/12 text-sky-300',
  },
] as const;

export function Dashboard() {
  useDocumentTitle('Dashboard');
  const navigate = useNavigate();
  const { devices, users, securityEvents, conversation, pingDevice } = useApp();

  const onlineCount = devices.filter((d) => d.status === 'online').length;
  const standbyCount = devices.filter((d) => d.status === 'standby').length;
  const offlineCount = devices.filter((d) => d.status === 'offline').length;
  const activeUsersCount = users.filter((u) => u.status === 'active').length;
  const unackAlerts = securityEvents.filter((e) => !e.acknowledged && e.severity !== 'info').length;

  const featuredDevices = devices.slice(0, 4);

  const recentVoiceCommands = conversation
    .filter((msg) => msg.role === 'user')
    .slice(-4)
    .reverse();

  const recentConnectionEvents = devices
    .flatMap((device) =>
      device.connectionHistory.map((ev) => ({
        ...ev,
        deviceId: device.id,
        deviceName: device.name,
        platform: device.platform,
      })),
    )
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, 5);

  return (
    <>
      <PageHeader
        eyebrow="Command Center"
        title="Dashboard"
        description="Unified control centre synced with mock Windows & Android devices, authorised users, voice commands, and security events."
      />

      <AssistantStatusHero />

      {/* Live Control Centre Metrics */}
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatTile
          label="Total Devices"
          value={devices.length}
          icon={MonitorSmartphone}
          iconClassName="text-blue-300"
        />
        <StatTile
          label="Online"
          value={onlineCount}
          icon={Wifi}
          iconClassName="text-emerald-300"
        />
        <StatTile
          label="Standby"
          value={standbyCount}
          icon={Clock3}
          iconClassName="text-amber-300"
        />
        <StatTile
          label="Offline"
          value={offlineCount}
          icon={WifiOff}
          iconClassName={offlineCount > 0 ? 'text-rose-300' : 'text-slate-400'}
        />
        <StatTile
          label="Authorised Users"
          value={activeUsersCount}
          suffix={`of ${users.length}`}
          icon={Users}
          iconClassName="text-purple-300"
        />
        <StatTile
          label="Security Status"
          value={unackAlerts > 0 ? 'Review' : 'Protected'}
          meta={unackAlerts > 0 ? `${unackAlerts} alert` : undefined}
          icon={unackAlerts > 0 ? ShieldAlert : ShieldCheck}
          iconClassName={unackAlerts > 0 ? 'text-amber-300' : 'text-emerald-300'}
        />
      </dl>

      {/* Core Navigation Quick Actions */}
      <section aria-labelledby="quick-nav-heading" className="space-y-3">
        <h2 id="quick-nav-heading" className="text-lg font-semibold text-slate-50">
          Workspace Shortcuts
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {QUICK_NAV.map(({ to, label, description, Icon, accent }) => (
            <Link
              key={to}
              to={to}
              className="group flex items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[#060f0d]/82 p-4 transition-all duration-150 hover:border-[var(--border-strong)] hover:bg-[#0b1c17]"
            >
              <div
                className={`flex size-10 shrink-0 items-center justify-center rounded-xl border ${accent}`}
                aria-hidden="true"
              >
                <Icon className="size-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-50 group-hover:text-white">
                  {label}
                </p>
                <p className="truncate text-xs text-[var(--text-muted)]">{description}</p>
              </div>
              <ArrowRight
                className="size-4 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-300"
                aria-hidden="true"
              />
            </Link>
          ))}
        </div>
      </section>

      {/* Interactive Device Overview */}
      <section aria-labelledby="connected-devices-heading" className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="connected-devices-heading" className="text-lg font-semibold text-slate-50">
              Connected Devices
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Showing {featuredDevices.length} of {devices.length} mock endpoints · select any device to inspect
            </p>
          </div>
          <Link
            to="/devices"
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--accent-primary)] transition-colors hover:bg-blue-500/10"
          >
            <span>View all devices</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {featuredDevices.map((device) => (
            <DeviceCard
              key={device.id}
              device={device}
              onPing={pingDevice}
              onInspect={(item) => navigate(`/devices?device=${encodeURIComponent(item.id)}`)}
              compact
            />
          ))}
        </div>
      </section>

      {/* Recent Voice Commands & Device Connection Events */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card padding="md" className="space-y-3.5">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
            <div className="flex items-center gap-2">
              <MessageSquare className="size-4.5 text-[var(--accent-primary)]" aria-hidden="true" />
              <div>
                <h2 className="text-base font-semibold text-slate-50">Recent Voice Commands</h2>
                <p className="text-xs text-[var(--text-muted)]">Synced live from Voice Assistant</p>
              </div>
            </div>
            <Link
              to="/voice"
              className="text-xs font-medium text-[var(--accent-primary)] hover:underline"
            >
              Open console
            </Link>
          </div>

          {recentVoiceCommands.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border-subtle)] py-6 text-center text-xs text-[var(--text-muted)]">
              No voice commands yet. Launch Voice Assistant to run a simulated prompt.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {recentVoiceCommands.map((msg) => (
                <li
                  key={msg.id}
                  className="flex items-start justify-between gap-3 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-100">&ldquo;{msg.text}&rdquo;</p>
                    {msg.category && (
                      <p className="mt-0.5 capitalize text-[11px] text-[var(--text-muted)]">
                        Category: {msg.category}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                    {msg.timestamp}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card padding="md" className="space-y-3.5">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
            <div className="flex items-center gap-2">
              <Activity className="size-4.5 text-[var(--accent-secondary)]" aria-hidden="true" />
              <div>
                <h2 className="text-base font-semibold text-slate-50">Device Connection Events</h2>
                <p className="text-xs text-[var(--text-muted)]">Latest simulated mesh heartbeats &amp; status changes</p>
              </div>
            </div>
            <Link
              to="/devices"
              className="text-xs font-medium text-[var(--accent-primary)] hover:underline"
            >
              Monitor all
            </Link>
          </div>

          {recentConnectionEvents.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border-subtle)] py-6 text-center text-xs text-[var(--text-muted)]">
              No connection events recorded yet.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {recentConnectionEvents.map((ev) => (
                <li
                  key={`${ev.deviceId}-${ev.id}`}
                  className="flex items-center justify-between gap-3 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/devices?device=${encodeURIComponent(ev.deviceId)}`}
                      className="font-medium text-slate-100 hover:text-emerald-200"
                    >
                      {ev.deviceName}
                    </Link>
                    <p className="truncate text-[11px] text-[var(--text-muted)]">{ev.detail}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge
                      variant={
                        ev.event === 'disconnected' || ev.event === 'revoked'
                          ? 'danger'
                          : ev.event === 'warning' || ev.event === 'standby'
                            ? 'warning'
                            : 'success'
                      }
                    >
                      {ev.event}
                    </Badge>
                    <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                      {ev.timestamp}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Quick Mesh Actions & Recent Activity Feed */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-5">
          <QuickActionsPanel />
        </div>
        <div className="xl:col-span-7">
          <RecentActivityFeed />
        </div>
      </div>
    </>
  );
}
