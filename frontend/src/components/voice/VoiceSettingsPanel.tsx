import { Link } from 'react-router-dom';
import {
  ArrowRight,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { VOICE_LANGUAGE_OPTIONS, VOICE_PROFILE_OPTIONS } from '../../data/mockData';
import type { AppPreferences, VoiceState } from '../../types';
import { Button } from '../common/Button';
import { Card } from '../common/Card';
import { ToggleSwitch } from '../common/ToggleSwitch';

const SPEED_PRESETS: readonly { value: number; label: string }[] = [
  { value: 0.75, label: '0.75×' },
  { value: 1.0, label: '1.0×' },
  { value: 1.25, label: '1.25×' },
  { value: 1.5, label: '1.5×' },
];

interface VoiceSettingsPanelProps {
  preferences: Pick<
    AppPreferences,
    'voiceLanguage' | 'voiceStyle' | 'speechSpeed' | 'voiceResponsesEnabled'
  >;
  voiceState: VoiceState;
  onUpdate: (patch: Partial<AppPreferences>) => void;
  onPreviewVoice: () => void;
  onResetDefaults: () => void;
}

export function VoiceSettingsPanel({
  preferences,
  voiceState,
  onUpdate,
  onPreviewVoice,
  onResetDefaults,
}: VoiceSettingsPanelProps) {
  const activeProfile = VOICE_PROFILE_OPTIONS.find((p) => p.id === preferences.voiceStyle);

  return (
    <Card glass padding="md" className="space-y-4">
      <div className="flex items-start justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
        <div className="flex items-center gap-2.5">
          <SlidersHorizontal
            className="size-4.5 shrink-0 text-[var(--accent-primary)]"
            aria-hidden="true"
          />
          <div>
            <h2 className="text-base font-semibold text-slate-50">Voice Settings</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Synced locally with app Settings
            </p>
          </div>
        </div>
      </div>

      {/* Voice Input Language */}
      <div>
        <label
          htmlFor="voice-input-language"
          className="block text-xs font-medium text-slate-200"
        >
          Voice input language
        </label>
        <select
          id="voice-input-language"
          value={preferences.voiceLanguage}
          onChange={(event) => onUpdate({ voiceLanguage: event.target.value })}
          className="synapse-input mt-1.5"
        >
          {VOICE_LANGUAGE_OPTIONS.map((lang) => (
            <option key={lang} value={lang}>
              {lang}
            </option>
          ))}
        </select>
      </div>

      {/* Assistant Voice Preference */}
      <div>
        <label
          htmlFor="voice-assistant-profile"
          className="block text-xs font-medium text-slate-200"
        >
          Assistant voice preference
        </label>
        <select
          id="voice-assistant-profile"
          value={preferences.voiceStyle}
          onChange={(event) =>
            onUpdate({
              voiceStyle: event.target.value as AppPreferences['voiceStyle'],
            })
          }
          className="synapse-input mt-1.5"
        >
          {VOICE_PROFILE_OPTIONS.map((profile) => (
            <option key={profile.id} value={profile.id}>
              {profile.label} — {profile.description}
            </option>
          ))}
        </select>
        {activeProfile && (
          <p className="mt-1 text-[11px] text-[var(--text-muted)]">
            Selected tone: <span className="text-[var(--text-secondary)]">{activeProfile.description}</span>
          </p>
        )}
      </div>

      {/* Speech Speed */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <label htmlFor="voice-speech-speed" className="font-medium text-slate-200">
            Speech speed
          </label>
          <span className="rounded-md border border-[var(--border-subtle)] bg-[#061310] px-2 py-0.5 font-mono text-[11px] text-emerald-300 tabular-nums">
            {preferences.speechSpeed.toFixed(2)}×
          </span>
        </div>
        <input
          id="voice-speech-speed"
          type="range"
          min={0.75}
          max={1.5}
          step={0.05}
          value={preferences.speechSpeed}
          onChange={(event) => onUpdate({ speechSpeed: Number(event.target.value) })}
          className="synapse-range"
        />
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Speech speed presets">
          {SPEED_PRESETS.map((preset) => {
            const active = Math.abs(preferences.speechSpeed - preset.value) < 0.01;
            return (
              <button
                key={preset.value}
                type="button"
                aria-pressed={active}
                onClick={() => onUpdate({ speechSpeed: preset.value })}
                className={`min-h-7 flex-1 rounded-lg border px-2 py-1 font-mono text-[11px] transition-colors tabular-nums ${
                  active
                    ? 'border-emerald-300/50 bg-emerald-500/15 text-emerald-200'
                    : 'border-[var(--border-subtle)] bg-[#050e0c]/85 text-[var(--text-muted)] hover:border-[var(--border-default)] hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Voice Response Enable / Disable */}
      <div className="border-t border-[var(--border-subtle)] pt-3.5">
        <ToggleSwitch
          label="Voice responses"
          description={
            preferences.voiceResponsesEnabled
              ? 'Simulated speaking state and waveform playback enabled.'
              : 'Muted — replies appear as text only without speaking animation.'
          }
          checked={preferences.voiceResponsesEnabled}
          onChange={(next) => onUpdate({ voiceResponsesEnabled: next })}
        />
      </div>

      {/* Interactive Preview & Reset Controls */}
      <div className="flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-3.5">
        <Button
          variant="secondary"
          size="sm"
          onClick={onPreviewVoice}
          className="flex-1"
          disabled={voiceState === 'listening' || voiceState === 'processing'}
        >
          {preferences.voiceResponsesEnabled ? (
            <Volume2 className="size-3.5 text-emerald-300" aria-hidden="true" />
          ) : (
            <VolumeX className="size-3.5 text-amber-300" aria-hidden="true" />
          )}
          <span>{voiceState === 'speaking' ? 'Previewing…' : 'Preview Voice'}</span>
        </Button>

        <Button
          variant="ghost"
          size="sm"
          onClick={onResetDefaults}
          aria-label="Reset voice settings to defaults"
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          <span>Reset</span>
        </Button>
      </div>

      <Link
        to="/settings"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-primary)] transition-colors hover:underline"
      >
        <span>More voice &amp; app settings</span>
        <ArrowRight className="size-3.5" aria-hidden="true" />
      </Link>
    </Card>
  );
}
