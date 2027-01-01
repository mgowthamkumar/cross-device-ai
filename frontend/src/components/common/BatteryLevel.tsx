import { BatteryCharging, BatteryLow, BatteryMedium, Plug } from 'lucide-react';

interface BatteryLevelProps {
  percent: number | null;
  isCharging?: boolean;
  showBar?: boolean;
}

export function BatteryLevel({ percent, isCharging = false, showBar = false }: BatteryLevelProps) {
  if (percent === null) {
    return (
      <div className="flex items-center gap-1.5 font-mono text-slate-100">
        <Plug className="size-3.5 text-blue-300 shrink-0" aria-hidden="true" />
        <span>AC</span>
      </div>
    );
  }

  const clamped = Math.max(0, Math.min(100, percent));
  const isLow = clamped <= 25 && !isCharging;
  const isMid = clamped > 25 && clamped < 60 && !isCharging;

  const Icon = isCharging ? BatteryCharging : isLow ? BatteryLow : BatteryMedium;
  const barColor = isCharging
    ? 'bg-emerald-400'
    : isLow
      ? 'bg-rose-400'
      : isMid
        ? 'bg-amber-400'
        : 'bg-emerald-400';
  const iconColor = isCharging
    ? 'text-emerald-300'
    : isLow
      ? 'text-rose-300'
      : isMid
        ? 'text-amber-300'
        : 'text-emerald-300';

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1 font-mono text-slate-100 tabular-nums">
        <Icon className={`size-3.5 shrink-0 ${iconColor}`} aria-hidden="true" />
        <span>{clamped}%</span>
        {isCharging && <span className="sr-only">(charging)</span>}
      </div>
      {showBar && (
        <div
          className="h-1.5 w-full overflow-hidden rounded-full bg-[#132922]"
          role="progressbar"
          aria-valuenow={clamped}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Battery ${clamped}%${isCharging ? ', charging' : ''}`}
        >
          <div
            className={`h-full rounded-full transition-[width] duration-300 ${barColor}`}
            style={{ width: `${clamped}%` }}
          />
        </div>
      )}
    </div>
  );
}
