import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

interface ModalDialogProps {
  open: boolean;
  title: string;
  subtitle?: string;
  headerBadge?: React.ReactNode;
  closeLabel?: string;
  onClose: () => void;
  children: React.ReactNode;
}

export function ModalDialog({
  open,
  title,
  subtitle,
  headerBadge,
  closeLabel = 'Close dialog',
  onClose,
  children,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={subtitle ? descId : undefined}
      onClose={onClose}
      className="app-dialog"
    >
      {open && (
        <div className="p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              {headerBadge && <div className="mb-2.5 flex flex-wrap items-center gap-2">{headerBadge}</div>}
              <h1 id={titleId} className="text-lg font-semibold text-slate-50 sm:text-xl">
                {title}
              </h1>
              {subtitle && (
                <p id={descId} className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={closeLabel}
              className="inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-lg border border-transparent text-slate-400 transition-colors hover:border-[var(--border-subtle)] hover:bg-[#0e221c] hover:text-white"
            >
              <X className="size-4.5" aria-hidden="true" />
            </button>
          </div>
          <div className="mt-5">{children}</div>
        </div>
      )}
    </dialog>
  );
}
