import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Mic,
  MonitorSmartphone,
  Settings,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import synapseMark from '../../assets/synapse-mark.svg';
import { useApp } from '../../context/AppContext';

export const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/voice', label: 'Voice Assistant', icon: Mic, end: false },
  { to: '/devices', label: 'Connected Devices', icon: MonitorSmartphone, end: false },
  { to: '/security', label: 'Security', icon: ShieldCheck, end: false },
  { to: '/settings', label: 'Settings', icon: Settings, end: false },
] as const;

interface SidebarContentProps {
  onNavigate?: () => void;
  showBrand?: boolean;
}

export function SidebarContent({ onNavigate, showBrand = true }: SidebarContentProps) {
  const { devices, assistantMode, preferences } = useApp();
  const onlineCount = devices.filter((d) => d.status !== 'offline').length;

  const modeLabel =
    assistantMode === 'online'
      ? 'Core Active'
      : assistantMode === 'standby'
        ? 'Standby'
        : 'Do Not Disturb';

  const modeDot =
    assistantMode === 'online'
      ? 'bg-emerald-400'
      : assistantMode === 'standby'
        ? 'bg-amber-400'
        : 'bg-purple-400';

  return (
    <div className="flex h-full flex-col">
      {showBrand && (
        <div className="flex items-center gap-3 px-5 py-5">
          <img
            src={synapseMark}
            alt=""
            width={36}
            height={36}
            className="size-9 shrink-0 rounded-xl"
          />
          <div className="min-w-0">
            <p className="font-display text-base font-semibold leading-tight tracking-tight text-slate-50">
              Synapse AI
            </p>
            <p className="truncate text-xs text-[var(--text-muted)]">Cross-Device Mesh</p>
          </div>
        </div>
      )}

      <nav aria-label="Primary" className="flex-1 px-3 py-3">
        <ul className="space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `group relative flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors duration-150 ${
                    isActive
                      ? 'bg-gradient-to-r from-blue-500/16 to-purple-500/12 text-white border border-blue-400/30'
                      : 'text-[var(--text-secondary)] border border-transparent hover:bg-slate-800/60 hover:text-slate-100'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={`size-4.5 shrink-0 transition-colors ${
                        isActive ? 'text-[var(--accent-primary)]' : 'text-slate-400 group-hover:text-slate-200'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{label}</span>
                    {label === 'Connected Devices' && (
                      <span
                        className="ml-auto rounded-full bg-slate-800/90 px-2 py-0.5 font-mono text-[11px] text-slate-200 tabular-nums border border-slate-700/80"
                        aria-label={`${onlineCount} reachable of ${devices.length}`}
                      >
                        {onlineCount}/{devices.length}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="p-3.5">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[#071310]/82 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className={`size-2 shrink-0 rounded-full ${modeDot}`} aria-hidden="true" />
              <span className="truncate text-xs font-medium text-slate-100">{modeLabel}</span>
            </div>
            <Sparkles className="size-3.5 shrink-0 text-[var(--accent-secondary)]" aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
            Wake phrase: <span className="font-mono text-slate-200">&ldquo;{preferences.wakePhrase}&rdquo;</span>
          </p>
          <p className="mt-2 inline-flex items-center rounded-md border border-purple-400/30 bg-purple-500/10 px-2 py-0.5 text-[11px] font-medium text-purple-200">
            Mock Data Mode
          </p>
        </div>
      </div>
    </div>
  );
}

export function Sidebar() {
  return (
    <aside
      aria-label="Workspace sidebar"
      className="hidden lg:flex lg:w-68 lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-dvh border-e border-[var(--border-subtle)] bg-[#040908]/76 surface-glass"
    >
      <SidebarContent />
    </aside>
  );
}
