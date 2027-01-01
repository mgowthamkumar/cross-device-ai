import { Loader2, Mic, Square, Volume2 } from 'lucide-react';
import type { VoiceState } from '../../types';
import { WaveformVisualizer } from './WaveformVisualizer';

interface VoiceOrbProps {
  state: VoiceState;
  liveTranscript: string;
  onToggle: () => void;
  onStop: () => void;
}

const stateCopy: Record<VoiceState, { label: string; hint: string; pill: string }> = {
  idle: {
    label: 'Ready to simulate',
    hint: 'Click the orb to run a mock microphone command',
    pill: 'border-slate-500/40 bg-[#071512]/85 text-slate-200',
  },
  listening: {
    label: 'Listening…',
    hint: 'Capturing simulated voice input',
    pill: 'border-blue-400/45 bg-blue-500/15 text-blue-200',
  },
  processing: {
    label: 'Processing…',
    hint: 'Routing simulated cross-device intent',
    pill: 'border-purple-400/45 bg-purple-500/15 text-purple-200',
  },
  speaking: {
    label: 'Responding…',
    hint: 'Simulated assistant reply delivered',
    pill: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
  },
};

const STAGE_STEPS: { id: VoiceState; label: string }[] = [
  { id: 'idle', label: 'Ready' },
  { id: 'listening', label: 'Listening' },
  { id: 'processing', label: 'Processing' },
  { id: 'speaking', label: 'Response' },
];

export function VoiceOrb({ state, liveTranscript, onToggle, onStop }: VoiceOrbProps) {
  const isActive = state !== 'idle';
  const copy = stateCopy[state];

  const CenterIcon =
    state === 'processing'
      ? Loader2
      : state === 'speaking'
        ? Volume2
        : state === 'listening'
          ? Square
          : Mic;

  return (
    <div className="flex flex-col items-center text-center">
      <div className="relative flex size-46 items-center justify-center sm:size-56">
        {/* Ambient radial halo */}
        <div
          aria-hidden="true"
          className={`absolute inset-4 rounded-full blur-2xl transition-opacity duration-300 ${
            state === 'listening'
              ? 'bg-blue-500/35 opacity-100'
              : state === 'speaking'
                ? 'bg-purple-500/35 opacity-100'
                : state === 'processing'
                  ? 'bg-indigo-500/30 opacity-90'
                  : 'bg-blue-600/15 opacity-60'
          }`}
        />

        {/* Expanding pulse rings when active */}
        {isActive && (
          <>
            <span
              aria-hidden="true"
              className="absolute inset-7 rounded-full border border-blue-400/55 orb-ring-active"
            />
            <span
              aria-hidden="true"
              className="absolute inset-7 rounded-full border border-purple-400/55 orb-ring-active orb-ring-active-delayed"
            />
          </>
        )}

        {/* Dashed orbital ring */}
        <span
          aria-hidden="true"
          className={`absolute inset-5 rounded-full border border-dashed ${
            isActive ? 'border-blue-300/45 orb-spinner-active' : 'border-emerald-200/20'
          }`}
        />

        <button
          type="button"
          onClick={onToggle}
          aria-label={isActive ? 'Stop voice simulation' : 'Start simulated voice command'}
          aria-pressed={isActive}
          className={`relative flex size-28 items-center justify-center rounded-full border transition-transform duration-150 hover:scale-[1.03] active:scale-[0.97] sm:size-34 ${
            state === 'listening'
              ? 'border-cyan-300/70 bg-gradient-to-br from-blue-500 via-blue-600 to-purple-600 shadow-xl shadow-blue-900/60'
              : state === 'speaking'
                ? 'border-purple-300/70 bg-gradient-to-br from-purple-500 via-indigo-600 to-blue-600 shadow-xl shadow-purple-900/60'
                : state === 'processing'
                  ? 'border-blue-300/60 bg-gradient-to-br from-indigo-600 to-purple-700 shadow-xl shadow-indigo-950/60'
                  : 'border-emerald-300/40 bg-gradient-to-br from-[#061812] via-[#07261a] to-[#0a223b] hover:border-emerald-200/70 shadow-lg shadow-black/50'
          }`}
        >
          <CenterIcon
            className={`size-9 sm:size-10 text-white ${state === 'processing' ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
        </button>
      </div>

      {/* 4-stage pipeline indicator */}
      <ol
        aria-label="Simulated voice pipeline stage"
        className="mt-1 flex flex-wrap items-center justify-center gap-1.5"
      >
        {STAGE_STEPS.map((step) => {
          const current = state === step.id;
          return (
            <li
              key={step.id}
              aria-current={current ? 'step' : undefined}
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                current
                  ? copy.pill
                  : 'border-[var(--border-subtle)] bg-[#050f0c]/60 text-[var(--text-muted)]'
              }`}
            >
              {step.label}
            </li>
          );
        })}
      </ol>

      <p
        className="mt-2.5 min-h-5 max-w-sm text-xs text-[var(--text-secondary)]"
        aria-live="polite"
      >
        {liveTranscript || copy.hint}
      </p>

      <div className="mt-3 w-full max-w-xs">
        <WaveformVisualizer state={state} />
      </div>

      {isActive && (
        <button
          type="button"
          onClick={onStop}
          className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[#081512]/90 px-3.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-[#102620]"
        >
          <Square className="size-3.5" aria-hidden="true" />
          <span>Stop Simulation</span>
        </button>
      )}
    </div>
  );
}
