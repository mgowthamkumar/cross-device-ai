import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Check,
  ClipboardCopy,
  Lock,
  Moon,
  Volume2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { ToastKind } from '../../types';
import { Card } from '../common/Card';

interface QuickActionDef {
  id: string;
  label: string;
  subtitle: string;
  icon: typeof ClipboardCopy;
  accent: string;
  category: 'clipboard' | 'voice' | 'security' | 'device';
  toastKind: ToastKind;
}

const ACTIONS: QuickActionDef[] = [
  {
    id: 'sync-clipboard',
    label: 'Sync Clipboard',
    subtitle: 'Push latest mock clip',
    icon: ClipboardCopy,
    accent: 'text-blue-300 bg-blue-500/12 border-blue-400/30',
    category: 'clipboard',
    toastKind: 'activity',
  },
  {
    id: 'broadcast-voice',
    label: 'Broadcast Cue',
    subtitle: 'Ping all speakers',
    icon: Volume2,
    accent: 'text-purple-300 bg-purple-500/12 border-purple-400/30',
    category: 'voice',
    toastKind: 'activity',
  },
  {
    id: 'transfer-tab',
    label: 'Handoff Tab',
    subtitle: 'Stage link to Android',
    icon: ArrowUpRight,
    accent: 'text-cyan-300 bg-cyan-500/12 border-cyan-400/30',
    category: 'device',
    toastKind: 'activity',
  },
  {
    id: 'lock-all',
    label: 'Lock All Screens',
    subtitle: 'Simulated secure lock',
    icon: Lock,
    accent: 'text-rose-300 bg-rose-500/12 border-rose-400/30',
    category: 'security',
    toastKind: 'security',
  },
  {
    id: 'night-standby',
    label: 'Night Standby',
    subtitle: 'Switch core to standby',
    icon: Moon,
    accent: 'text-amber-300 bg-amber-500/12 border-amber-400/30',
    category: 'device',
    toastKind: 'activity',
  },
  {
    id: 'mesh-diagnostics',
    label: 'Mesh Diagnostics',
    subtitle: 'Run mock health scan',
    icon: Activity,
    accent: 'text-emerald-300 bg-emerald-500/12 border-emerald-400/30',
    category: 'device',
    toastKind: 'activity',
  },
];

export function QuickActionsPanel() {
  const { devices, logActivity, notify, setAssistantMode } = useApp();
  const [recentActionId, setRecentActionId] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const onlineCount = devices.filter((d) => d.status === 'online').length;

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const triggerAction = (action: QuickActionDef) => {
    setRecentActionId(action.id);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setRecentActionId(null), 1300);

    if (action.id === 'night-standby') {
      setAssistantMode('standby');
      return;
    }

    logActivity({
      title: `Quick Action: ${action.label}`,
      description: `Simulated across ${onlineCount} online device${onlineCount === 1 ? '' : 's'}.`,
      category: action.category,
      sourceDevice: 'Web Console',
      targetDevice: onlineCount > 0 ? 'Online Mesh' : undefined,
      status: 'simulated',
    });

    notify({
      title: `${action.label} simulated`,
      description: `Preview executed across ${onlineCount} online device${onlineCount === 1 ? '' : 's'}.`,
      variant: action.id === 'lock-all' ? 'warning' : 'success',
      kind: action.toastKind,
    });
  };

  return (
    <Card padding="md" className="h-full">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-50">Quick Actions</h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Trigger simulated cross-device workflows instantly
          </p>
        </div>
        <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
          {onlineCount} ready
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {ACTIONS.map((action) => {
          const Icon = action.icon;
          const done = recentActionId === action.id;
          return (
            <button
              key={action.id}
              type="button"
              onClick={() => triggerAction(action)}
              className={`group flex min-h-14 items-center gap-3 rounded-xl border p-3 text-left transition-all duration-150 active:scale-[0.985] ${
                done
                  ? 'border-emerald-300/45 bg-emerald-500/12'
                  : 'border-[var(--border-subtle)] bg-[#071310]/82 hover:border-[var(--border-strong)] hover:bg-[#0e221c]'
              }`}
            >
              <div
                className={`flex size-9 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                  done
                    ? 'border-emerald-300/45 bg-emerald-500/20 text-emerald-200'
                    : action.accent
                }`}
              >
                {done ? (
                  <Check className="size-4" aria-hidden="true" />
                ) : (
                  <Icon className="size-4" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-100 group-hover:text-white">
                  {action.label}
                </p>
                <p className="truncate text-xs text-[var(--text-muted)]">
                  {done ? 'Simulated just now' : action.subtitle}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
