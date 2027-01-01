import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Info,
  Loader2,
  MessageSquareDashed,
  Mic,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  User,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { VoiceFeedbackEvent } from '../../hooks/useVoiceSimulation';
import type { VoiceMessage, VoiceState } from '../../types';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';

interface ConversationPanelProps {
  messages: VoiceMessage[];
  voiceState: VoiceState;
  showTimestamps: boolean;
  voiceResponsesEnabled: boolean;
  targetLabel: string;
  targetOffline?: boolean;
  draft: string;
  onDraftChange: (next: string) => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
  feedback: VoiceFeedbackEvent | null;
  onDismissFeedback: () => void;
  onSend: (text: string) => boolean;
  onRetryCommand: (text: string) => void;
  onStartMic: () => void;
  onRunSample: () => void;
  onRequestClear: () => void;
}

const feedbackStyles = {
  success: {
    box: 'border-emerald-400/35 bg-emerald-500/10 text-emerald-100',
    Icon: CheckCircle2,
    iconColor: 'text-emerald-300',
  },
  error: {
    box: 'border-rose-400/40 bg-rose-500/12 text-rose-100',
    Icon: AlertCircle,
    iconColor: 'text-rose-300',
  },
  warning: {
    box: 'border-amber-400/35 bg-amber-500/10 text-amber-100',
    Icon: AlertTriangle,
    iconColor: 'text-amber-300',
  },
  info: {
    box: 'border-blue-400/30 bg-blue-500/10 text-blue-100',
    Icon: Info,
    iconColor: 'text-blue-300',
  },
} as const;

export function ConversationPanel({
  messages,
  voiceState,
  showTimestamps,
  voiceResponsesEnabled,
  targetLabel,
  targetOffline = false,
  draft,
  onDraftChange,
  inputRef,
  feedback,
  onDismissFeedback,
  onSend,
  onRetryCommand,
  onStartMic,
  onRunSample,
  onRequestClear,
}: ConversationPanelProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const { notify } = useApp();

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    endRef.current?.scrollIntoView({
      behavior: prefersReduced ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [messages.length, voiceState]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft.trim()) {
      setValidationError('Please enter a command or choose one from Command Categories.');
      inputRef.current?.focus();
      return;
    }
    setValidationError(null);
    const sent = onSend(draft);
    if (sent) {
      onDraftChange('');
    }
  };

  const handleCopy = async (msg: VoiceMessage) => {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedId(msg.id);
      notify({
        title: 'Copied message',
        description: 'Message text copied to clipboard.',
        variant: 'success',
        kind: 'system',
      });
      window.setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 1500);
    } catch {
      notify({
        title: 'Clipboard unavailable',
        description: 'Copy permission was blocked in this browser preview.',
        variant: 'warning',
        kind: 'system',
      });
    }
  };

  const isProcessing = voiceState === 'processing';
  const isSpeaking = voiceState === 'speaking';

  return (
    <div className="flex h-full min-h-[34rem] flex-col overflow-hidden rounded-2xl surface-card">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-3.5 sm:px-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-slate-50">Conversation History</h2>
            <span className="rounded-full border border-[var(--border-subtle)] bg-[#071512] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
              {messages.length}
            </span>
            {isSpeaking && voiceResponsesEnabled && (
              <Badge variant="success">
                <span className="size-1.5 rounded-full bg-emerald-300 animate-pulse" aria-hidden="true" />
                <span>Responding</span>
              </Badge>
            )}
          </div>
          <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
            Target: <span className={targetOffline ? 'text-rose-300' : 'text-[var(--text-secondary)]'}>{targetLabel}</span>
            {targetOffline ? ' (offline)' : ''} · Simulated transcript
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={onRequestClear}
          disabled={messages.length === 0}
          aria-label="Clear conversation history"
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Clear</span>
        </Button>
      </div>

      {/* Inline Feedback Bar (success / error / warning / info) */}
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`mx-4 mt-3 flex items-start justify-between gap-2.5 rounded-xl border px-3 py-2 text-xs sm:mx-5 ${feedbackStyles[feedback.type].box}`}
        >
          <div className="flex min-w-0 items-start gap-2">
            {(() => {
              const Icon = feedbackStyles[feedback.type].Icon;
              return (
                <Icon
                  className={`mt-0.5 size-4 shrink-0 ${feedbackStyles[feedback.type].iconColor}`}
                  aria-hidden="true"
                />
              );
            })()}
            <div className="min-w-0">
              <p className="font-semibold">{feedback.title}</p>
              {feedback.description && (
                <p className="mt-0.5 leading-relaxed opacity-90">{feedback.description}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onDismissFeedback}
            aria-label="Dismiss status message"
            className="inline-flex min-h-6 min-w-6 shrink-0 items-center justify-center rounded-md opacity-75 transition-opacity hover:opacity-100"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Scrollable Messages Area */}
      <div
        className="panel-scroll min-h-[19rem] flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-5 max-h-[30rem] xl:max-h-[42rem]"
        aria-live="polite"
      >
        {messages.length === 0 && !isProcessing ? (
          <div className="flex h-full min-h-[18rem] flex-col items-center justify-center px-4 py-8 text-center">
            <div className="flex size-14 items-center justify-center rounded-2xl border border-emerald-300/25 bg-[#071512] text-[var(--accent-secondary)]">
              <MessageSquareDashed className="size-7" aria-hidden="true" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-slate-100">
              No conversation history yet
            </h3>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[var(--text-muted)]">
              Start a simulated voice command, type a prompt below, or pick an example from
              Command Categories to test cross-device workflows.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <Button variant="primary" size="sm" onClick={onStartMic}>
                <Mic className="size-3.5" aria-hidden="true" />
                <span>Start Voice Command</span>
              </Button>
              <Button variant="secondary" size="sm" onClick={onRunSample}>
                <Sparkles className="size-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                <span>Run Sample Prompt</span>
              </Button>
            </div>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const isUser = msg.role === 'user';
            const isError = msg.status === 'error';
            const isWarning = msg.status === 'warning';
            const actionStatus = msg.simulatedAction?.status;
            const prevUserText =
              isError && idx > 0 && messages[idx - 1]?.role === 'user'
                ? messages[idx - 1].text
                : null;

            return (
              <div
                key={msg.id}
                className={`animate-enter flex gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
              >
                <div
                  className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl border ${
                    isUser
                      ? 'border-blue-400/35 bg-blue-500/15 text-blue-200'
                      : isError
                        ? 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                        : isWarning
                          ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                          : 'border-purple-400/35 bg-purple-500/15 text-purple-200'
                  }`}
                  aria-hidden="true"
                >
                  {isUser ? (
                    <User className="size-4" />
                  ) : isError ? (
                    <AlertTriangle className="size-4" />
                  ) : (
                    <Sparkles className="size-4" />
                  )}
                </div>

                <div
                  className={`flex max-w-[88%] flex-col gap-1.5 sm:max-w-[85%] ${
                    isUser ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`rounded-2xl border px-4 py-3 text-sm leading-relaxed ${
                      isUser
                        ? 'rounded-tr-sm border-blue-300/25 bg-gradient-to-br from-blue-600/90 to-indigo-600/90 text-white'
                        : isError
                          ? 'rounded-tl-sm border-rose-400/35 bg-rose-950/35 text-rose-50'
                          : isWarning
                            ? 'rounded-tl-sm border-amber-400/30 bg-[#181409]/70 text-amber-50'
                            : 'rounded-tl-sm border-[var(--border-subtle)] bg-[#091714]/90 text-slate-100'
                    }`}
                  >
                    <p>{msg.text}</p>

                    {msg.simulatedAction && (
                      <div
                        className={`mt-3 rounded-xl border p-2.5 ${
                          actionStatus === 'failed'
                            ? 'border-rose-400/35 bg-rose-950/45'
                            : actionStatus === 'queued'
                              ? 'border-amber-400/30 bg-[#0d110a]/80'
                              : 'border-emerald-300/25 bg-[#040c0a]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          {actionStatus === 'failed' ? (
                            <AlertCircle
                              className="size-3.5 shrink-0 text-rose-300"
                              aria-hidden="true"
                            />
                          ) : actionStatus === 'queued' ? (
                            <Clock3
                              className="size-3.5 shrink-0 text-amber-300"
                              aria-hidden="true"
                            />
                          ) : (
                            <CheckCircle2
                              className="size-3.5 shrink-0 text-emerald-300"
                              aria-hidden="true"
                            />
                          )}
                          <p
                            className={`text-xs font-medium ${
                              actionStatus === 'failed'
                                ? 'text-rose-200'
                                : actionStatus === 'queued'
                                  ? 'text-amber-200'
                                  : 'text-purple-200'
                            }`}
                          >
                            {msg.simulatedAction.label}
                          </p>
                        </div>
                        <p className="mt-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                          {msg.simulatedAction.detail}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 px-1">
                    {showTimestamps && (
                      <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                        {msg.timestamp}
                      </span>
                    )}
                    {msg.intent && (
                      <Badge
                        variant={
                          isError ? 'danger' : isWarning ? 'warning' : 'purple'
                        }
                      >
                        {msg.intent}
                      </Badge>
                    )}
                    {msg.targetDevice && (
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {msg.targetDevice}
                      </span>
                    )}
                    {msg.voiceDelivered === false && !isError && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                        <VolumeX className="size-3" aria-hidden="true" />
                        <span>Text only</span>
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopy(msg)}
                      aria-label={copiedId === msg.id ? 'Message copied' : 'Copy message'}
                      className="inline-flex min-h-6 min-w-6 items-center justify-center rounded-md text-slate-400 hover:bg-[#0f2620] hover:text-slate-100"
                    >
                      {copiedId === msg.id ? (
                        <Check className="size-3.5 text-emerald-300" aria-hidden="true" />
                      ) : (
                        <Copy className="size-3.5" aria-hidden="true" />
                      )}
                    </button>
                    {isUser && (
                      <button
                        type="button"
                        onClick={() => onRetryCommand(msg.text)}
                        title="Re-run command"
                        aria-label={`Re-run command: ${msg.text}`}
                        className="inline-flex min-h-6 min-w-6 items-center justify-center rounded-md text-slate-400 hover:bg-[#0f2620] hover:text-slate-100"
                      >
                        <RotateCcw className="size-3" aria-hidden="true" />
                      </button>
                    )}
                    {prevUserText && (
                      <button
                        type="button"
                        onClick={() => onRetryCommand(prevUserText)}
                        className="inline-flex min-h-6 items-center gap-1 rounded-md border border-rose-400/35 bg-rose-500/12 px-2 py-0.5 text-[11px] font-medium text-rose-200 transition-colors hover:bg-rose-500/20"
                      >
                        <RotateCcw className="size-3" aria-hidden="true" />
                        <span>Retry</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}

        {/* Processing / Loading Indicator */}
        {isProcessing && (
          <div className="animate-enter flex items-center gap-3">
            <div
              className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-purple-400/35 bg-purple-500/15 text-purple-200"
              aria-hidden="true"
            >
              <Loader2 className="size-4 animate-spin" />
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[#091714]/90 px-4 py-3">
              <span className="size-2 rounded-full bg-blue-400 typing-dot typing-dot-active" />
              <span
                className="size-2 rounded-full bg-indigo-400 typing-dot typing-dot-active"
                style={{ animationDelay: '160ms' }}
              />
              <span
                className="size-2 rounded-full bg-purple-400 typing-dot typing-dot-active"
                style={{ animationDelay: '320ms' }}
              />
              <span className="ml-2 text-xs text-[var(--text-muted)]">
                Processing command for {targetLabel}…
              </span>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Command Input Form */}
      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-2 border-t border-[var(--border-subtle)] bg-[#040c0b]/85 p-3.5 sm:p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <label
            htmlFor="voice-text-input"
            className="text-xs font-medium text-[var(--text-secondary)]"
          >
            Command input
          </label>
          <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
            {targetOffline && (
              <span className="inline-flex items-center gap-1 font-medium text-rose-300">
                <WifiOff className="size-3" aria-hidden="true" />
                <span>Offline target</span>
              </span>
            )}
            <span className="hidden sm:inline">Press Enter to send</span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative flex-1">
            <input
              ref={inputRef}
              id="voice-text-input"
              type="text"
              value={draft}
              onChange={(event) => {
                onDraftChange(event.target.value);
                if (validationError) setValidationError(null);
              }}
              aria-invalid={Boolean(validationError)}
              aria-describedby={validationError ? 'voice-input-error' : undefined}
              placeholder={
                targetOffline
                  ? `Type a command to test offline handling for ${targetLabel}…`
                  : 'e.g. Open VS Code on Atlas Workstation…'
              }
              className={`synapse-input min-h-11 pr-9 ${
                validationError ? 'border-rose-400/60' : ''
              }`}
            />
            {draft.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onDraftChange('');
                  setValidationError(null);
                  inputRef.current?.focus();
                }}
                aria-label="Clear command input"
                className="absolute top-1/2 right-2 inline-flex min-h-7 min-w-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-[#102620] hover:text-white"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
          <Button
            type="submit"
            variant="primary"
            size="md"
            aria-label={isProcessing ? 'Processing command' : 'Send command'}
            className="min-h-11 shrink-0"
          >
            {isProcessing ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="size-4" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{isProcessing ? 'Sending…' : 'Send'}</span>
          </Button>
        </div>

        {validationError && (
          <p
            id="voice-input-error"
            role="alert"
            className="flex items-center gap-1.5 px-0.5 text-xs text-rose-300"
          >
            <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{validationError}</span>
          </p>
        )}
      </form>
    </div>
  );
}
