import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import type { Device, DevicePlatform } from '../../types';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { ModalDialog } from '../common/ModalDialog';

type PairingStep = 'configure' | 'code' | 'progress' | 'success' | 'failure';

const PAIRING_STAGES = [
  'Broadcasting simulated pairing request…',
  'Verifying one-time pairing code…',
  'Exchanging mock identity & device keys…',
  'Authorising device on local mesh…',
];

function generatePairingCode(): string {
  const partA = Math.floor(100 + Math.random() * 900);
  const partB = Math.floor(100 + Math.random() * 900);
  return `${partA}-${partB}`;
}

interface PairDeviceDialogProps {
  open: boolean;
  onClose: () => void;
  onPair: (input: {
    name: string;
    platform: DevicePlatform;
    formFactor: Device['formFactor'];
    model: string;
  }) => Device;
  onPairedSelect?: (deviceId: string) => void;
}

export function PairDeviceDialog({
  open,
  onClose,
  onPair,
  onPairedSelect,
}: PairDeviceDialogProps) {
  const [step, setStep] = useState<PairingStep>('configure');
  const [name, setName] = useState('');
  const [platform, setPlatform] = useState<DevicePlatform>('windows');
  const [formFactor, setFormFactor] = useState<Device['formFactor']>('laptop');
  const [model, setModel] = useState('');
  const [error, setError] = useState('');
  const [simulateFailure, setSimulateFailure] = useState(false);

  const [pairingCode, setPairingCode] = useState(() => generatePairingCode());
  const [secondsLeft, setSecondsLeft] = useState(120);
  const [copiedCode, setCopiedCode] = useState(false);
  const [progressPercent, setProgressPercent] = useState(0);
  const [stageIndex, setStageIndex] = useState(0);
  const [pairedDevice, setPairedDevice] = useState<Device | null>(null);

  const timersRef = useRef<number[]>([]);
  const countdownRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (countdownRef.current !== null) {
      window.clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!open) {
      clearTimers();
      setStep('configure');
      setError('');
      setProgressPercent(0);
      setStageIndex(0);
      setCopiedCode(false);
      setPairedDevice(null);
      setSimulateFailure(false);
    }
    return clearTimers;
  }, [open, clearTimers]);

  // Code expiry countdown while on the pairing code screen
  useEffect(() => {
    if (!open || step !== 'code') return;
    setSecondsLeft(120);
    countdownRef.current = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setPairingCode(generatePairingCode());
          return 120;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (countdownRef.current !== null) {
        window.clearInterval(countdownRef.current);
        countdownRef.current = null;
      }
    };
  }, [open, step]);

  const handlePlatformChange = (next: DevicePlatform) => {
    setPlatform(next);
    setFormFactor(next === 'windows' ? 'laptop' : 'phone');
  };

  const handleConfigureSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError('Enter a device name to start simulated pairing.');
      return;
    }
    setError('');
    setPairingCode(generatePairingCode());
    setStep('code');
  };

  const handleStartPairing = () => {
    clearTimers();
    setStep('progress');
    setProgressPercent(18);
    setStageIndex(0);

    const t1 = window.setTimeout(() => {
      setProgressPercent(46);
      setStageIndex(1);
    }, 650);

    const t2 = window.setTimeout(() => {
      setProgressPercent(74);
      setStageIndex(2);
    }, 1300);

    const t3 = window.setTimeout(() => {
      if (simulateFailure) {
        setStep('failure');
        setProgressPercent(74);
        return;
      }
      setProgressPercent(100);
      setStageIndex(3);
      const created = onPair({ name, platform, formFactor, model });
      setPairedDevice(created);
      setStep('success');
    }, 2050);

    timersRef.current.push(t1, t2, t3);
  };

  const handleCancelPairing = () => {
    clearTimers();
    setName('');
    setModel('');
    setError('');
    setStep('configure');
    onClose();
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(pairingCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1400);
    } catch {
      // Ignore clipboard restrictions
    }
  };

  const minutes = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const seconds = String(secondsLeft % 60).padStart(2, '0');

  return (
    <ModalDialog
      open={open}
      title={
        step === 'configure'
          ? 'Add & Pair Mock Device'
          : step === 'code'
            ? 'Verify Pairing Code'
            : step === 'progress'
              ? 'Pairing in Progress…'
              : step === 'success'
                ? 'Device Paired Successfully'
                : 'Pairing Failed (Simulated)'
      }
      subtitle="Simulated pairing flow — no real network discovery or OS pairing occurs."
      closeLabel="Cancel and close pairing dialog"
      onClose={handleCancelPairing}
      headerBadge={
        <Badge variant={step === 'failure' ? 'danger' : step === 'success' ? 'success' : 'blue'}>
          {step === 'configure' && 'Step 1 of 3 · Details'}
          {step === 'code' && 'Step 2 of 3 · Pairing Code'}
          {step === 'progress' && 'Step 3 of 3 · Connecting'}
          {step === 'success' && 'Authorised (Mock)'}
          {step === 'failure' && 'Handshake Failed'}
        </Badge>
      }
    >
      {step === 'configure' && (
        <form onSubmit={handleConfigureSubmit} className="space-y-4">
          <fieldset>
            <legend className="text-xs font-medium text-slate-200">Select device platform</legend>
            <div className="mt-2 grid grid-cols-2 gap-2.5">
              {(
                [
                  { id: 'windows', label: 'Windows', sub: 'Laptop / Desktop', Icon: Monitor },
                  { id: 'android', label: 'Android', sub: 'Phone / Tablet', Icon: Smartphone },
                ] as const
              ).map(({ id, label, sub, Icon }) => {
                const selected = platform === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handlePlatformChange(id)}
                    className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${
                      selected
                        ? 'border-emerald-300/55 bg-emerald-500/15 text-white'
                        : 'border-[var(--border-default)] bg-[#071310]/85 text-[var(--text-secondary)] hover:bg-[#0e221c]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Icon className="size-4" aria-hidden="true" />
                      <span>{label}</span>
                    </span>
                    <span className="text-[11px] font-normal text-[var(--text-muted)]">{sub}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div>
            <label htmlFor="pair-device-name" className="block text-xs font-medium text-slate-200">
              Device name <span className="text-rose-300">*</span>
            </label>
            <input
              id="pair-device-name"
              type="text"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (error) setError('');
              }}
              placeholder={platform === 'windows' ? 'e.g. ThinkPad X1 Carbon' : 'e.g. Pixel 9a'}
              autoFocus
              aria-invalid={error ? 'true' : undefined}
              aria-describedby={error ? 'pair-device-name-error' : undefined}
              className="synapse-input mt-1.5 min-h-11"
            />
            {error && (
              <p id="pair-device-name-error" className="mt-1.5 text-xs text-rose-300" role="alert">
                {error}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pair-form-factor" className="block text-xs font-medium text-slate-200">
                Form factor
              </label>
              <select
                id="pair-form-factor"
                value={formFactor}
                onChange={(event) => setFormFactor(event.target.value as Device['formFactor'])}
                className="synapse-input mt-1.5 min-h-11"
              >
                {platform === 'windows' ? (
                  <>
                    <option value="laptop">Laptop</option>
                    <option value="desktop">Desktop</option>
                  </>
                ) : (
                  <>
                    <option value="phone">Phone</option>
                    <option value="tablet">Tablet</option>
                  </>
                )}
              </select>
            </div>

            <div>
              <label htmlFor="pair-model" className="block text-xs font-medium text-slate-200">
                Hardware model (optional)
              </label>
              <input
                id="pair-model"
                type="text"
                value={model}
                onChange={(event) => setModel(event.target.value)}
                placeholder="e.g. Studio Edition"
                className="synapse-input mt-1.5 min-h-11"
              />
            </div>
          </div>

          <div className="mt-6 flex flex-wrap justify-end gap-2.5 border-t border-[var(--border-subtle)] pt-4">
            <Button type="button" variant="secondary" onClick={handleCancelPairing}>
              Cancel Pairing
            </Button>
            <Button type="submit" variant="primary">
              Generate Pairing Code
            </Button>
          </div>
        </form>
      )}

      {step === 'code' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-emerald-300/30 bg-[#040c0a]/90 p-5 text-center">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              Simulated one-time pairing code for{' '}
              <span className="text-slate-100">{name}</span>
            </p>
            <p className="mt-2 font-mono text-3xl font-semibold tracking-[0.22em] text-emerald-200 tabular-nums sm:text-4xl">
              {pairingCode}
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => void handleCopyCode()}>
                {copiedCode ? (
                  <>
                    <Check className="size-3.5 text-emerald-300" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5" aria-hidden="true" />
                    <span>Copy Code</span>
                  </>
                )}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setPairingCode(generatePairingCode());
                  setSecondsLeft(120);
                }}
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                <span>New Code</span>
              </Button>
            </div>
            <p className="mt-2.5 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
              Code refreshes in {minutes}:{seconds}
            </p>
          </div>

          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            {platform === 'windows'
              ? 'Enter this simulated code in the planned Synapse Windows Desktop Agent to complete pairing.'
              : 'Enter this simulated code in the planned Synapse Android Companion App to authorise this smartphone or tablet.'}
          </p>

          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[#071310]/80 px-3 py-2 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={simulateFailure}
              onChange={(event) => setSimulateFailure(event.target.checked)}
              className="size-4 accent-[var(--accent-primary)]"
            />
            <span>Preview failure state (simulate rejected code / timeout)</span>
          </label>

          <div className="flex flex-wrap justify-between gap-2.5 border-t border-[var(--border-subtle)] pt-4">
            <Button type="button" variant="ghost" onClick={() => setStep('configure')}>
              Back
            </Button>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" onClick={handleCancelPairing}>
                Cancel Pairing
              </Button>
              <Button type="button" variant="primary" onClick={handleStartPairing}>
                Start Pairing
              </Button>
            </div>
          </div>
        </div>
      )}

      {step === 'progress' && (
        <div className="space-y-5">
          <div className="flex items-center gap-3 rounded-xl border border-blue-400/30 bg-blue-500/10 p-4">
            <Loader2 className="size-6 shrink-0 animate-spin text-blue-300" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-100">
                Connecting to {name} ({platform === 'windows' ? 'Windows' : 'Android'})
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {PAIRING_STAGES[stageIndex]}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-muted)]">Pairing progress</span>
              <span className="font-mono text-emerald-300 tabular-nums">{progressPercent}%</span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Simulated pairing progress"
              className="h-2.5 w-full overflow-hidden rounded-full bg-[#0d201a]"
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-[var(--accent-primary-solid)] via-blue-400 to-emerald-400 transition-[width] duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          <ol className="space-y-2 text-xs">
            {PAIRING_STAGES.map((label, idx) => {
              const done = idx < stageIndex;
              const current = idx === stageIndex;
              return (
                <li
                  key={label}
                  className={`flex items-center gap-2 ${
                    done
                      ? 'text-emerald-300'
                      : current
                        ? 'font-medium text-slate-100'
                        : 'text-[var(--text-muted)]'
                  }`}
                >
                  {done ? (
                    <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
                  ) : current ? (
                    <Loader2 className="size-3.5 shrink-0 animate-spin text-blue-300" aria-hidden="true" />
                  ) : (
                    <span className="size-3.5 shrink-0 rounded-full border border-slate-600" aria-hidden="true" />
                  )}
                  <span>{label}</span>
                </li>
              );
            })}
          </ol>

          <div className="flex justify-end border-t border-[var(--border-subtle)] pt-4">
            <Button type="button" variant="danger" size="sm" onClick={handleCancelPairing}>
              Cancel Pairing
            </Button>
          </div>
        </div>
      )}

      {step === 'success' && pairedDevice && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-5 text-center">
            <CheckCircle2 className="mx-auto size-10 text-emerald-300" aria-hidden="true" />
            <h2 className="mt-2.5 text-base font-semibold text-slate-50">
              {pairedDevice.name} is now paired
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Simulated ID:{' '}
              <code className="font-mono text-emerald-200">{pairedDevice.deviceCode}</code>
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <Badge variant="success">
                <ShieldCheck className="size-3" aria-hidden="true" />
                <span>Verified &amp; Authorised</span>
              </Badge>
              <Badge variant={pairedDevice.platform === 'windows' ? 'blue' : 'purple'}>
                {pairedDevice.platform === 'windows' ? 'Windows' : 'Android'}
              </Badge>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
            <Button
              type="button"
              variant="primary"
              onClick={() => {
                onPairedSelect?.(pairedDevice.id);
                setName('');
                setModel('');
                onClose();
              }}
            >
              View Device Details
            </Button>
          </div>
        </div>
      )}

      {step === 'failure' && (
        <div className="space-y-4">
          <div
            role="alert"
            className="rounded-2xl border border-rose-400/40 bg-rose-500/10 p-5 text-center"
          >
            <AlertCircle className="mx-auto size-10 text-rose-300" aria-hidden="true" />
            <h2 className="mt-2.5 text-base font-semibold text-rose-100">
              Could not pair {name}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-rose-100/90">
              Simulated handshake timed out or code <span className="font-mono">{pairingCode}</span>{' '}
              was rejected. No device was added to your workspace.
            </p>
          </div>

          <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
            <Button type="button" variant="secondary" onClick={handleCancelPairing}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={() => {
                setSimulateFailure(false);
                setPairingCode(generatePairingCode());
                setStep('code');
              }}
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
              <span>Retry with New Code</span>
            </Button>
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
