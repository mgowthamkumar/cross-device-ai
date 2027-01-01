import { AlertCircle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import type { ToastItem } from '../../types';

interface ToastRegionProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
  onPause: (id: string) => void;
  onResume: (id: string) => void;
}

const iconMap = {
  info: { Icon: Info, className: 'text-blue-300', border: 'border-[var(--border-default)]' },
  success: { Icon: CheckCircle2, className: 'text-emerald-300', border: 'border-emerald-400/35' },
  warning: { Icon: AlertCircle, className: 'text-amber-300', border: 'border-amber-400/35' },
  error: { Icon: XCircle, className: 'text-rose-300', border: 'border-rose-400/40' },
};

export function ToastRegion({ toasts, onDismiss, onPause, onResume }: ToastRegionProps) {
  const latestText = toasts.length > 0 ? toasts[toasts.length - 1].title : '';

  return (
    <>
      <div className="visually-hidden" aria-live="polite" aria-atomic="true">
        {latestText}
      </div>

      {toasts.length > 0 && (
        <div
          role="region"
          aria-label="Notifications"
          className="fixed right-4 bottom-4 z-50 flex w-[min(23rem,calc(100dvw-2rem))] flex-col gap-2.5"
        >
          {toasts.map((toast) => {
            const { Icon, className, border } = iconMap[toast.variant];
            return (
              <div
                key={toast.id}
                onMouseEnter={() => onPause(toast.id)}
                onMouseLeave={() => onResume(toast.id)}
                onFocus={() => onPause(toast.id)}
                onBlur={() => onResume(toast.id)}
                className={`toast-item flex items-start gap-3 rounded-xl p-3.5 ${border}`}
              >
                <Icon className={`mt-0.5 size-4.5 shrink-0 ${className}`} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-100">{toast.title}</p>
                  {toast.description && (
                    <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {toast.description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onDismiss(toast.id)}
                  aria-label="Dismiss notification"
                  className="inline-flex min-h-7 min-w-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-700/60 hover:text-white"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
