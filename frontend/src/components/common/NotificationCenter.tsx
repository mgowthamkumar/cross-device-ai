import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCheck,
  CheckCircle2,
  Info,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Button } from './Button';

const iconMap = {
  info: { Icon: Info, color: 'text-blue-300' },
  success: { Icon: CheckCircle2, color: 'text-emerald-300' },
  warning: { Icon: AlertCircle, color: 'text-amber-300' },
  error: { Icon: XCircle, color: 'text-rose-300' },
};

export function NotificationCenter() {
  const {
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    dismissNotification,
    clearNotifications,
  } = useApp();

  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const containerRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const visible =
    filter === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : 'Open notification centre'
        }
        className="relative inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-[var(--border-default)] bg-[#081311]/85 text-slate-200 transition-colors hover:bg-[#11231f] hover:text-white"
      >
        <Bell className="size-4.5" aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-1 -right-1 flex min-h-4.5 min-w-4.5 items-center justify-center rounded-full bg-emerald-500 px-1 font-mono text-[10px] font-semibold text-slate-950 tabular-nums"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Global Notification Centre"
          className="fixed top-18 right-3 left-3 z-50 flex max-h-[min(32rem,calc(100dvh-5.5rem))] flex-col overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[#07110f]/96 text-slate-100 shadow-2xl sm:absolute sm:top-12 sm:right-0 sm:left-auto sm:w-96"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
            <div className="flex items-center gap-2">
              <p className="font-display text-sm font-semibold">Notifications</p>
              <span className="rounded-full border border-[var(--border-subtle)] bg-[#0c1d18] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                {unreadCount} unread
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close notifications"
              className="inline-flex min-h-7 min-w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-[#102620] hover:text-white"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[#040c0a]/80 px-4 py-2 text-xs">
            <div className="flex gap-1" role="group" aria-label="Filter notifications">
              {(['all', 'unread'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  aria-pressed={filter === tab}
                  onClick={() => setFilter(tab)}
                  className={`rounded-md px-2 py-1 font-medium capitalize transition-colors ${
                    filter === tab
                      ? 'bg-[#122b23] text-white'
                      : 'text-[var(--text-muted)] hover:text-white'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllNotificationsRead}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-emerald-300 hover:bg-[#0e221c]"
                >
                  <CheckCheck className="size-3.5" aria-hidden="true" />
                  <span>Mark read</span>
                </button>
              )}
              {notifications.length > 0 && (
                <button
                  type="button"
                  onClick={clearNotifications}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-300 hover:bg-[#1a1214] hover:text-rose-200"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  <span>Clear</span>
                </button>
              )}
            </div>
          </div>

          <div className="panel-scroll flex-1 overflow-y-auto p-3">
            {visible.length === 0 ? (
              <div className="py-10 text-center">
                <Bell className="mx-auto size-7 text-slate-500" aria-hidden="true" />
                <p className="mt-2 text-sm font-medium text-slate-200">
                  {filter === 'unread' ? 'No unread notifications' : 'Notification history empty'}
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Simulated actions, device alerts, and security updates appear here.
                </p>
                {filter === 'unread' && notifications.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setFilter('all')}
                    className="mt-3"
                  >
                    Show all notifications
                  </Button>
                )}
              </div>
            ) : (
              <ul className="space-y-2">
                {visible.map((item) => {
                  const { Icon, color } = iconMap[item.variant];
                  return (
                    <li
                      key={item.id}
                      className={`group flex items-start gap-2.5 rounded-xl border p-2.5 text-xs transition-colors ${
                        item.read
                          ? 'border-[var(--border-subtle)] bg-[#081311]/70 opacity-80'
                          : 'border-emerald-300/25 bg-[#0b1c17]'
                      }`}
                    >
                      <Icon className={`mt-0.5 size-4 shrink-0 ${color}`} aria-hidden="true" />
                      <button
                        type="button"
                        onClick={() => markNotificationRead(item.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate font-medium text-slate-100">{item.title}</p>
                          <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                            {item.timestamp}
                          </span>
                        </div>
                        {item.description && (
                          <p className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
                            {item.description}
                          </p>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => dismissNotification(item.id)}
                        aria-label={`Dismiss notification: ${item.title}`}
                        className="inline-flex min-h-6 min-w-6 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-[#122721] hover:text-white"
                      >
                        <X className="size-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
