import { useEffect, useId, useRef } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from './Button';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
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

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const result = dialog.returnValue;
    dialog.returnValue = '';
    if (result === 'confirm') {
      onConfirm();
    } else {
      onCancel();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descId}
      onClose={handleClose}
      className="app-dialog"
    >
      <div className="p-6">
        <div className="flex items-start gap-3.5">
          {destructive && (
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-rose-400/35 bg-rose-500/12 text-rose-300">
              <AlertTriangle className="size-5" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0">
            <h1 id={titleId} className="text-lg font-semibold text-slate-50">
              {title}
            </h1>
            <p id={descId} className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              {description}
            </p>
          </div>
        </div>

        <form method="dialog" className="mt-6 flex flex-wrap justify-end gap-2.5">
          <Button type="submit" value="cancel" variant="secondary" autoFocus>
            {cancelLabel}
          </Button>
          <Button
            type="submit"
            value="confirm"
            variant={destructive ? 'danger' : 'primary'}
          >
            {confirmLabel}
          </Button>
        </form>
      </div>
    </dialog>
  );
}
