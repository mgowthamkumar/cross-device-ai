import { useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Cpu,
  Mic,
  Palette,
  RotateCcw,
  Save,
  SlidersHorizontal,
} from 'lucide-react';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { PageHeader } from '../components/common/PageHeader';
import { ToggleSwitch } from '../components/common/ToggleSwitch';
import { useApp } from '../context/AppContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import type { AccentTheme, AppPreferences } from '../types';

const accentOptions: { id: AccentTheme; label: string; swatch: string }[] = [
  { id: 'blue-purple', label: 'Aurora (Default)', swatch: 'from-blue-500 via-emerald-500 to-emerald-100' },
  { id: 'blue', label: 'Midnight Blue', swatch: 'from-blue-500 to-cyan-400' },
  { id: 'purple', label: 'Deep Violet', swatch: 'from-purple-500 to-indigo-500' },
];

export function Settings() {
  useDocumentTitle('Settings');
  const { devices, preferences, updatePreferences, notify, resetMockData } = useApp();
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const handleSaveFeedback = () => {
    notify({
      title: 'Preferences saved locally',
      description: 'Changes apply immediately across this mock session.',
      variant: 'success',
      kind: 'system',
    });
  };

  const handleTestNotification = () => {
    if (!preferences.activityToasts) {
      notify({
        title: 'Action toasts are currently off',
        description: 'Enable "Show simulated action toasts" to receive regular activity alerts.',
        variant: 'warning',
        kind: 'system',
      });
      return;
    }
    notify({
      title: 'Test notification delivered',
      description: 'Your notification preferences are working as expected.',
      variant: 'success',
      kind: 'activity',
    });
  };

  return (
    <>
      <PageHeader
        eyebrow="Preferences"
        title="Settings"
        description="Customize application behavior, appearance, voice simulation, and notification preferences."
        actions={
          <>
            <Badge variant="success">
              <CheckCircle2 className="size-3" aria-hidden="true" />
              <span>Auto-saved locally</span>
            </Badge>
            <Button variant="primary" size="md" onClick={handleSaveFeedback}>
              <Save className="size-4" aria-hidden="true" />
              <span>Save Preferences</span>
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Application Preferences */}
        <Card padding="md" className="space-y-4">
          <div className="flex items-center gap-2.5 border-b border-[var(--border-subtle)] pb-3">
            <SlidersHorizontal className="size-4.5 text-[var(--accent-primary)]" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-slate-50">Application Preferences</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Profile identity, routing target, and desktop behavior
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pref-display-name" className="block text-xs font-medium text-slate-200">
                Display name
              </label>
              <input
                id="pref-display-name"
                type="text"
                value={preferences.displayName}
                onChange={(event) => updatePreferences({ displayName: event.target.value })}
                className="synapse-input mt-1.5"
              />
            </div>

            <div>
              <label htmlFor="pref-wake-phrase" className="block text-xs font-medium text-slate-200">
                Wake phrase
              </label>
              <select
                id="pref-wake-phrase"
                value={preferences.wakePhrase}
                onChange={(event) => updatePreferences({ wakePhrase: event.target.value })}
                className="synapse-input mt-1.5"
              >
                <option value="Hey Synapse">Hey Synapse</option>
                <option value="Synapse">Synapse</option>
                <option value="Okay Synapse">Okay Synapse</option>
              </select>
            </div>

            <div>
              <label htmlFor="pref-default-device" className="block text-xs font-medium text-slate-200">
                Default target device
              </label>
              <select
                id="pref-default-device"
                value={preferences.defaultDeviceId}
                onChange={(event) => updatePreferences({ defaultDeviceId: event.target.value })}
                className="synapse-input mt-1.5"
              >
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.platform === 'windows' ? 'Windows' : 'Android'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="pref-language" className="block text-xs font-medium text-slate-200">
                Interface language
              </label>
              <select
                id="pref-language"
                value={preferences.language}
                onChange={(event) => updatePreferences({ language: event.target.value })}
                className="synapse-input mt-1.5"
              >
                <option value="English (US)">English (US)</option>
                <option value="English (UK)">English (UK)</option>
                <option value="English (IN)">English (IN)</option>
              </select>
            </div>
          </div>

          <div className="space-y-4 pt-2 border-t border-[var(--border-subtle)]">
            <ToggleSwitch
              label="Launch companion agent on system startup"
              description="Mock setting stored for future Windows and Android desktop clients."
              checked={preferences.launchOnStartup}
              onChange={(next) => updatePreferences({ launchOnStartup: next })}
            />
            <ToggleSwitch
              label="Minimize to system tray on close"
              description="Keep the desktop agent reachable in the background (mock preference)."
              checked={preferences.minimizeToTray}
              onChange={(next) => updatePreferences({ minimizeToTray: next })}
            />
          </div>
        </Card>

        {/* Appearance */}
        <Card padding="md" className="space-y-4">
          <div className="flex items-center gap-2.5 border-b border-[var(--border-subtle)] pb-3">
            <Palette className="size-4.5 text-[var(--accent-secondary)]" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-slate-50">Appearance</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Preserve the default theme or tune subtle glow and density
              </p>
            </div>
          </div>

          <fieldset>
            <legend className="text-xs font-medium text-slate-200">Theme atmosphere</legend>
            <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {accentOptions.map((option) => {
                const selected = preferences.accentTheme === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => updatePreferences({ accentTheme: option.id })}
                    className={`flex min-h-12 items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
                      selected
                        ? 'border-emerald-300/50 bg-emerald-500/12 text-white'
                        : 'border-[var(--border-default)] bg-[#071310]/86 text-[var(--text-secondary)] hover:bg-[#0e221c]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`size-4 shrink-0 rounded-full bg-gradient-to-br ${option.swatch}`}
                    />
                    <span className="truncate">{option.label}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="space-y-4 border-t border-[var(--border-subtle)] pt-3">
            <ToggleSwitch
              label="Compact dashboard density"
              description="Reduces card padding and section spacing for high-information screens."
              checked={preferences.compactDensity}
              onChange={(next) => updatePreferences({ compactDensity: next })}
            />
            <ToggleSwitch
              label="Reduced visual effects"
              description="Disables ambient backdrop glow, blur surfaces, and continuous animations."
              checked={preferences.reducedEffects}
              onChange={(next) => updatePreferences({ reducedEffects: next })}
            />
          </div>
        </Card>

        {/* Voice Preferences */}
        <Card padding="md" className="space-y-4">
          <div className="flex items-center gap-2.5 border-b border-[var(--border-subtle)] pb-3">
            <Mic className="size-4.5 text-[var(--accent-primary)]" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-slate-50">Voice &amp; Audio</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Configure simulated assistant speech preferences
              </p>
            </div>
          </div>

          <div>
            <label htmlFor="pref-voice-style" className="block text-xs font-medium text-slate-200">
              Assistant voice profile
            </label>
            <select
              id="pref-voice-style"
              value={preferences.voiceStyle}
              onChange={(event) =>
                updatePreferences({
                  voiceStyle: event.target.value as AppPreferences['voiceStyle'],
                })
              }
              className="synapse-input mt-1.5"
            >
              <option value="Neural Calm">Neural Calm</option>
              <option value="Crisp Studio">Crisp Studio</option>
              <option value="Warm Companion">Warm Companion</option>
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="pref-speech-speed" className="font-medium text-slate-200">
                  Speech speed
                </label>
                <span className="font-mono text-emerald-300 tabular-nums">
                  {preferences.speechSpeed.toFixed(2)}x
                </span>
              </div>
              <input
                id="pref-speech-speed"
                type="range"
                min={0.75}
                max={1.5}
                step={0.05}
                value={preferences.speechSpeed}
                onChange={(event) =>
                  updatePreferences({ speechSpeed: Number(event.target.value) })
                }
                className="mt-2 synapse-range"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="pref-silence-delay" className="font-medium text-slate-200">
                  Silence auto-send
                </label>
                <span className="font-mono text-emerald-300 tabular-nums">
                  {preferences.silenceDelaySec.toFixed(1)}s
                </span>
              </div>
              <input
                id="pref-silence-delay"
                type="range"
                min={0.6}
                max={3.0}
                step={0.2}
                value={preferences.silenceDelaySec}
                onChange={(event) =>
                  updatePreferences({ silenceDelaySec: Number(event.target.value) })
                }
                className="mt-2 synapse-range"
              />
            </div>
          </div>

          <div className="space-y-4 border-t border-[var(--border-subtle)] pt-3">
            <ToggleSwitch
              label="Show conversation timestamps"
              description="Display 24-hour timestamps beneath assistant and user messages."
              checked={preferences.showTimestamps}
              onChange={(next) => updatePreferences({ showTimestamps: next })}
            />
            <ToggleSwitch
              label="Audio confirmation cues"
              description="Reserved preference for wake and completion chimes in native clients."
              checked={preferences.soundCues}
              onChange={(next) => updatePreferences({ soundCues: next })}
            />
          </div>
        </Card>

        {/* Notifications & Privacy */}
        <Card padding="md" className="space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
            <div className="flex items-center gap-2.5">
              <Bell className="size-4.5 text-[var(--accent-secondary)]" aria-hidden="true" />
              <div>
                <h2 className="text-base font-semibold text-slate-50">
                  Notifications &amp; Privacy
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Controls actually govern live toast notifications
                </p>
              </div>
            </div>
            <Button variant="secondary" size="sm" onClick={handleTestNotification}>
              Test Alert
            </Button>
          </div>

          <div className="space-y-4">
            <ToggleSwitch
              label="Show simulated action toasts"
              description="Display brief toast confirmations when triggering quick actions or pings."
              checked={preferences.activityToasts}
              onChange={(next) => updatePreferences({ activityToasts: next })}
            />
            <ToggleSwitch
              label="Security verification alerts"
              description="Show toast alerts for screen locks, activations, and revocations."
              checked={preferences.securityAlerts}
              onChange={(next) => updatePreferences({ securityAlerts: next })}
            />
            <ToggleSwitch
              label="Device offline alerts"
              description="Notify when a mock Windows or Android endpoint disconnects."
              checked={preferences.offlineAlerts}
              onChange={(next) => updatePreferences({ offlineAlerts: next })}
            />
            <ToggleSwitch
              label="Persist mock conversation locally"
              description="Store simulated chat messages in browser localStorage across reloads."
              checked={preferences.saveLocalHistory}
              onChange={(next) => updatePreferences({ saveLocalHistory: next })}
            />
          </div>
        </Card>
      </div>

      {/* Planned Integrations & Reset */}
      <Card padding="md">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-blue-400/30 bg-blue-500/12 text-blue-300">
              <Cpu className="size-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-50">
                Planned Platform Integrations
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                This frontend is structured around typed interfaces so future agents can plug in
                without redesigning components.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge variant="blue">Windows Desktop Agent · Planned</Badge>
                <Badge variant="purple">Android Companion App · Planned</Badge>
                <Badge variant="neutral">Encrypted Mesh Relay · Planned</Badge>
              </div>
            </div>
          </div>

          <Button
            variant="danger"
            size="md"
            onClick={() => setConfirmResetOpen(true)}
            className="shrink-0"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            <span>Reset Mock Data</span>
          </Button>
        </div>
      </Card>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset all mock data?"
        description="Restores default devices, activity entries, users, permissions, conversation history, and preferences."
        confirmLabel="Reset Everything"
        destructive
        onConfirm={() => {
          setConfirmResetOpen(false);
          resetMockData();
        }}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </>
  );
}
