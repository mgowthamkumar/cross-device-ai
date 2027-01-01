import type { VoiceState } from '../../types';

const BAR_DELAYS = [
  0, 90, 180, 40, 130, 220, 70, 160, 250, 20, 110, 200, 60, 150, 240, 80, 170, 50, 140, 230, 100,
];
const BAR_HEIGHTS = [
  14, 20, 28, 22, 34, 42, 30, 46, 52, 40, 56, 44, 52, 38, 46, 30, 38, 24, 28, 18, 14,
];

interface WaveformVisualizerProps {
  state: VoiceState;
  speechSpeed?: number;
  voiceMuted?: boolean;
}

export function WaveformVisualizer({
  state,
  speechSpeed = 1.0,
  voiceMuted = false,
}: WaveformVisualizerProps) {
  const isListening = state === 'listening';
  const isProcessing = state === 'processing';
  const isSpeaking = state === 'speaking';
  const isActive = isListening || isProcessing || isSpeaking;

  const baseDuration = isListening
    ? 0.78
    : isProcessing
      ? 1.25
      : isSpeaking
        ? Math.max(0.45, Math.min(1.25, 0.9 / Math.max(0.5, speechSpeed)))
        : 0;

  const barColor = isListening
    ? 'bg-gradient-to-t from-blue-500 via-sky-400 to-cyan-300'
    : isSpeaking
      ? voiceMuted
        ? 'bg-slate-500/70'
        : 'bg-gradient-to-t from-purple-500 via-indigo-400 to-emerald-300'
      : isProcessing
        ? 'bg-gradient-to-t from-indigo-500 via-blue-400 to-purple-300'
        : 'bg-slate-600/65';

  const animClass = isListening
    ? 'wave-bar-active'
    : isProcessing
      ? 'wave-bar-processing'
      : isSpeaking && !voiceMuted
        ? 'wave-bar-speaking'
        : '';

  return (
    <div
      className={`flex h-16 items-center justify-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[#040b09]/70 px-3 sm:gap-1.5 ${
        isActive ? 'border-emerald-300/20' : ''
      }`}
      aria-hidden="true"
    >
      {BAR_HEIGHTS.map((height, idx) => (
        <span
          key={idx}
          style={{
            height: `${height}px`,
            animationDelay: isActive ? `${BAR_DELAYS[idx]}ms` : undefined,
            animationDuration: isActive && baseDuration > 0 ? `${baseDuration}s` : undefined,
          }}
          className={`w-1 rounded-full sm:w-1.5 wave-bar ${barColor} ${animClass}`}
        />
      ))}
    </div>
  );
}
