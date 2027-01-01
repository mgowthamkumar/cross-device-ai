import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { ToastRegion } from '../common/ToastRegion';
import { MobileDrawer } from './MobileDrawer';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

export function AppShell({ children }: { children: React.ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();
  const isFirstRender = useRef(true);
  const { toasts, dismissToast, pauseToast, resumeToast } = useApp();

  // Move focus to page heading after client-side route change for screen readers
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const heading = document.getElementById('page-title');
    if (heading) {
      heading.focus({ preventScroll: false });
    }
  }, [pathname]);

  return (
    <div className="min-h-dvh flex bg-transparent text-[var(--text-primary)]">
      <a href="#page-title" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <Sidebar />
      <MobileDrawer open={menuOpen} onClose={() => setMenuOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar menuOpen={menuOpen} onOpenMenu={() => setMenuOpen(true)} />

        <main
          id="main-content"
          className="relative flex-1 px-4 py-6 sm:px-6 sm:py-7 lg:px-8 lg:py-8 ambient-grid"
        >
          <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 page-section-gap">
            {children}
          </div>
        </main>

        <footer className="border-t border-[var(--border-subtle)] bg-[#040a08]/76 px-4 py-4 text-xs text-[var(--text-muted)] sm:px-6 lg:px-8 surface-glass">
          <div className="mx-auto flex w-full max-w-7xl flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <p>Synapse AI — Cross Device AI Assistant · Frontend Prototype</p>
            <p>Simulated data only · Ready for future Windows &amp; Android integration</p>
          </div>
        </footer>
      </div>

      <ToastRegion
        toasts={toasts}
        onDismiss={dismissToast}
        onPause={pauseToast}
        onResume={resumeToast}
      />
    </div>
  );
}
