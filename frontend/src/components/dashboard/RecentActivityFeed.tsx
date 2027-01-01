import { useState } from 'react';
import {
  ArrowRight,
  ClipboardCopy,
  Mic,
  MonitorSmartphone,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { ActivityCategory } from '../../types';
import { Badge } from '../common/Badge';
import { Card } from '../common/Card';

type FilterKey = 'all' | ActivityCategory;

const filters: { id: FilterKey; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'voice', label: 'Voice' },
  { id: 'device', label: 'Devices' },
  { id: 'clipboard', label: 'Clipboard' },
  { id: 'security', label: 'Security' },
];

const categoryMeta: Record<ActivityCategory, { Icon: typeof Mic; className: string }> = {
  voice: { Icon: Mic, className: 'text-purple-300 bg-purple-500/12 border-purple-400/30' },
  device: {
    Icon: MonitorSmartphone,
    className: 'text-blue-300 bg-blue-500/12 border-blue-400/30',
  },
  clipboard: {
    Icon: ClipboardCopy,
    className: 'text-cyan-300 bg-cyan-500/12 border-cyan-400/30',
  },
  security: {
    Icon: ShieldCheck,
    className: 'text-emerald-300 bg-emerald-500/12 border-emerald-400/30',
  },
};

export function RecentActivityFeed() {
  const { activities } = useApp();
  const [filter, setFilter] = useState<FilterKey>('all');

  const filtered =
    filter === 'all' ? activities : activities.filter((item) => item.category === filter);

  return (
    <Card padding="md" className="flex h-full flex-col">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-50">Recent Activity</h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Latest simulated events across Windows and Android
          </p>
        </div>

        <div
          role="group"
          aria-label="Filter activity"
          className="flex flex-wrap gap-1 rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/85 p-1"
        >
          {filters.map((item) => {
            const active = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(item.id)}
                className={`min-h-7 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-slate-700/80 text-white'
                    : 'text-[var(--text-muted)] hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-6 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-default)] py-10 text-center">
          <p className="text-sm font-medium text-slate-200">No events in this category</p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Trigger a Quick Action or Voice command to populate this log.
          </p>
        </div>
      ) : (
        <ul className="mt-4 space-y-2.5">
          {filtered.slice(0, 7).map((entry) => {
            const { Icon, className } = categoryMeta[entry.category];
            const statusVariant =
              entry.status === 'completed'
                ? 'success'
                : entry.status === 'attention'
                  ? 'warning'
                  : 'purple';
            return (
              <li
                key={entry.id}
                className="flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[#071310]/82 p-3"
              >
                <div
                  className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border ${className}`}
                >
                  <Icon className="size-4" aria-hidden="true" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium text-slate-100">{entry.title}</p>
                    <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                      {entry.timestamp}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {entry.description}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-800/80 px-2 py-0.5 text-[11px] text-slate-200">
                      <span>{entry.sourceDevice}</span>
                      {entry.targetDevice && (
                        <>
                          <ArrowRight className="size-3 text-slate-400" aria-hidden="true" />
                          <span>{entry.targetDevice}</span>
                        </>
                      )}
                    </span>
                    <Badge variant={statusVariant}>
                      {entry.status === 'completed'
                        ? 'Completed'
                        : entry.status === 'attention'
                          ? 'Attention'
                          : 'Simulated'}
                    </Badge>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
