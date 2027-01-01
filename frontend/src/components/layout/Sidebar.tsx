import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Mic,
  MonitorSmartphone,
  PanelLeftClose,
  PanelLeftOpen,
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
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function SidebarContent({
  onNavigate,
  showBrand = true,
  collapsed = false,
  onToggleCollapse,
}: SidebarContentProps) {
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
        <div
          className={`flex items-center border-b border-[var(--border-subtle)]/70 py-4 ${
            collapsed ? 'justify-center px-2' : 'justify-between gap-2 px-4'
          }`}
        >
          <div className={`flex items-center gap-3 min-w-0 ${collapsed ? 'justify-center' : ''}`}>
            <img
              src={synapseMark}
              alt=""
              width={36}
              height={36}
              className="size-9 shrink-0 rounded-xl"
            />
            {!collapsed && (
              <div className="min-w-0">
                <p className="font-display text-base font-semibold leading-tight tracking-tight text-slate-50">
                  Synapse AI
                </p>
                <p className="truncate text-xs text-[var(--text-muted)]">Cross-Device Mesh</p>
              </div>
            )}
          </div>

          {onToggleCollapse && !collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="hidden lg:inline-flex min-h-8 min-w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-[#0e221c] hover:text-white"
            >
              <PanelLeftClose className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {onToggleCollapse && collapsed && (
        <div className="flex justify-center pt-3">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="hidden lg:inline-flex min-h-9 min-w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] text-slate-300 transition-colors hover:border-[var(--border-strong)] hover:bg-[#0e221c] hover:text-white"
          >
            <PanelLeftOpen className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <nav aria-label="Primary" className="flex-1 px-2.5 py-3.5">
        <ul className="space-y-1.5">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                onClick={onNavigate}
                title={collapsed ? label : undefined}
                aria-label={collapsed ? label : undefined}
                className={({ isActive }) =>
                  `group relative flex min-h-11 items-center rounded-xl border text-sm font-medium transition-all duration-150 ${
                    collapsed ? 'justify-center px-2' : 'gap-3 px-3.5 py-2.5'
                  } ${
                    isActive
                      ? 'bg-gradient-to-r from-blue-500/18 via-emerald-500/10 to-purple-500/12 text-white border-emerald-300/30 shadow-sm'
                      : 'text-[var(--text-secondary)] border-transparent hover:border-[var(--border-subtle)] hover:bg-[#0b1c17]/75 hover:text-slate-100'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="nav-active-pill absolute top-2.5 bottom-2.5 left-0 w-1 rounded-r-full"
                      />
                    )}
                    <Icon
                      className={`size-4.5 shrink-0 transition-transform duration-150 ${
                        isActive
                          ? 'text-emerald-300'
                          : 'text-slate-400 group-hover:text-slate-100 group-hover:scale-105'
                      }`}
                      aria-hidden="true"
                    />
                    {!collapsed && (
                      <>
                        <span className="truncate transition-transform duration-150 group-hover:translate-x-0.5">
                          {label}
                        </span>
                        {label === 'Connected Devices' && (
                          <span
                            className="ml-auto rounded-full border border-[var(--border-default)] bg-[#071512] px-2 py-0.5 font-mono text-[11px] text-slate-200 tabular-nums"
                            aria-label={`${onlineCount} reachable of ${devices.length}`}
                          >
                            {onlineCount}/{devices.length}
                          </span>
                        )}
                      </>
                    )}
                    {collapsed && label === 'Connected Devices' && (
                      <span
                        aria-hidden="true"
                        className="absolute top-2 right-2 size-2 rounded-full bg-emerald-400"
                      />
                    )}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className={collapsed ? 'p-2.5' : 'p-3.5'}>
        {collapsed ? (
          <div
            title={`${modeLabel} · ${preferences.displayName}`}
            className="flex flex-col items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[#071310]/82 py-3"
          >
            <span className="relative flex size-2.5">
              {assistantMode === 'online' && (
                <span
                  aria-hidden="true"
                  className="animate-status-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"
                />
              )}
              <span className={`relative inline-flex size-2.5 rounded-full ${modeDot}`} />
            </span>
            <Sparkles className="size-3.5 text-[var(--accent-secondary)]" aria-hidden="true" />
          </div>
        ) : (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[#071310]/82 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="relative flex size-2 shrink-0" aria-hidden="true">
                  {assistantMode === 'online' && (
                    <span className="animate-status-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  )}
                  <span className={`relative inline-flex size-2 rounded-full ${modeDot}`} />
                </span>
                <span className="truncate text-xs font-medium text-slate-100">{modeLabel}</span>
              </div>
              <Sparkles className="size-3.5 shrink-0 text-[var(--accent-secondary)]" aria-hidden="true" />
            </div>
            <p className="mt-1.5 truncate text-xs text-[var(--text-secondary)]">
              {preferences.displayName}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
              Wake:{' '}
              <span className="font-mono text-slate-200">&ldquo;{preferences.wakePhrase}&rdquo;</span>
            </p>
            <p className="mt-2.5 inline-flex items-center rounded-md border border-purple-400/30 bg-purple-500/10 px-2 py-0.5 text-[11px] font-medium text-purple-200">
              Mock Data Mode
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export function Sidebar({ collapsed, onToggleCollapse }: SidebarProps) {
  return (
    <aside
      aria-label="Workspace sidebar"
      className={`hidden lg:flex lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-dvh border-e border-[var(--border-subtle)] bg-[#040908]/76 surface-glass transition-[width] duration-200 ease-out ${
        collapsed ? 'lg:w-[4.75rem]' : 'lg:w-68'
      }`}
    >
      <SidebarContent collapsed={collapsed} onToggleCollapse={onToggleCollapse} />
    </aside>
  );
}
