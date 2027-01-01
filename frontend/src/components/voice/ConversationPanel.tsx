import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Send, Sparkles, Trash2, User, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { VoiceMessage, VoiceState } from '../../types';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';

interface ConversationPanelProps {
  messages: VoiceMessage[];
  voiceState: VoiceState;
  showTimestamps: boolean;
  onSend: (text: string) => void;
  onRequestClear: () => void;
}

export function ConversationPanel({
  messages,
  voiceState,
  showTimestamps,
  onSend,
  onRequestClear,
}: ConversationPanelProps) {
  const [draft, setDraft] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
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
    if (!draft.trim()) return;
    onSend(draft);
    setDraft('');
  };

  const handleCopy = async (msg: VoiceMessage) => {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedId(msg.id);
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

  return (
    <div className="flex h-full min-h-[30rem] flex-col rounded-2xl surface-card overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-slate-50">Conversation History</h2>
            <span className="rounded-full border border-[var(--border-subtle)] bg-[#071512] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
              {messages.length}
            </span>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Simulated transcript · local mock assistant
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={onRequestClear}
          aria-label="Clear conversation history"
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Clear</span>
        </Button>
      </div>

      <div
        className="panel-scroll flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-5"
        style={{ maxBlockSize: '28rem' }}
        aria-live="polite"
      >
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`animate-enter flex gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
            >
              <div
                className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl border ${
                  isUser
                    ? 'border-blue-400/35 bg-blue-500/15 text-blue-200'
                    : 'border-purple-400/35 bg-purple-500/15 text-purple-200'
                }`}
                aria-hidden="true"
              >
                {isUser ? <User className="size-4" /> : <Sparkles className="size-4" />}
              </div>

              <div className={`flex max-w-[85%] flex-col gap-1.5 ${isUser ? 'items-end' : 'items-start'}`}>
                <div
                  className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    isUser
                      ? 'bg-gradient-to-br from-blue-600/90 to-indigo-600/90 text-white border border-blue-300/25 rounded-tr-sm'
                      : 'bg-[#091714]/90 text-slate-100 border border-[var(--border-subtle)] rounded-tl-sm'
                  }`}
                >
                  <p>{msg.text}</p>

                  {msg.simulatedAction && (
                    <div className="mt-3 rounded-xl border border-emerald-300/25 bg-[#040c0a] p-2.5">
                      <p className="text-xs font-medium text-purple-200">
                        {msg.simulatedAction.label}
                      </p>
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
                  {msg.intent && <Badge variant="purple">{msg.intent}</Badge>}
                  {msg.targetDevice && (
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {msg.targetDevice}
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
                </div>
              </div>
            </div>
          );
        })}

        {voiceState === 'processing' && (
          <div className="flex items-center gap-3">
            <div
              className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-purple-400/35 bg-purple-500/15 text-purple-200"
              aria-hidden="true"
            >
              <Sparkles className="size-4" />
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
              <span className="ml-2 text-xs text-[var(--text-muted)]">Processing intent…</span>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-2 border-t border-[var(--border-subtle)] bg-[#040c0b]/85 p-3.5"
      >
        <div className="flex items-center justify-between gap-2 px-0.5">
          <label htmlFor="voice-text-input" className="text-xs font-medium text-[var(--text-secondary)]">
            Command input
          </label>
          <span className="hidden text-[11px] text-[var(--text-muted)] sm:inline">
            Press Enter to send simulated prompt
          </span>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="relative flex-1">
            <input
              ref={inputRef}
              id="voice-text-input"
              type="text"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="e.g. Check battery on all Android devices…"
              className="synapse-input min-h-11 pr-9"
            />
            {draft.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setDraft('');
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
            disabled={!draft.trim()}
            aria-label="Send command"
            className="min-h-11 shrink-0"
          >
            <Send className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">Send</span>
          </Button>
        </div>
      </form>
    </div>
  );
}
