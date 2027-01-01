import type { VoiceState } from '../../types';

const BAR_DELAYS = [0, 110, 220, 70, 180, 290, 40, 150, 260, 90, 200, 130, 60, 240, 170];
const BAR_HEIGHTS = [16, 26, 36, 22, 42, 30, 46, 52, 44, 34, 40, 28, 34, 22, 16];

export function WaveformVisualizer({ state }: { state: VoiceState }) {
  const isActive = state === 'listening' || state === 'speaking' || state === 'processing';
  const barColor =
    state === 'listening'
      ? 'bg-gradient-to-t from-blue-500 to-cyan-300'
      : state === 'speaking'
        ? 'bg-gradient-to-t from-purple-500 to-blue-300'
        : state === 'processing'
          ? 'bg-gradient-to-t from-blue-500 to-purple-400'
          : 'bg-slate-600/70';

  return (
    <div
      className="flex h-16 items-center justify-center gap-1.5"
      aria-hidden="true"
    >
      {BAR_HEIGHTS.map((height, idx) => (
        <span
          key={idx}
          style={{
            height: `${height}px`,
            animationDelay: isActive ? `${BAR_DELAYS[idx]}ms` : undefined,
          }}
          className={`w-1.5 rounded-full transition-colors duration-200 wave-bar ${barColor} ${
            isActive ? 'wave-bar-active' : ''
          }`}
        />
      ))}
    </div>
  );
}
