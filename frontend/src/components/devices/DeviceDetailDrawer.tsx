import { ClipboardCopy, FileUp, Power, Radio, Trash2 } from 'lucide-react';
import type { Device } from '../../types';
import { Badge } from '../common/Badge';
import { BatteryLevel } from '../common/BatteryLevel';
import { Button } from '../common/Button';
import { ModalDialog } from '../common/ModalDialog';
import { StatusIndicator } from '../common/StatusIndicator';
import { ToggleSwitch } from '../common/ToggleSwitch';

interface DeviceDetailDialogProps {
  device: Device | null;
  onClose: () => void;
  onPing: (id: string) => void;
  onHandoff: (id: string, payloadType: 'clipboard' | 'file') => void;
  onToggleTrust: (id: string) => void;
  onToggleStatus: (id: string) => void;
  onRequestRemove: (device: Device) => void;
}

export function DeviceDetailDialog({
  device,
  onClose,
  onPing,
  onHandoff,
  onToggleTrust,
  onToggleStatus,
  onRequestRemove,
}: DeviceDetailDialogProps) {
  return (
    <ModalDialog
      open={device !== null}
      title={device?.name ?? 'Device Details'}
      subtitle={device?.model}
      closeLabel="Close device details"
      onClose={onClose}
      headerBadge={
        device && (
          <>
            <StatusIndicator status={device.status} />
            <Badge variant={device.platform === 'windows' ? 'blue' : 'purple'}>
              {device.platform === 'windows' ? 'Windows' : 'Android'}
            </Badge>
          </>
        )
      }
    >
      {device && (
        <div className="space-y-4">
          <dl className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/88 p-4 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-[var(--text-muted)]">Operating System</dt>
              <dd className="mt-0.5 font-medium text-slate-100">{device.osVersion}</dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Simulated Local IP</dt>
              <dd className="mt-0.5 font-mono text-slate-100">{device.localAddress}</dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Power Status</dt>
              <dd className="mt-1">
                <BatteryLevel
                  percent={device.batteryPercent}
                  isCharging={device.isCharging}
                  showBar={device.batteryPercent !== null}
                />
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Bridge Agent / Last Seen</dt>
              <dd className="mt-0.5 text-slate-100">
                <span className="font-mono">{device.agentVersion}</span> · {device.lastSeen}
              </dd>
            </div>
          </dl>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[#071310]/85 p-4">
            <ToggleSwitch
              label="Mark as trusted mesh device"
              description="Simulated trust flag used for future automatic handoff policies."
              checked={device.trusted}
              onChange={() => onToggleTrust(device.id)}
            />
          </div>

          <div>
            <p className="text-xs font-medium text-slate-300">Simulated Handoff Actions</p>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onHandoff(device.id, 'clipboard')}
              >
                <ClipboardCopy className="size-3.5" aria-hidden="true" />
                <span>Send Mock Clipboard</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onHandoff(device.id, 'file')}
              >
                <FileUp className="size-3.5" aria-hidden="true" />
                <span>Send Sample File</span>
              </Button>
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-slate-300">Mock Capabilities</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {device.capabilities.map((cap) => (
                <Badge key={cap} variant="neutral">
                  {cap}
                </Badge>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--border-subtle)] pt-4">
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
                <Power className="size-3.5" aria-hidden="true" />
                <span>{device.status === 'offline' ? 'Connect' : 'Disconnect'}</span>
              </Button>
              <Button variant="primary" size="sm" onClick={() => onPing(device.id)}>
                <Radio className="size-3.5" aria-hidden="true" />
                <span>Send Mock Ping</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
