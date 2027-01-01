import {
  Check,
  Loader2,
  Mic,
  Square,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import type { VoiceState } from '../../types';
import { WaveformVisualizer } from './WaveformVisualizer';

interface VoiceOrbProps {
  state: VoiceState;
  liveTranscript: string;
  voiceLanguage: string;
  speechSpeed: number;
  voiceResponsesEnabled: boolean;
  targetOffline?: boolean;
  onToggle: () => void;
  onStop: () => void;
  onToggleVoiceResponses: () => void;
}

const stateCopy: Record<VoiceState, { label: string; hint: string; pill: string }> = {
  idle: {
    label: 'Ready to simulate',
    hint: 'Click the microphone orb or choose a command below',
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

const STAGE_ORDER: VoiceState[] = ['idle', 'listening', 'processing', 'speaking'];

const STAGE_STEPS: { id: VoiceState; label: string }[] = [
  { id: 'idle', label: 'Ready' },
  { id: 'listening', label: 'Listening' },
  { id: 'processing', label: 'Processing' },
  { id: 'speaking', label: 'Responding' },
];

export function VoiceOrb({
  state,
  liveTranscript,
  voiceLanguage,
  speechSpeed,
  voiceResponsesEnabled,
  targetOffline = false,
  onToggle,
  onStop,
  onToggleVoiceResponses,
}: VoiceOrbProps) {
  const isActive = state !== 'idle';
  const isMicActive = state === 'listening';
  const copy = stateCopy[state];
  const currentStageIdx = STAGE_ORDER.indexOf(state);

  const CenterIcon =
    state === 'processing'
      ? Loader2
      : state === 'speaking'
        ? voiceResponsesEnabled
          ? Volume2
          : VolumeX
        : Mic;

  return (
    <div className="flex flex-col items-center text-center">
      {/* Top Microphone Status Strip */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors duration-200 ${
            isMicActive
              ? 'border-cyan-400/45 bg-blue-500/15 text-cyan-200'
              : 'border-[var(--border-subtle)] bg-[#06110e]/85 text-[var(--text-secondary)]'
          }`}
        >
          <span className="relative flex size-2 shrink-0" aria-hidden="true">
            {isMicActive && (
              <span className="animate-status-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
            )}
            <span
              className={`relative inline-flex size-2 rounded-full ${
                isMicActive ? 'bg-cyan-300' : 'bg-slate-500'
              }`}
            />
          </span>
          <span>{isMicActive ? 'Mic Active' : 'Mic Inactive'}</span>
        </span>

        <span className="rounded-full border border-[var(--border-subtle)] bg-[#06110e]/85 px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
          {voiceLanguage}
        </span>

        {!voiceResponsesEnabled && (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-medium text-amber-200">
            <VolumeX className="size-3" aria-hidden="true" />
            <span>Text-only</span>
          </span>
        )}
      </div>

      {/* Central Interactive Microphone Orb */}
      <div className="relative mt-2 flex size-48 items-center justify-center sm:size-56">
        {/* Ambient radial halo */}
        <div
          aria-hidden="true"
          className={`absolute inset-3 rounded-full blur-2xl transition-all duration-500 ${
            state === 'listening'
              ? 'scale-105 bg-blue-500/38 opacity-100'
              : state === 'speaking'
                ? 'scale-105 bg-purple-500/38 opacity-100'
                : state === 'processing'
                  ? 'scale-100 bg-indigo-500/35 opacity-95'
                  : targetOffline
                    ? 'scale-95 bg-rose-500/15 opacity-60'
                    : 'scale-95 bg-blue-600/16 opacity-65'
          }`}
        />

        {/* Expanding pulse rings when active */}
        {isActive && (
          <>
            <span
              aria-hidden="true"
              className={`absolute inset-7 rounded-full border orb-ring-active ${
                state === 'speaking'
                  ? 'border-emerald-300/50'
                  : state === 'processing'
                    ? 'border-purple-400/55'
                    : 'border-cyan-300/60'
              }`}
            />
            <span
              aria-hidden="true"
              className="absolute inset-7 rounded-full border border-purple-400/50 orb-ring-active orb-ring-active-delayed"
            />
          </>
        )}

        {/* Dashed orbital ring */}
        <span
          aria-hidden="true"
          className={`absolute inset-5 rounded-full border border-dashed transition-colors duration-300 ${
            state === 'processing'
              ? 'border-purple-300/55 orb-spinner-fast'
              : isActive
                ? 'border-blue-300/45 orb-spinner-active'
                : targetOffline
                  ? 'border-rose-400/30'
                  : 'border-emerald-200/20'
          }`}
        />

        <button
          type="button"
          onClick={onToggle}
          aria-label={
            isActive ? 'Stop simulated voice session' : 'Start simulated voice command'
          }
          aria-pressed={isActive}
          className={`relative flex size-28 items-center justify-center rounded-full border transition-all duration-300 hover:scale-[1.03] active:scale-[0.97] sm:size-34 ${
            state === 'listening'
              ? 'border-cyan-300/80 bg-gradient-to-br from-blue-500 via-blue-600 to-purple-600 shadow-xl shadow-blue-900/60'
              : state === 'speaking'
                ? 'border-emerald-300/70 bg-gradient-to-br from-purple-500 via-indigo-600 to-blue-600 shadow-xl shadow-purple-900/60'
                : state === 'processing'
                  ? 'border-blue-300/70 bg-gradient-to-br from-indigo-600 to-purple-700 shadow-xl shadow-indigo-950/60'
                  : targetOffline
                    ? 'border-rose-400/40 bg-gradient-to-br from-[#160b0e] via-[#101816] to-[#0a1c2e] shadow-lg shadow-black/50 hover:border-rose-300/60'
                    : 'border-emerald-300/40 bg-gradient-to-br from-[#061812] via-[#07261a] to-[#0a223b] shadow-lg shadow-black/50 hover:border-emerald-200/75'
          }`}
        >
          {/* Specular ring sheen */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-2 rounded-full border border-white/12"
          />
          <CenterIcon
            className={`size-9 text-white transition-transform duration-200 sm:size-10 ${
              state === 'processing' ? 'animate-spin' : isMicActive ? 'scale-110' : ''
            }`}
            aria-hidden="true"
          />
        </button>
      </div>

      {/* 4-stage pipeline indicator */}
      <ol
        aria-label="Simulated voice pipeline stage"
        className="mt-1 flex flex-wrap items-center justify-center gap-1.5"
      >
        {STAGE_STEPS.map((step, index) => {
          const current = state === step.id;
          const completed = isActive && index < currentStageIdx;
          return (
            <li
              key={step.id}
              aria-current={current ? 'step' : undefined}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors duration-200 ${
                current
                  ? copy.pill
                  : completed
                    ? 'border-emerald-400/35 bg-emerald-500/12 text-emerald-200'
                    : 'border-[var(--border-subtle)] bg-[#050f0c]/60 text-[var(--text-muted)]'
              }`}
            >
              {completed && <Check className="size-3" aria-hidden="true" />}
              <span>{step.label}</span>
            </li>
          );
        })}
      </ol>

      <p
        className="mt-2.5 min-h-5 max-w-sm text-xs leading-relaxed text-[var(--text-secondary)]"
        aria-live="polite"
      >
        {liveTranscript || copy.hint}
      </p>

      {targetOffline && !isActive && (
        <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-rose-300">
          <WifiOff className="size-3.5" aria-hidden="true" />
          <span>Selected device is offline — commands will return an error</span>
        </p>
      )}

      {/* Animated Sound-Wave Visualizer */}
      <div className="mt-3 w-full max-w-sm">
        <WaveformVisualizer
          state={state}
          speechSpeed={speechSpeed}
          voiceMuted={!voiceResponsesEnabled}
        />
      </div>

      {/* Primary Mic Controls */}
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={isActive ? onStop : onToggle}
          className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-medium transition-all duration-150 ${
            isActive
              ? 'border border-rose-400/45 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
              : 'btn-accent-gradient shadow-sm'
          }`}
        >
          {isActive ? (
            <>
              <Square className="size-3.5" aria-hidden="true" />
              <span>Stop Simulation</span>
            </>
          ) : (
            <>
              <Mic className="size-3.5" aria-hidden="true" />
              <span>Start Voice Command</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onToggleVoiceResponses}
          aria-pressed={voiceResponsesEnabled}
          aria-label={voiceResponsesEnabled ? 'Mute simulated voice responses' : 'Enable simulated voice responses'}
          className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
            voiceResponsesEnabled
              ? 'border-[var(--border-default)] bg-[#081512]/90 text-slate-200 hover:border-emerald-300/45 hover:bg-[#102620]'
              : 'border-amber-400/40 bg-amber-500/12 text-amber-200 hover:bg-amber-500/20'
          }`}
        >
          {voiceResponsesEnabled ? (
            <>
              <Volume2 className="size-3.5 text-emerald-300" aria-hidden="true" />
              <span>Voice On</span>
            </>
          ) : (
            <>
              <VolumeX className="size-3.5 text-amber-300" aria-hidden="true" />
              <span>Muted</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
