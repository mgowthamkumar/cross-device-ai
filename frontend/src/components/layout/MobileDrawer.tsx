import { useCallback, useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import synapseMark from '../../assets/synapse-mark.svg';
import { SidebarContent } from './Sidebar';

interface MobileDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function MobileDrawer({ open, onClose }: MobileDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const closingProgrammaticallyRef = useRef(false);

  const closeDrawer = useCallback(() => {
    const scroller = scrollerRef.current;
    const dialog = dialogRef.current;
    if (!dialog?.open || !scroller) {
      onClose();
      return;
    }
    if (closingProgrammaticallyRef.current) return;
    closingProgrammaticallyRef.current = true;
    scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'auto' });

    // Safety fallback if IntersectionObserver doesn't trigger (e.g. instant/zero-motion)
    window.setTimeout(() => {
      if (dialog.open && scroller.scrollLeft >= (sheetRef.current?.offsetWidth ?? 240) - 2) {
        dialog.close();
        closingProgrammaticallyRef.current = false;
        onClose();
      }
    }, 450);
  }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    const sheet = sheetRef.current;
    if (!dialog || !scroller || !sheet) return;

    const visibleThreshold = 1 / Math.max(window.innerWidth, 1);
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (!entry) return;
        if (entry.intersectionRatio < visibleThreshold && dialog.open) {
          dialog.close();
          closingProgrammaticallyRef.current = false;
          onClose();
        }
      },
      { root: dialog, threshold: [visibleThreshold, 1] },
    );

    observer.observe(sheet);

    let onScroll: (() => void) | undefined;
    if (!CSS.supports('animation-timeline: scroll()')) {
      onScroll = () => {
        const width = sheet.offsetWidth || 1;
        const ratio = Math.max(0, Math.min(1, 1 - scroller.scrollLeft / width));
        dialog.style.setProperty('--drawer-backdrop', String(ratio));
      };
      scroller.addEventListener('scroll', onScroll, { passive: true });
    }

    return () => {
      observer.disconnect();
      if (onScroll) scroller.removeEventListener('scroll', onScroll);
    };
  }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    if (!dialog || !scroller) return;

    let cancelled = false;

    const openDrawer = async () => {
      closingProgrammaticallyRef.current = false;
      dialog.showModal();

      if (!CSS.supports('scroll-initial-target', 'nearest')) {
        scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'instant' });
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        );
      }

      if (!cancelled && dialog.open) {
        scroller.scrollTo({ left: 0, behavior: 'auto' });
      }
    };

    if (open && !dialog.open) {
      void openDrawer();
    } else if (!open && dialog.open) {
      closeDrawer();
    }

    return () => {
      cancelled = true;
    };
  }, [open, closeDrawer]);

  const handleDialogClick = (event: React.MouseEvent<HTMLDialogElement>) => {
    if (sheetRef.current && !sheetRef.current.contains(event.target as Node)) {
      closeDrawer();
    }
  };

  const handleCancel = (event: React.SyntheticEvent<HTMLDialogElement>) => {
    if (event.cancelable) {
      event.preventDefault();
      closeDrawer();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      id="mobile-nav-drawer"
      aria-label="Navigation drawer"
      onClick={handleDialogClick}
      onCancel={handleCancel}
      onClose={() => {
        closingProgrammaticallyRef.current = false;
        onClose();
      }}
      className="mobile-drawer"
    >
      <div ref={scrollerRef} className="mobile-drawer-scroller">
        <div ref={sheetRef} className="mobile-drawer-sheet">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <img src={synapseMark} alt="" width={32} height={32} className="size-8 rounded-lg" />
              <span className="font-display text-base font-semibold text-slate-50 truncate">
                Synapse AI
              </span>
            </div>
            <button
              type="button"
              onClick={closeDrawer}
              aria-label="Close navigation menu"
              autoFocus
              className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-[var(--border-default)] text-slate-200 hover:bg-slate-800"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>

          <SidebarContent onNavigate={closeDrawer} showBrand={false} />
        </div>
      </div>
    </dialog>
  );
}
