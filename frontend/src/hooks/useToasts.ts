import { useCallback, useRef, useState } from 'react';
import type { ToastItem, ToastKind } from '../types';

export interface ToastInput {
  title: string;
  description?: string;
  variant?: ToastItem['variant'];
  kind?: ToastKind;
}

export function useToasts() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());
  const pausedIdsRef = useRef<Set<string>>(new Set());

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    pausedIdsRef.current.delete(id);
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const scheduleDismiss = useCallback(
    (id: string, delayMs = 4500) => {
      const existing = timersRef.current.get(id);
      if (existing !== undefined) {
        window.clearTimeout(existing);
      }
      const timer = window.setTimeout(() => {
        if (!pausedIdsRef.current.has(id)) {
          dismissToast(id);
        }
      }, delayMs);
      timersRef.current.set(id, timer);
    },
    [dismissToast],
  );

  const pushToast = useCallback(
    ({ title, description, variant = 'info' }: ToastInput) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const item: ToastItem = { id, title, description, variant };
      setToasts((prev) => [...prev.slice(-3), item]);
      scheduleDismiss(id, 4500);
      return id;
    },
    [scheduleDismiss],
  );

  const pauseToast = useCallback((id: string) => {
    pausedIdsRef.current.add(id);
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
  }, []);

  const resumeToast = useCallback(
    (id: string) => {
      pausedIdsRef.current.delete(id);
      scheduleDismiss(id, 2800);
    },
    [scheduleDismiss],
  );

  return {
    toasts,
    pushToast,
    dismissToast,
    pauseToast,
    resumeToast,
  };
}
