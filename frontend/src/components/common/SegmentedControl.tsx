export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
  count?: number;
}

interface SegmentedControlProps<T extends string> {
  ariaLabel: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  size?: 'sm' | 'md';
  tone?: 'accent' | 'neutral';
}

export function SegmentedControl<T extends string>({
  ariaLabel,
  options,
  value,
  onChange,
  size = 'md',
  tone = 'accent',
}: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex flex-wrap gap-1 rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/85 p-1"
    >
      {options.map((option) => {
        const active = value === option.id;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.id)}
            className={`inline-flex items-center gap-1.5 rounded-lg font-medium transition-colors duration-150 ${
              size === 'sm' ? 'min-h-7 px-2.5 py-1 text-xs' : 'min-h-8 px-3 py-1.5 text-xs'
            } ${
              active
                ? tone === 'accent'
                  ? 'bg-gradient-to-r from-[var(--accent-primary-solid)] to-[var(--accent-secondary-solid)] text-white shadow-sm'
                  : 'bg-[#132b24] text-white border border-[var(--border-default)]'
                : 'text-[var(--text-secondary)] hover:bg-[#0c1e19] hover:text-white border border-transparent'
            }`}
          >
            <span>{option.label}</span>
            {option.count !== undefined && (
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  active ? 'text-white/85' : 'text-[var(--text-muted)]'
                }`}
              >
                {option.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
