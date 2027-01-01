import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Badge } from '../components/common/Badge';
import { Card } from '../components/common/Card';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { InfoBanner } from '../components/common/InfoBanner';
import { PageHeader } from '../components/common/PageHeader';
import { ConversationPanel } from '../components/voice/ConversationPanel';
import { VoiceOrb } from '../components/voice/VoiceOrb';
import { useApp } from '../context/AppContext';
import { QUICK_VOICE_PROMPTS } from '../data/mockData';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useVoiceSimulation } from '../hooks/useVoiceSimulation';

export function VoiceAssistant() {
  useDocumentTitle('Voice Assistant');
  const {
    devices,
    conversation,
    setConversation,
    preferences,
    logActivity,
    clearConversation,
  } = useApp();

  const [selectedTargetId, setSelectedTargetId] = useState<string>('all');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const {
    voiceState,
    liveTranscript,
    messages,
    toggleMicrophone,
    stopSimulation,
    sendTextPrompt,
  } = useVoiceSimulation({
    messages: conversation,
    setMessages: setConversation,
    devices,
    selectedTargetId,
    onActivityLog: logActivity,
  });

  return (
    <>
      <PageHeader
        eyebrow="Neural Interface"
        title="Voice Assistant"
        description="Preview hands-free cross-device commands using simulated microphone input and contextual mock responses."
        actions={
          <Badge variant="purple">
            <Sparkles className="size-3.5" aria-hidden="true" />
            <span>Simulated Mode</span>
          </Badge>
        }
      />

      <InfoBanner tone="blue">
        Microphone capture and AI responses are simulated locally for this prototype. No audio
        leaves your browser and no real Windows or Android device actions are executed.
      </InfoBanner>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Microphone Control Stage */}
        <Card
          glass
          padding="lg"
          className="relative flex flex-col justify-between gap-6 overflow-hidden xl:col-span-5"
        >
          <div className="flex flex-col gap-1">
            <label htmlFor="target-device-select" className="text-xs font-medium text-slate-300">
              Target device context
            </label>
            <select
              id="target-device-select"
              value={selectedTargetId}
              onChange={(event) => setSelectedTargetId(event.target.value)}
              className="synapse-input mt-1"
            >
              <option value="all">All Online Devices (Mesh Auto-Route)</option>
              {devices.map((device) => (
                <option key={device.id} value={device.id}>
                  {device.name} — {device.platform === 'windows' ? 'Windows' : 'Android'} ({device.status})
                </option>
              ))}
            </select>
          </div>

          <div className="py-1">
            <VoiceOrb
              state={voiceState}
              liveTranscript={liveTranscript}
              onToggle={toggleMicrophone}
              onStop={stopSimulation}
            />
          </div>

          <div>
            <p className="text-xs font-medium text-slate-300">Try a simulated prompt</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {QUICK_VOICE_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendTextPrompt(prompt)}
                  className="min-h-8 rounded-full border border-[var(--border-default)] bg-[#071411]/86 px-3 py-1.5 text-left text-xs text-slate-200 transition-colors hover:border-emerald-300/45 hover:bg-[#0e221c] hover:text-white"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        </Card>

        {/* Right Conversation Area */}
        <div className="xl:col-span-7">
          <ConversationPanel
            messages={messages}
            voiceState={voiceState}
            showTimestamps={preferences.showTimestamps}
            onSend={sendTextPrompt}
            onRequestClear={() => setConfirmClearOpen(true)}
          />
        </div>
      </div>

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear conversation?"
        description="This removes the current simulated transcript from your local preview."
        confirmLabel="Clear Transcript"
        destructive
        onConfirm={() => {
          setConfirmClearOpen(false);
          clearConversation();
        }}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </>
  );
}
