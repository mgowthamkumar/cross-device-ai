import { CheckCircle2, Clock3, WifiOff } from 'lucide-react';
import type { DeviceStatus } from '../../types';

interface StatusIndicatorProps {
  status: DeviceStatus;
  compact?: boolean;
}

const config: Record<
  DeviceStatus,
  {
    label: string;
    dot: string;
    text: string;
    bg: string;
    Icon: typeof CheckCircle2;
  }
> = {
  online: {
    label: 'Online',
    dot: 'bg-emerald-400',
    text: 'text-emerald-300',
    bg: 'bg-emerald-500/12 border-emerald-400/35',
    Icon: CheckCircle2,
  },
  standby: {
    label: 'Standby',
    dot: 'bg-amber-400',
    text: 'text-amber-300',
    bg: 'bg-amber-500/12 border-amber-400/35',
    Icon: Clock3,
  },
  offline: {
    label: 'Offline',
    dot: 'bg-slate-400',
    text: 'text-slate-300',
    bg: 'bg-slate-700/40 border-slate-500/40',
    Icon: WifiOff,
  },
};

export function StatusIndicator({ status, compact = false }: StatusIndicatorProps) {
  const { label, dot, text, bg, Icon } = config[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${bg} ${text}`}
    >
      {compact ? (
        <span className={`size-2 rounded-full ${dot}`} aria-hidden="true" />
      ) : (
        <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      )}
      <span>{label}</span>
    </span>
  );
}
