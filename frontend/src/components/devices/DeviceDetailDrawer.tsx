import { useEffect, useId, useRef } from 'react';
import { Radio, Trash2, X } from 'lucide-react';
import type { Device } from '../../types';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { StatusIndicator } from '../common/StatusIndicator';
import { ToggleSwitch } from '../common/ToggleSwitch';

interface DeviceDetailDialogProps {
  device: Device | null;
  onClose: () => void;
  onPing: (id: string) => void;
  onToggleTrust: (id: string) => void;
  onToggleStatus: (id: string) => void;
  onRequestRemove: (device: Device) => void;
}

export function DeviceDetailDialog({
  device,
  onClose,
  onPing,
  onToggleTrust,
  onToggleStatus,
  onRequestRemove,
}: DeviceDetailDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (device && !dialog.open) {
      dialog.showModal();
    } else if (!device && dialog.open) {
      dialog.close();
    }
  }, [device]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      className="app-dialog"
    >
      {device && (
        <div className="p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <StatusIndicator status={device.status} />
                <Badge variant={device.platform === 'windows' ? 'blue' : 'purple'}>
                  {device.platform === 'windows' ? 'Windows' : 'Android'}
                </Badge>
              </div>
              <h1 id={titleId} className="mt-2.5 text-xl font-semibold text-slate-50">
                {device.name}
              </h1>
              <p className="mt-0.5 text-sm text-[var(--text-secondary)]">{device.model}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close device inspector"
              autoFocus
              className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="size-4.5" aria-hidden="true" />
            </button>
          </div>

          <dl className="mt-5 grid grid-cols-1 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/88 p-4 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-[var(--text-muted)]">Operating System</dt>
              <dd className="mt-0.5 font-medium text-slate-100">{device.osVersion}</dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Simulated Local IP</dt>
              <dd className="mt-0.5 font-mono text-slate-100">{device.localAddress}</dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Bridge Agent</dt>
              <dd className="mt-0.5 font-mono text-slate-100">{device.agentVersion}</dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Last Seen</dt>
              <dd className="mt-0.5 text-slate-100">{device.lastSeen}</dd>
            </div>
          </dl>

          <div className="mt-5 rounded-xl border border-[var(--border-subtle)] bg-[#071310]/85 p-4">
            <ToggleSwitch
              label="Mark as trusted mesh device"
              description="Simulated trust flag used for future automatic handoff policies."
              checked={device.trusted}
              onChange={() => onToggleTrust(device.id)}
            />
          </div>

          <div className="mt-5">
            <p className="text-xs font-medium text-slate-300">Mock Capabilities</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {device.capabilities.map((cap) => (
                <Badge key={cap} variant="neutral">
                  {cap}
                </Badge>
              ))}
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--border-subtle)] pt-4">
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                onClose();
                onRequestRemove(device);
              }}
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              <span>Remove</span>
            </Button>

            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={() => onToggleStatus(device.id)}>
                {device.status === 'offline' ? 'Simulate Online' : 'Simulate Offline'}
              </Button>
              <Button variant="primary" size="sm" onClick={() => onPing(device.id)}>
                <Radio className="size-3.5" aria-hidden="true" />
                <span>Send Mock Ping</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
