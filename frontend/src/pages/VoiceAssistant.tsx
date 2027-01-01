import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, Volume2, VolumeX } from 'lucide-react';
import { Badge } from '../components/common/Badge';
import { Card } from '../components/common/Card';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { InfoBanner } from '../components/common/InfoBanner';
import { PageHeader } from '../components/common/PageHeader';
import { CommandCategories } from '../components/voice/CommandCategories';
import { ConversationPanel } from '../components/voice/ConversationPanel';
import { DeviceSelector } from '../components/voice/DeviceSelector';
import { VoiceOrb } from '../components/voice/VoiceOrb';
import { VoiceSettingsPanel } from '../components/voice/VoiceSettingsPanel';
import { useApp } from '../context/AppContext';
import { INITIAL_PREFERENCES, QUICK_VOICE_PROMPTS } from '../data/mockData';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import {
  useVoiceSimulation,
  type VoiceFeedbackEvent,
} from '../hooks/useVoiceSimulation';
import type { VoiceCommandCategoryId, VoiceState } from '../types';

const STATE_BADGE: Record<VoiceState, { label: string; variant: 'neutral' | 'blue' | 'purple' | 'success' }> = {
  idle: { label: 'Ready', variant: 'neutral' },
  listening: { label: 'Listening', variant: 'blue' },
  processing: { label: 'Processing', variant: 'purple' },
  speaking: { label: 'Responding', variant: 'success' },
};

export function VoiceAssistant() {
  useDocumentTitle('Voice Assistant');
  const {
    devices,
    conversation,
    setConversation,
    preferences,
    updatePreferences,
    toggleDeviceStatus,
    logActivity,
    clearConversation,
    notify,
  } = useApp();

  const [selectedTargetId, setSelectedTargetId] = useState<string>(() =>
    devices.some((d) => d.id === preferences.defaultDeviceId)
      ? preferences.defaultDeviceId
      : 'all',
  );
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [feedback, setFeedback] = useState<VoiceFeedbackEvent | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  // If a previously selected mock device was removed from Devices page, fall back gracefully
  useEffect(() => {
    if (selectedTargetId !== 'all' && !devices.some((d) => d.id === selectedTargetId)) {
      setSelectedTargetId('all');
    }
  }, [devices, selectedTargetId]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const showFeedback = useCallback(
    (event: VoiceFeedbackEvent, options?: { skipToast?: boolean }) => {
      setFeedback(event);
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = null;
      }
      if (event.type === 'success' || event.type === 'info') {
        feedbackTimerRef.current = window.setTimeout(() => {
          setFeedback((prev) => (prev === event ? null : prev));
        }, 5500);
      }
      if (!options?.skipToast) {
        notify({
          title: event.title,
          description: event.description,
          variant: event.type,
          kind: 'system',
        });
      }
    },
    [notify],
  );

  const selectedDevice = useMemo(
    () => (selectedTargetId !== 'all' ? devices.find((d) => d.id === selectedTargetId) : undefined),
    [devices, selectedTargetId],
  );
  const reachableCount = useMemo(
    () => devices.filter((d) => d.status !== 'offline').length,
    [devices],
  );
  const targetOffline =
    (selectedDevice ? selectedDevice.status === 'offline' : reachableCount === 0);
  const targetLabel = selectedDevice ? selectedDevice.name : 'All Online Devices';

  const voicePrefs = useMemo(
    () => ({
      voiceLanguage: preferences.voiceLanguage,
      voiceStyle: preferences.voiceStyle,
      speechSpeed: preferences.speechSpeed,
      voiceResponsesEnabled: preferences.voiceResponsesEnabled,
    }),
    [
      preferences.voiceLanguage,
      preferences.voiceStyle,
      preferences.speechSpeed,
      preferences.voiceResponsesEnabled,
    ],
  );

  const {
    voiceState,
    liveTranscript,
    messages,
    toggleMicrophone,
    stopSimulation,
    sendTextPrompt,
    previewVoice,
  } = useVoiceSimulation({
    messages: conversation,
    setMessages: setConversation,
    devices,
    selectedTargetId,
    voicePreferences: voicePrefs,
    onActivityLog: logActivity,
    onFeedback: showFeedback,
  });

  const handleToggleVoiceResponses = () => {
    const next = !preferences.voiceResponsesEnabled;
    updatePreferences({ voiceResponsesEnabled: next });
    showFeedback({
      type: 'info',
      title: next ? 'Simulated voice responses enabled' : 'Voice responses muted',
      description: next
        ? `${preferences.voiceStyle} speaking state will animate on replies.`
        : 'Assistant replies will appear as text only.',
    });
  };

  const handleReconnectDevice = (deviceId: string) => {
    const target = devices.find((d) => d.id === deviceId);
    toggleDeviceStatus(deviceId);
    if (target) {
      showFeedback(
        {
          type: 'success',
          title: `${target.name} reconnected (mock)`,
          description: 'Ready to receive simulated voice commands.',
        },
        { skipToast: true },
      );
    }
  };

  const handleInsertCommand = (command: string) => {
    setDraft(command);
    inputRef.current?.focus();
    inputRef.current?.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'center',
    });
  };

  const handleRunCategoryCommand = (command: string, categoryId: VoiceCommandCategoryId) => {
    sendTextPrompt(command, categoryId);
  };

  const handleResetVoiceSettings = () => {
    updatePreferences({
      voiceLanguage: INITIAL_PREFERENCES.voiceLanguage,
      voiceStyle: INITIAL_PREFERENCES.voiceStyle,
      speechSpeed: INITIAL_PREFERENCES.speechSpeed,
      voiceResponsesEnabled: INITIAL_PREFERENCES.voiceResponsesEnabled,
    });
    showFeedback({
      type: 'success',
      title: 'Voice settings restored',
      description: 'Language, voice profile, speed, and response output reset to defaults.',
    });
  };

  const stateBadge = STATE_BADGE[voiceState];

  return (
    <>
      <PageHeader
        eyebrow="Neural Interface"
        title="Voice Assistant"
        description="Interactive simulated voice console for Windows and Android commands, category routing, device selection, and voice preferences."
        actions={
          <>
            <Badge variant={stateBadge.variant}>{stateBadge.label}</Badge>
            <Badge variant={preferences.voiceResponsesEnabled ? 'success' : 'warning'}>
              {preferences.voiceResponsesEnabled ? (
                <Volume2 className="size-3.5" aria-hidden="true" />
              ) : (
                <VolumeX className="size-3.5" aria-hidden="true" />
              )}
              <span>{preferences.voiceResponsesEnabled ? 'Voice On' : 'Text Only'}</span>
            </Badge>
            <Badge variant="purple">
              <Sparkles className="size-3.5" aria-hidden="true" />
              <span>Simulated Mode</span>
            </Badge>
          </>
        }
      />

      <InfoBanner tone="blue">
        Microphone capture, speech output, and AI responses are simulated locally for this
        prototype. No audio leaves your browser, no real voice recognition API is called, and no
        Windows or Android actions are executed.
      </InfoBanner>

      {/* Primary Workspace: Device + Mic Stage | Conversation */}
      <div className="grid grid-cols-1 items-stretch gap-6 xl:grid-cols-12">
        <div className="flex flex-col gap-5 xl:col-span-5">
          <DeviceSelector
            devices={devices}
            selectedTargetId={selectedTargetId}
            onSelectTarget={(nextId) => {
              setSelectedTargetId(nextId);
              setFeedback(null);
            }}
            onReconnectDevice={handleReconnectDevice}
          />

          <Card
            glass
            padding="lg"
            className="relative flex flex-1 flex-col justify-center overflow-hidden"
          >
            <VoiceOrb
              state={voiceState}
              liveTranscript={liveTranscript}
              voiceLanguage={preferences.voiceLanguage}
              speechSpeed={preferences.speechSpeed}
              voiceResponsesEnabled={preferences.voiceResponsesEnabled}
              targetOffline={targetOffline}
              onToggle={toggleMicrophone}
              onStop={stopSimulation}
              onToggleVoiceResponses={handleToggleVoiceResponses}
            />
          </Card>
        </div>

        <div className="xl:col-span-7">
          <ConversationPanel
            messages={messages}
            voiceState={voiceState}
            showTimestamps={preferences.showTimestamps}
            voiceResponsesEnabled={preferences.voiceResponsesEnabled}
            targetLabel={targetLabel}
            targetOffline={targetOffline}
            draft={draft}
            onDraftChange={setDraft}
            inputRef={inputRef}
            feedback={feedback}
            onDismissFeedback={() => setFeedback(null)}
            onSend={(text) => sendTextPrompt(text)}
            onRetryCommand={(text) => sendTextPrompt(text)}
            onStartMic={toggleMicrophone}
            onRunSample={() => sendTextPrompt(QUICK_VOICE_PROMPTS[0])}
            onRequestClear={() => setConfirmClearOpen(true)}
          />
        </div>
      </div>

      {/* Secondary Workspace: Command Categories | Voice Settings */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <CommandCategories
            onRunCommand={handleRunCategoryCommand}
            onInsertCommand={handleInsertCommand}
          />
        </div>

        <div className="xl:col-span-4">
          <VoiceSettingsPanel
            preferences={voicePrefs}
            voiceState={voiceState}
            onUpdate={updatePreferences}
            onPreviewVoice={previewVoice}
            onResetDefaults={handleResetVoiceSettings}
          />
        </div>
      </div>

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear conversation?"
        description="This removes all simulated messages from your conversation history and shows the empty state."
        confirmLabel="Clear Transcript"
        destructive
        onConfirm={() => {
          setConfirmClearOpen(false);
          stopSimulation();
          clearConversation();
          showFeedback(
            {
              type: 'info',
              title: 'Conversation history cleared',
              description: 'Tap the microphone or type a command to begin again.',
            },
            { skipToast: true },
          );
        }}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </>
  );
}
