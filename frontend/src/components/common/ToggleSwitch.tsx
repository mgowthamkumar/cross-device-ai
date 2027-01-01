import { useId } from 'react';

interface ToggleSwitchProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
}

export function ToggleSwitch({
  label,
  description,
  checked,
  onChange,
  disabled = false,
  id,
  ariaLabel,
}: ToggleSwitchProps) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const descId = description ? `${controlId}-desc` : undefined;
  const hasVisibleText = Boolean(label || description);

  return (
    <div className="flex items-start justify-between gap-4">
      {hasVisibleText && (
        <div className="min-w-0 flex-1">
          {label && (
            <label
              htmlFor={controlId}
              className={`block text-sm font-medium ${disabled ? 'text-slate-400' : 'text-slate-100 cursor-pointer'}`}
            >
              {label}
            </label>
          )}
          {description && (
            <p id={descId} className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
              {description}
            </p>
          )}
        </div>
      )}

      <label
        htmlFor={controlId}
        className={`relative mt-0.5 inline-flex shrink-0 items-center ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
      >
        <input
          id={controlId}
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          aria-label={!label && ariaLabel ? ariaLabel : undefined}
          aria-describedby={descId}
          onChange={(event) => onChange(event.target.checked)}
          className="peer visually-hidden"
        />
        <span
          aria-hidden="true"
          className={`relative block h-6 w-11 rounded-full border transition-colors duration-150 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus-ring)] ${
            checked
              ? 'border-blue-300/60 bg-[var(--accent-primary-solid)]'
              : 'border-slate-500/80 bg-slate-800'
          }`}
        >
          <span
            className={`absolute top-0.5 left-0.5 block size-4.5 rounded-full bg-white shadow transition-transform duration-150 ${
              checked ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </span>
      </label>
    </div>
  );
}
