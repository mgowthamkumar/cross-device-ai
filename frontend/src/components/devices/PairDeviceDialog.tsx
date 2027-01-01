import React, { useState } from 'react';
import { Monitor, Smartphone } from 'lucide-react';
import type { Device, DevicePlatform } from '../../types';
import { Button } from '../common/Button';
import { ModalDialog } from '../common/ModalDialog';

interface PairDeviceDialogProps {
  open: boolean;
  onClose: () => void;
  onPair: (input: {
    name: string;
    platform: DevicePlatform;
    formFactor: Device['formFactor'];
    model: string;
  }) => void;
}

export function PairDeviceDialog({ open, onClose, onPair }: PairDeviceDialogProps) {
  const [name, setName] = useState('');
  const [platform, setPlatform] = useState<DevicePlatform>('android');
  const [formFactor, setFormFactor] = useState<Device['formFactor']>('phone');
  const [model, setModel] = useState('');
  const [error, setError] = useState('');

  const handlePlatformChange = (next: DevicePlatform) => {
    setPlatform(next);
    setFormFactor(next === 'windows' ? 'laptop' : 'phone');
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError('Enter a device name to add this mock entry.');
      return;
    }
    onPair({ name, platform, formFactor, model });
    setName('');
    setModel('');
    setError('');
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      title="Pair Mock Device"
      subtitle="Add a simulated Windows or Android device to preview multi-device workflows."
      closeLabel="Close pairing dialog"
      onClose={() => {
        setError('');
        onClose();
      }}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <fieldset>
          <legend className="text-xs font-medium text-slate-200">Platform</legend>
          <div className="mt-2 grid grid-cols-2 gap-2.5">
            {([
              { id: 'windows', label: 'Windows', Icon: Monitor },
              { id: 'android', label: 'Android', Icon: Smartphone },
            ] as const).map(({ id, label, Icon }) => {
              const selected = platform === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handlePlatformChange(id)}
                  className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border text-sm font-medium transition-colors ${
                    selected
                      ? 'border-emerald-300/50 bg-emerald-500/15 text-white'
                      : 'border-[var(--border-default)] bg-[#071310]/85 text-[var(--text-secondary)] hover:bg-[#0e221c]'
                  }`}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  <span>{label}</span>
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
            required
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
                  <option value="desktop">Desktop</option>
                  <option value="laptop">Laptop</option>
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
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            Add Mock Device
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
