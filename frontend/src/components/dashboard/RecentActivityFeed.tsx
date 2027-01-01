import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  Mic,
  MonitorSmartphone,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { ActivityCategory } from '../../types';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { Card } from '../common/Card';
import { SegmentedControl } from '../common/SegmentedControl';

type FilterKey = 'all' | ActivityCategory;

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
  const { activities, clearActivities } = useApp();
  const [filter, setFilter] = useState<FilterKey>('all');
  const [expanded, setExpanded] = useState(false);

  const filterOptions = useMemo(
    () => [
      { id: 'all' as FilterKey, label: 'All', count: activities.length },
      {
        id: 'voice' as FilterKey,
        label: 'Voice',
        count: activities.filter((a) => a.category === 'voice').length,
      },
      {
        id: 'device' as FilterKey,
        label: 'Devices',
        count: activities.filter((a) => a.category === 'device').length,
      },
      {
        id: 'clipboard' as FilterKey,
        label: 'Clipboard',
        count: activities.filter((a) => a.category === 'clipboard').length,
      },
      {
        id: 'security' as FilterKey,
        label: 'Security',
        count: activities.filter((a) => a.category === 'security').length,
      },
    ],
    [activities],
  );

  const filtered =
    filter === 'all' ? activities : activities.filter((item) => item.category === filter);
  const visible = expanded ? filtered : filtered.slice(0, 5);

  return (
    <Card padding="md" className="flex h-full flex-col">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-50">Recent Activity</h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Latest simulated events across Windows and Android
            </p>
          </div>

          {activities.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={clearActivities}
              aria-label="Clear recent activity log"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              <span>Clear log</span>
            </Button>
          )}
        </div>

        <SegmentedControl
          ariaLabel="Filter activity"
          options={filterOptions}
          value={filter}
          onChange={(next) => {
            setFilter(next);
            setExpanded(false);
          }}
          size="sm"
          tone="neutral"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="mt-5 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-default)] py-10 text-center">
          <p className="text-sm font-medium text-slate-200">No events in this category</p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Trigger a Quick Action or Voice command to populate this log.
          </p>
        </div>
      ) : (
        <>
          <ul className="relative mt-4 space-y-2.5">
            {visible.map((entry, idx) => {
              const { Icon, className } = categoryMeta[entry.category];
              const isLast = idx === visible.length - 1;
              const statusVariant =
                entry.status === 'completed'
                  ? 'success'
                  : entry.status === 'attention'
                    ? 'warning'
                    : 'purple';
              return (
                <li
                  key={entry.id}
                  className="relative flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[#071310]/82 p-3 transition-colors hover:border-[var(--border-default)]"
                >
                  <div className="relative flex flex-col items-center shrink-0">
                    <div
                      className={`relative z-10 mt-0.5 flex size-9 items-center justify-center rounded-lg border ${className}`}
                    >
                      <Icon className="size-4" aria-hidden="true" />
                    </div>
                    {!isLast && (
                      <span
                        aria-hidden="true"
                        className="absolute top-10 -bottom-6 w-px bg-[var(--border-subtle)]"
                      />
                    )}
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
                      <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[#0b1b17] px-2 py-0.5 text-[11px] text-slate-200">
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

          {filtered.length > 5 && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="mt-3 inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[#071310]/70 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-default)] hover:bg-[#0d201a] hover:text-white"
            >
              {expanded ? (
                <>
                  <ChevronUp className="size-3.5" aria-hidden="true" />
                  <span>Show fewer</span>
                </>
              ) : (
                <>
                  <ChevronDown className="size-3.5" aria-hidden="true" />
                  <span>Show all {filtered.length} events</span>
                </>
              )}
            </button>
          )}
        </>
      )}
    </Card>
  );
}
