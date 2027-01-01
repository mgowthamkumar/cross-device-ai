import { useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell, Menu, Mic, Sparkles } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { NAV_ITEMS } from './Sidebar';

interface TopBarProps {
  menuOpen: boolean;
  onOpenMenu: () => void;
}

export function TopBar({ menuOpen, onOpenMenu }: TopBarProps) {
  const { pathname } = useLocation();
  const { activities, devices, assistantMode } = useApp();
  const popoverRef = useRef<HTMLDivElement>(null);

  const currentNav =
    NAV_ITEMS.find((item) => (item.end ? pathname === item.to : pathname.startsWith(item.to))) ??
    NAV_ITEMS[0];

  const onlineCount = devices.filter((d) => d.status === 'online').length;
  const recentAlerts = activities.slice(0, 4);

  const statusText =
    assistantMode === 'online'
      ? 'Assistant Online'
      : assistantMode === 'standby'
        ? 'Standby Mode'
        : 'Do Not Disturb';

  const statusColor =
    assistantMode === 'online'
      ? 'text-emerald-300 border-emerald-400/35 bg-emerald-500/10'
      : assistantMode === 'standby'
        ? 'text-amber-300 border-amber-400/35 bg-amber-500/10'
        : 'text-purple-300 border-purple-400/35 bg-purple-500/10';

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[#040908]/72 px-4 sm:px-6 lg:px-8 surface-glass">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Open navigation menu"
          aria-expanded={menuOpen}
          aria-controls="mobile-nav-drawer"
          className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-[var(--border-default)] bg-[#081311]/85 text-slate-100 hover:bg-[#11231f] lg:hidden"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-2 min-w-0 text-sm">
          <span className="hidden text-[var(--text-muted)] sm:inline">Synapse AI</span>
          <span className="hidden text-slate-600 sm:inline" aria-hidden="true">
            /
          </span>
          <span className="truncate font-medium text-slate-100">{currentNav.label}</span>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <span
          className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${statusColor}`}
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
          <Sparkles className="size-3.5" aria-hidden="true" />
          <span>{statusText}</span>
          <span className="text-slate-400" aria-hidden="true">
            ·
          </span>
          <span className="font-mono tabular-nums">{onlineCount} online</span>
        </span>

        <button
          type="button"
          {...({ popovertarget: 'recent-alerts-popover' } as Record<string, string>)}
          aria-label="View recent activity alerts"
          className="relative inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-[var(--border-default)] bg-[#081311]/85 text-slate-200 hover:bg-[#11231f] hover:text-white"
        >
          <Bell className="size-4.5" aria-hidden="true" />
          <span
            className="absolute top-2 right-2 size-2 rounded-full bg-[var(--accent-primary)]"
            aria-hidden="true"
          />
        </button>

        <div
          ref={popoverRef}
          id="recent-alerts-popover"
          {...({ popover: 'auto' } as Record<string, string>)}
          className="m-auto mr-4 mt-18 w-[min(22rem,calc(100dvw-2rem))] rounded-2xl border border-[var(--border-default)] bg-[#07110f]/95 p-4 text-slate-100 shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
            <p className="font-display text-sm font-semibold">Recent Mesh Alerts</p>
            <span className="rounded-full border border-purple-400/30 bg-purple-500/12 px-2 py-0.5 text-[11px] font-medium text-purple-200">
              Mock
            </span>
          </div>
          <ul className="mt-3 space-y-2.5">
            {recentAlerts.map((item) => (
              <li
                key={item.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[#0b1815] p-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-xs font-medium text-slate-100">{item.title}</p>
                  <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums shrink-0">
                    {item.timestamp}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{item.sourceDevice}</p>
              </li>
            ))}
          </ul>
        </div>

        <Link
          to="/voice"
          className="inline-flex min-h-10 items-center gap-2 rounded-xl px-3.5 text-xs font-medium btn-accent-gradient sm:text-sm"
        >
          <Mic className="size-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Voice</span>
        </Link>
      </div>
    </header>
  );
}
