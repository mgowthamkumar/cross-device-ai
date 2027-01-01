import { useCallback, useEffect, useRef, useState } from 'react';
import type { ActivityCategory, Device, VoiceMessage, VoiceState } from '../types';

function formatNow(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

interface SimulatedResponse {
  text: string;
  intent: string;
  targetDevice: string;
  actionLabel: string;
  actionDetail: string;
  category: ActivityCategory;
}

function buildSimulatedReply(
  prompt: string,
  selectedTarget: string,
  devices: Device[],
): SimulatedResponse {
  const lower = prompt.toLowerCase();
  const androidDevices = devices.filter((d) => d.platform === 'android');
  const onlineAndroid = androidDevices.filter((d) => d.status !== 'offline');
  const targetObj = devices.find((d) => d.id === selectedTarget);
  const fallbackTarget = targetObj?.name ?? 'All Online Devices';

  if (lower.includes('clipboard')) {
    const dest =
      lower.includes('pixel') ? 'Pixel 9 Pro' : lower.includes('tab') ? 'Galaxy Tab S10' : fallbackTarget;
    return {
      text: `Clipboard payload staged for ${dest} (simulated). No real system clipboard data was read or transmitted.`,
      intent: 'Clipboard Sync',
      targetDevice: dest,
      actionLabel: 'Clipboard sync simulated',
      actionDetail: `Origin: Web Console -> Destination: ${dest}`,
      category: 'clipboard',
    };
  }

  if (lower.includes('music') || lower.includes('pause') || lower.includes('media')) {
    const dest =
      lower.includes('atlas') || lower.includes('windows') || lower.includes('pc')
        ? 'Atlas Workstation'
        : fallbackTarget;
    return {
      text: `Media playback pause signal simulated for ${dest}. Ready to bind to native Windows SMTC or Android MediaSession later.`,
      intent: 'Media Control',
      targetDevice: dest,
      actionLabel: 'Media command simulated',
      actionDetail: `Action: Pause playback -> Target: ${dest}`,
      category: 'voice',
    };
  }

  if (lower.includes('battery')) {
    const report =
      androidDevices
        .map(
          (d) =>
            `${d.name}: ${d.batteryPercent ?? 100}% (${d.status}${d.isCharging ? ', charging' : ''})`,
        )
        .join(' · ') || 'No Android devices registered.';
    return {
      text: `Here is the simulated battery snapshot for ${androidDevices.length} Android device${androidDevices.length === 1 ? '' : 's'} (${onlineAndroid.length} reachable): ${report}.`,
      intent: 'Device Telemetry',
      targetDevice: 'Android Fleet',
      actionLabel: 'Battery snapshot retrieved',
      actionDetail: `${androidDevices.length} mock Android endpoints queried`,
      category: 'device',
    };
  }

  if (lower.includes('lock')) {
    const dest = lower.includes('surface')
      ? 'Surface Laptop Studio'
      : lower.includes('atlas')
        ? 'Atlas Workstation'
        : fallbackTarget;
    return {
      text: `Simulated lock request dispatched to ${dest}. In production, this action will require an elevated confirmation or biometric approval.`,
      intent: 'Remote Screen Lock',
      targetDevice: dest,
      actionLabel: 'Lock request simulated',
      actionDetail: `Policy: Elevated permission check -> ${dest}`,
      category: 'security',
    };
  }

  if (lower.includes('summar') || lower.includes('activity')) {
    const onlineCount = devices.filter((d) => d.status === 'online').length;
    const standbyCount = devices.filter((d) => d.status === 'standby').length;
    return {
      text: `Current simulated mesh summary: ${onlineCount} devices online, ${standbyCount} on standby, and ${devices.length - onlineCount - standbyCount} offline. Recent events include clipboard sync, media pause routing, and a mock Windows Hello check.`,
      intent: 'Activity Summary',
      targetDevice: 'All Devices',
      actionLabel: 'Summary generated (mock)',
      actionDetail: `${devices.length} registered devices scanned`,
      category: 'voice',
    };
  }

  return {
    text: `Understood (simulated): "${prompt}". I routed this mock intent toward ${fallbackTarget}. Connect a backend agent in a future phase to execute live actions.`,
    intent: 'General Assistant',
    targetDevice: fallbackTarget,
    actionLabel: 'Intent routed (mock)',
    actionDetail: `Context target: ${fallbackTarget}`,
    category: 'voice',
  };
}

interface UseVoiceSimulationOptions {
  messages: VoiceMessage[];
  setMessages: React.Dispatch<React.SetStateAction<VoiceMessage[]>>;
  devices: Device[];
  selectedTargetId: string;
  onActivityLog: (entry: {
    title: string;
    description: string;
    category: ActivityCategory;
    sourceDevice: string;
    targetDevice?: string;
    status: 'simulated' | 'completed';
  }) => void;
}

const SIMULATED_TRANSCRIPTS = [
  'Send my clipboard to Pixel 9 Pro',
  'Check battery on all Android devices',
  'Pause music on Atlas Workstation',
  'Summarize recent device activity',
  'Lock Surface Laptop Studio',
];

export function useVoiceSimulation({
  messages,
  setMessages,
  devices,
  selectedTargetId,
  onActivityLog,
}: UseVoiceSimulationOptions) {
  const [voiceState, setVoiceState] = useState<VoiceState>('idle');
  const [liveTranscript, setLiveTranscript] = useState<string>('');
  const timersRef = useRef<number[]>([]);
  const transcriptIdxRef = useRef<number>(0);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const stopSimulation = useCallback(() => {
    clearTimers();
    setVoiceState('idle');
    setLiveTranscript('');
  }, [clearTimers]);

  const processPrompt = useCallback(
    (rawText: string) => {
      const prompt = rawText.trim();
      if (!prompt) return;

      clearTimers();
      setLiveTranscript('');

      const userMsg: VoiceMessage = {
        id: `msg-u-${Date.now()}`,
        role: 'user',
        text: prompt,
        timestamp: formatNow(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setVoiceState('processing');

      const t1 = window.setTimeout(() => {
        const reply = buildSimulatedReply(prompt, selectedTargetId, devices);
        const aiMsg: VoiceMessage = {
          id: `msg-a-${Date.now() + 1}`,
          role: 'assistant',
          text: reply.text,
          timestamp: formatNow(),
          intent: reply.intent,
          targetDevice: reply.targetDevice,
          simulatedAction: {
            label: reply.actionLabel,
            detail: reply.actionDetail,
            status: 'simulated',
          },
        };
        setMessages((prev) => [...prev, aiMsg]);
        setVoiceState('speaking');

        onActivityLog({
          title: `Voice: ${reply.intent}`,
          description: reply.actionDetail,
          category: reply.category,
          sourceDevice: 'Web Console',
          targetDevice: reply.targetDevice,
          status: 'simulated',
        });

        const t2 = window.setTimeout(() => {
          setVoiceState('idle');
        }, 1800);
        timersRef.current.push(t2);
      }, 950);

      timersRef.current.push(t1);
    },
    [clearTimers, devices, onActivityLog, selectedTargetId, setMessages],
  );

  const toggleMicrophone = useCallback(() => {
    if (voiceState !== 'idle') {
      stopSimulation();
      return;
    }

    clearTimers();
    const chosen = SIMULATED_TRANSCRIPTS[transcriptIdxRef.current % SIMULATED_TRANSCRIPTS.length];
    transcriptIdxRef.current += 1;

    setVoiceState('listening');
    setLiveTranscript('Listening (simulated microphone input)…');

    const t1 = window.setTimeout(() => {
      setLiveTranscript(`"${chosen}"`);
    }, 850);

    const t2 = window.setTimeout(() => {
      processPrompt(chosen);
    }, 1850);

    timersRef.current.push(t1, t2);
  }, [clearTimers, processPrompt, stopSimulation, voiceState]);

  return {
    voiceState,
    liveTranscript,
    messages,
    toggleMicrophone,
    stopSimulation,
    sendTextPrompt: processPrompt,
  };
}
