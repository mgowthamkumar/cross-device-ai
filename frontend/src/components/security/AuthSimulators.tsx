import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Fingerprint,
  Loader2,
  Mic,
  RotateCcw,
} from 'lucide-react';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { Card } from '../common/Card';

type SimState = 'idle' | 'scanning' | 'verified' | 'failed';

interface AuthSimulatorsProps {
  activeUserName: string;
  onResult: (method: string, success: boolean) => void;
}

export function AuthSimulators({ activeUserName, onResult }: AuthSimulatorsProps) {
  const [fpState, setFpState] = useState<SimState>('idle');
  const [fpFailPreview, setFpFailPreview] = useState(false);

  const [voiceState, setVoiceState] = useState<SimState>('idle');
  const [voiceFailPreview, setVoiceFailPreview] = useState(false);

  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const runFingerprintSim = () => {
    if (fpState === 'scanning') return;
    setFpState('scanning');
    const timer = window.setTimeout(() => {
      const ok = !fpFailPreview;
      setFpState(ok ? 'verified' : 'failed');
      onResult('Mock Fingerprint Scan', ok);
    }, 1250);
    timersRef.current.push(timer);
  };

  const runVoiceSim = () => {
    if (voiceState === 'scanning') return;
    setVoiceState('scanning');
    const timer = window.setTimeout(() => {
      const ok = !voiceFailPreview;
      setVoiceState(ok ? 'verified' : 'failed');
      onResult('Mock Voiceprint Check', ok);
    }, 1500);
    timersRef.current.push(timer);
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Mock Fingerprint Simulator */}
      <Card glass padding="md" className="flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-blue-400/35 bg-blue-500/12 text-blue-300">
                <Fingerprint className="size-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-50">
                  Fingerprint Authentication (Mock)
                </h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Simulated UI preview — no biometric scanner used
                </p>
              </div>
            </div>
            <Badge
              variant={
                fpState === 'verified'
                  ? 'success'
                  : fpState === 'failed'
                    ? 'danger'
                    : fpState === 'scanning'
                      ? 'blue'
                      : 'neutral'
              }
            >
              {fpState === 'idle' && 'Idle'}
              {fpState === 'scanning' && 'Scanning…'}
              {fpState === 'verified' && 'Simulated Match'}
              {fpState === 'failed' && 'No Match'}
            </Badge>
          </div>

          <div className="flex flex-col items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/85 px-4 py-6 text-center">
            <div
              className={`flex size-18 items-center justify-center rounded-full border transition-all duration-300 ${
                fpState === 'scanning'
                  ? 'border-blue-400/65 bg-blue-500/18 text-blue-200 animate-pulse'
                  : fpState === 'verified'
                    ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-300'
                    : fpState === 'failed'
                      ? 'border-rose-400/60 bg-rose-500/15 text-rose-300'
                      : 'border-[var(--border-default)] bg-[#071512] text-slate-300'
              }`}
              aria-hidden="true"
            >
              {fpState === 'scanning' ? (
                <Loader2 className="size-8 animate-spin" />
              ) : fpState === 'verified' ? (
                <CheckCircle2 className="size-8" />
              ) : fpState === 'failed' ? (
                <AlertCircle className="size-8" />
              ) : (
                <Fingerprint className="size-8" />
              )}
            </div>
            <p className="mt-3 text-xs font-medium text-slate-100" aria-live="polite">
              {fpState === 'idle' && `Simulate fingerprint check for ${activeUserName}`}
              {fpState === 'scanning' && 'Analyzing simulated biometric ridge pattern…'}
              {fpState === 'verified' && 'Simulated fingerprint accepted (no real hardware scanned).'}
              {fpState === 'failed' && 'Simulated fingerprint rejected (preview failure state).'}
            </p>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={fpFailPreview}
              onChange={(event) => setFpFailPreview(event.target.checked)}
              className="size-4 accent-[var(--accent-primary)]"
            />
            <span>Simulate mismatch / failure outcome</span>
          </label>
        </div>

        <div className="flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-3">
          <Button
            variant="primary"
            size="sm"
            onClick={runFingerprintSim}
            disabled={fpState === 'scanning'}
            className="flex-1"
          >
            <Fingerprint className="size-3.5" aria-hidden="true" />
            <span>{fpState === 'scanning' ? 'Scanning…' : 'Simulate Scan'}</span>
          </Button>
          {fpState !== 'idle' && (
            <Button variant="ghost" size="sm" onClick={() => setFpState('idle')}>
              <RotateCcw className="size-3.5" aria-hidden="true" />
              <span>Reset</span>
            </Button>
          )}
        </div>
      </Card>

      {/* Mock Voice Authentication Simulator */}
      <Card glass padding="md" className="flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-purple-400/35 bg-purple-500/12 text-purple-300">
                <Mic className="size-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-50">
                  Voice Authentication (Mock)
                </h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Simulated UI preview — no microphone or voiceprint used
                </p>
              </div>
            </div>
            <Badge
              variant={
                voiceState === 'verified'
                  ? 'success'
                  : voiceState === 'failed'
                    ? 'danger'
                    : voiceState === 'scanning'
                      ? 'purple'
                      : 'neutral'
              }
            >
              {voiceState === 'idle' && 'Idle'}
              {voiceState === 'scanning' && 'Matching…'}
              {voiceState === 'verified' && 'Simulated Match'}
              {voiceState === 'failed' && 'Rejected'}
            </Badge>
          </div>

          <div className="flex flex-col items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[#040c0b]/85 px-4 py-6 text-center">
            <div className="flex h-18 items-center justify-center gap-1.5" aria-hidden="true">
              {[22, 34, 48, 30, 52, 38, 24].map((height, idx) => (
                <span
                  key={idx}
                  style={{
                    height: `${height}px`,
                    animationDelay: `${idx * 95}ms`,
                  }}
                  className={`w-1.5 rounded-full wave-bar transition-colors ${
                    voiceState === 'scanning'
                      ? 'bg-gradient-to-t from-purple-500 to-cyan-300 wave-bar-active'
                      : voiceState === 'verified'
                        ? 'bg-emerald-400'
                        : voiceState === 'failed'
                          ? 'bg-rose-400'
                          : 'bg-slate-600/70'
                  }`}
                />
              ))}
            </div>
            <p className="mt-3 text-xs font-medium text-slate-100" aria-live="polite">
              {voiceState === 'idle' && 'Passphrase preview: "Verify my Synapse identity"'}
              {voiceState === 'scanning' && 'Comparing simulated speaker cadence…'}
              {voiceState === 'verified' && 'Simulated voiceprint matched (no audio captured).'}
              {voiceState === 'failed' && 'Simulated voiceprint mismatch (preview failure state).'}
            </p>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={voiceFailPreview}
              onChange={(event) => setVoiceFailPreview(event.target.checked)}
              className="size-4 accent-[var(--accent-primary)]"
            />
            <span>Simulate mismatch / failure outcome</span>
          </label>
        </div>

        <div className="flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-3">
          <Button
            variant="primary"
            size="sm"
            onClick={runVoiceSim}
            disabled={voiceState === 'scanning'}
            className="flex-1"
          >
            <Mic className="size-3.5" aria-hidden="true" />
            <span>{voiceState === 'scanning' ? 'Matching…' : 'Simulate Voice Check'}</span>
          </Button>
          {voiceState !== 'idle' && (
            <Button variant="ghost" size="sm" onClick={() => setVoiceState('idle')}>
              <RotateCcw className="size-3.5" aria-hidden="true" />
              <span>Reset</span>
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
