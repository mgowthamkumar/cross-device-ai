import { Link, useLocation } from 'react-router-dom';
import { Menu, Mic, Sparkles } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { NotificationCenter } from '../common/NotificationCenter';
import { NAV_ITEMS } from './Sidebar';

interface TopBarProps {
  menuOpen: boolean;
  onOpenMenu: () => void;
}

export function TopBar({ menuOpen, onOpenMenu }: TopBarProps) {
  const { pathname } = useLocation();
  const { devices, assistantMode } = useApp();

  const currentNav =
    NAV_ITEMS.find((item) => (item.end ? pathname === item.to : pathname.startsWith(item.to))) ??
    NAV_ITEMS[0];

  const onlineCount = devices.filter((d) => d.status === 'online').length;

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
      <div className="flex min-w-0 items-center gap-3">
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

        <div className="flex min-w-0 items-center gap-2 text-sm">
          <span className="hidden text-[var(--text-muted)] sm:inline">Synapse AI</span>
          <span className="hidden text-slate-600 sm:inline" aria-hidden="true">
            /
          </span>
          <span className="truncate font-medium text-slate-100">{currentNav.label}</span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <span
          className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium whitespace-nowrap sm:inline-flex ${statusColor}`}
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

        <NotificationCenter />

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
