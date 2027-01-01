import type { LucideIcon } from 'lucide-react';
import { Card } from './Card';

interface StatTileProps {
  label: string;
  value: string | number;
  suffix?: string;
  icon?: LucideIcon;
  iconClassName?: string;
  variant?: 'card' | 'inset';
  meta?: string;
}

export function StatTile({
  label,
  value,
  suffix,
  icon: Icon,
  iconClassName = 'text-emerald-300',
  variant = 'card',
  meta,
}: StatTileProps) {
  const content = (
    <>
      <dt className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
        {Icon && <Icon className={`size-3.5 shrink-0 ${iconClassName}`} aria-hidden="true" />}
        <span className="truncate">{label}</span>
      </dt>
      <dd className="mt-1 flex flex-wrap items-baseline gap-1.5">
        <span className="font-mono text-lg font-semibold text-slate-50 tabular-nums sm:text-xl">
          {value}
        </span>
        {suffix && <span className="text-xs font-normal text-[var(--text-muted)]">{suffix}</span>}
        {meta && <span className="text-xs font-medium text-amber-300">{meta}</span>}
      </dd>
    </>
  );

  if (variant === 'inset') {
    return (
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/78 px-3.5 py-2.5">
        {content}
      </div>
    );
  }

  return (
    <Card padding="sm" className="card-lift">
      {content}
    </Card>
  );
}
