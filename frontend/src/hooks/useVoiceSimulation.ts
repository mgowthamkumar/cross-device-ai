import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ActivityCategory,
  AppPreferences,
  Device,
  VoiceCommandCategoryId,
  VoiceMessage,
  VoiceState,
} from '../types';

function formatNow(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

export interface VoiceFeedbackEvent {
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  description?: string;
}

interface SimulatedResponse {
  text: string;
  intent: string;
  category: VoiceCommandCategoryId;
  targetDevice: string;
  status: 'success' | 'error' | 'warning' | 'info';
  actionLabel: string;
  actionDetail: string;
  actionStatus: 'simulated' | 'queued' | 'failed';
  activityCategory: ActivityCategory;
}

function classifyPromptCategory(
  lower: string,
  categoryHint?: VoiceCommandCategoryId,
): VoiceCommandCategoryId {
  if (categoryHint) return categoryHint;
  if (
    lower.includes('open ') ||
    lower.includes('launch') ||
    lower.includes('close ') ||
    lower.includes('running app') ||
    lower.includes('vs code') ||
    lower.includes('spotify') ||
    lower.includes('browser')
  ) {
    return 'apps';
  }
  if (
    lower.includes('file') ||
    lower.includes('pdf') ||
    lower.includes('download') ||
    lower.includes('storage') ||
    lower.includes('backup') ||
    lower.includes('back up') ||
    lower.includes('screenshot')
  ) {
    return 'files';
  }
  if (
    lower.includes('battery') ||
    lower.includes('cpu') ||
    lower.includes('ram') ||
    lower.includes('latency') ||
    lower.includes('activity') ||
    lower.includes('status') ||
    lower.includes('memory')
  ) {
    return 'system';
  }
  if (
    lower.includes('lock') ||
    lower.includes('sleep') ||
    lower.includes('brightness') ||
    lower.includes('music') ||
    lower.includes('pause') ||
    lower.includes('media') ||
    lower.includes('laptop')
  ) {
    return 'laptop';
  }
  if (
    lower.includes('clipboard') ||
    lower.includes('ring ') ||
    lower.includes('do not disturb') ||
    lower.includes('mute notif') ||
    lower.includes('pixel') ||
    lower.includes('phone') ||
    lower.includes('mobile')
  ) {
    return 'mobile';
  }
  return 'general';
}

function buildSimulatedReply(
  prompt: string,
  selectedTargetId: string,
  devices: Device[],
  categoryHint?: VoiceCommandCategoryId,
): SimulatedResponse {
  const lower = prompt.toLowerCase();
  const category = classifyPromptCategory(lower, categoryHint);
  const selectedDevice =
    selectedTargetId !== 'all' ? devices.find((d) => d.id === selectedTargetId) : undefined;
  const onlineDevices = devices.filter((d) => d.status !== 'offline');

  // Always honor an explicitly selected offline device so users can verify offline handling
  if (selectedDevice && selectedDevice.status === 'offline') {
    return {
      text: `Unable to reach ${selectedDevice.name} (${selectedDevice.lastSeen}). Please reconnect the device or select an online target to run this simulated command.`,
      intent: 'Device Unavailable',
      category,
      targetDevice: selectedDevice.name,
      status: 'error',
      actionLabel: 'Command failed — device offline',
      actionDetail: `${selectedDevice.name} (${selectedDevice.osVersion}) is currently offline`,
      actionStatus: 'failed',
      activityCategory: 'device',
    };
  }

  // Handle the edge case where all devices are offline in auto-route mode
  if (selectedTargetId === 'all' && onlineDevices.length === 0) {
    return {
      text: 'No connected devices are currently reachable. Bring at least one Windows or Android mock device online and try again.',
      intent: 'Mesh Unreachable',
      category,
      targetDevice: 'All Devices',
      status: 'error',
      actionLabel: 'Dispatch aborted — no online targets',
      actionDetail: `${devices.length} registered devices are offline`,
      actionStatus: 'failed',
      activityCategory: 'device',
    };
  }

  const isStandbyTarget = selectedDevice?.status === 'standby';
  const fallbackTarget = selectedDevice?.name ?? 'All Online Devices';
  const baseActionStatus: 'simulated' | 'queued' = isStandbyTarget ? 'queued' : 'simulated';
  const baseStatus: 'success' | 'warning' = isStandbyTarget ? 'warning' : 'success';
  const standbyNote = isStandbyTarget
    ? ` Since ${selectedDevice.name} is in standby, a simulated wake-on-mesh packet was queued.`
    : '';

  const pickNamedOrFallback = () => {
    if (selectedDevice) return selectedDevice.name;
    if (lower.includes('pixel')) return 'Pixel 9 Pro';
    if (lower.includes('surface')) return 'Surface Laptop Studio';
    if (lower.includes('galaxy') || lower.includes('tab')) return 'Galaxy Tab S10';
    if (lower.includes('atlas') || lower.includes('workstation')) return 'Atlas Workstation';
    return fallbackTarget;
  };

  if (category === 'apps') {
    const dest = pickNamedOrFallback();
    const isList = lower.includes('list') || lower.includes('running');
    const isClose = lower.includes('close');
    return {
      text: isList
        ? `Simulated running apps on ${dest}: Synapse Agent (active), VS Code, Spotify, Chrome, File Explorer.${standbyNote}`
        : isClose
          ? `Simulated closing background browser windows on ${dest}. No real desktop or mobile processes were touched.${standbyNote}`
          : `Simulated launching the requested application on ${dest}. In production, this will route through the native app launcher bridge.${standbyNote}`,
      intent: isList ? 'App Inventory' : isClose ? 'Close Application' : 'Launch Application',
      category: 'apps',
      targetDevice: dest,
      status: baseStatus,
      actionLabel: isStandbyTarget ? 'App command queued (standby)' : 'App action simulated',
      actionDetail: `Category: Applications -> Target: ${dest}`,
      actionStatus: baseActionStatus,
      activityCategory: 'voice',
    };
  }

  if (category === 'files') {
    const dest = pickNamedOrFallback();
    if (lower.includes('storage')) {
      return {
        text: `Simulated storage report for ${dest}: 142 GB free of 256 GB total (55% available). Cached media occupies 18.4 GB.${standbyNote}`,
        intent: 'Storage Query',
        category: 'files',
        targetDevice: dest,
        status: baseStatus,
        actionLabel: 'Storage info retrieved (mock)',
        actionDetail: `Target: ${dest} -> Mock disk snapshot`,
        actionStatus: baseActionStatus,
        activityCategory: 'device',
      };
    }
    if (lower.includes('search') || lower.includes('download')) {
      return {
        text: `Found 3 mock recent downloads on ${dest}: synapse-architecture.pdf, meeting-notes.docx, ui-kit-preview.fig.${standbyNote}`,
        intent: 'File Search',
        category: 'files',
        targetDevice: dest,
        status: baseStatus,
        actionLabel: 'File index searched (mock)',
        actionDetail: `3 sample items matched on ${dest}`,
        actionStatus: baseActionStatus,
        activityCategory: 'device',
      };
    }
    return {
      text: `Simulated secure file handoff prepared for ${dest}. No local files were read or transferred.${standbyNote}`,
      intent: 'File Transfer',
      category: 'files',
      targetDevice: dest,
      status: baseStatus,
      actionLabel: isStandbyTarget ? 'File transfer queued' : 'File handoff simulated',
      actionDetail: `Encrypted mesh preview -> ${dest}`,
      actionStatus: baseActionStatus,
      activityCategory: 'device',
    };
  }

  if (category === 'system') {
    if (lower.includes('battery')) {
      const androidDevices = devices.filter((d) => d.platform === 'android');
      const onlineAndroid = androidDevices.filter((d) => d.status !== 'offline');
      const report =
        androidDevices
          .map(
            (d) =>
              `${d.name}: ${d.batteryPercent ?? 100}% (${d.status}${d.isCharging ? ', charging' : ''})`,
          )
          .join(' · ') || 'No Android devices registered.';
      return {
        text: `Simulated battery snapshot for ${androidDevices.length} Android device${androidDevices.length === 1 ? '' : 's'} (${onlineAndroid.length} reachable): ${report}.`,
        intent: 'Battery Telemetry',
        category: 'system',
        targetDevice: selectedDevice?.name ?? 'Android Fleet',
        status: 'success',
        actionLabel: 'Battery snapshot retrieved',
        actionDetail: `${androidDevices.length} mock Android endpoints queried`,
        actionStatus: 'simulated',
        activityCategory: 'device',
      };
    }
    if (lower.includes('cpu') || lower.includes('ram') || lower.includes('memory')) {
      const dest = pickNamedOrFallback();
      return {
        text: `Simulated system telemetry for ${dest}: CPU 22% utilization, RAM 28.4 / 64 GB (44%), Thermal state: Nominal.${standbyNote}`,
        intent: 'System Telemetry',
        category: 'system',
        targetDevice: dest,
        status: baseStatus,
        actionLabel: 'Telemetry snapshot generated',
        actionDetail: `CPU / RAM mock readout -> ${dest}`,
        actionStatus: baseActionStatus,
        activityCategory: 'device',
      };
    }
    if (lower.includes('latency')) {
      const avg =
        onlineDevices.length > 0
          ? Math.round(
              onlineDevices.reduce((sum, d) => sum + (d.latencyMs ?? 0), 0) / onlineDevices.length,
            )
          : 0;
      const fastest = [...onlineDevices].sort(
        (a, b) => (a.latencyMs ?? 999) - (b.latencyMs ?? 999),
      )[0];
      return {
        text: `Simulated mesh latency across ${onlineDevices.length} reachable devices averages ${avg} ms${fastest ? `, fastest link: ${fastest.name} (${fastest.latencyMs} ms)` : ''}.`,
        intent: 'Mesh Diagnostics',
        category: 'system',
        targetDevice: 'All Online Devices',
        status: 'success',
        actionLabel: 'Latency check simulated',
        actionDetail: `Average round-trip: ${avg} ms across ${onlineDevices.length} devices`,
        actionStatus: 'simulated',
        activityCategory: 'device',
      };
    }
    const onlineCount = devices.filter((d) => d.status === 'online').length;
    const standbyCount = devices.filter((d) => d.status === 'standby').length;
    return {
      text: `Current simulated mesh summary: ${onlineCount} devices online, ${standbyCount} on standby, and ${devices.length - onlineCount - standbyCount} offline. Recent events include clipboard sync, media pause routing, and a mock Windows Hello check.`,
      intent: 'System Summary',
      category: 'system',
      targetDevice: fallbackTarget,
      status: 'success',
      actionLabel: 'Summary generated (mock)',
      actionDetail: `${devices.length} registered devices scanned`,
      actionStatus: 'simulated',
      activityCategory: 'voice',
    };
  }

  if (category === 'laptop') {
    const dest = pickNamedOrFallback();
    if (lower.includes('lock')) {
      return {
        text: `Simulated lock request dispatched to ${dest}. In production, this action will require an elevated confirmation or biometric approval.${standbyNote}`,
        intent: 'Remote Screen Lock',
        category: 'laptop',
        targetDevice: dest,
        status: baseStatus,
        actionLabel: isStandbyTarget ? 'Lock request queued' : 'Lock request simulated',
        actionDetail: `Policy: Elevated permission check -> ${dest}`,
        actionStatus: baseActionStatus,
        activityCategory: 'security',
      };
    }
    if (lower.includes('sleep')) {
      return {
        text: `Simulated sleep command staged for ${dest}. Wake-on-mesh remains enabled in this mock session.${standbyNote}`,
        intent: 'Power Control',
        category: 'laptop',
        targetDevice: dest,
        status: baseStatus,
        actionLabel: isStandbyTarget ? 'Sleep signal queued' : 'Power state simulated',
        actionDetail: `Action: Enter sleep -> Target: ${dest}`,
        actionStatus: baseActionStatus,
        activityCategory: 'device',
      };
    }
    if (lower.includes('brightness')) {
      return {
        text: `Simulated display brightness adjusted to 70% on ${dest}. Ready to bind to native Windows monitor APIs later.${standbyNote}`,
        intent: 'Display Control',
        category: 'laptop',
        targetDevice: dest,
        status: baseStatus,
        actionLabel: isStandbyTarget ? 'Brightness update queued' : 'Brightness adjusted (mock)',
        actionDetail: `Display level: 70% -> ${dest}`,
        actionStatus: baseActionStatus,
        activityCategory: 'device',
      };
    }
    return {
      text: `Media playback pause signal simulated for ${dest}. Ready to bind to native Windows SMTC or Android MediaSession later.${standbyNote}`,
      intent: 'Media Control',
      category: 'laptop',
      targetDevice: dest,
      status: baseStatus,
      actionLabel: isStandbyTarget ? 'Media command queued' : 'Media command simulated',
      actionDetail: `Action: Pause playback -> Target: ${dest}`,
      actionStatus: baseActionStatus,
      activityCategory: 'voice',
    };
  }

  if (category === 'mobile') {
    const dest = pickNamedOrFallback();
    if (lower.includes('clipboard')) {
      return {
        text: `Clipboard payload staged for ${dest} (simulated). No real system clipboard data was read or transmitted.${standbyNote}`,
        intent: 'Clipboard Sync',
        category: 'mobile',
        targetDevice: dest,
        status: baseStatus,
        actionLabel: isStandbyTarget ? 'Clipboard sync queued' : 'Clipboard sync simulated',
        actionDetail: `Origin: Web Console -> Destination: ${dest}`,
        actionStatus: baseActionStatus,
        activityCategory: 'clipboard',
      };
    }
    if (lower.includes('ring') || lower.includes('locate')) {
      return {
        text: `Simulated locate chime sent to ${dest}. No audible ring was triggered on any physical hardware.${standbyNote}`,
        intent: 'Locate Device',
        category: 'mobile',
        targetDevice: dest,
        status: baseStatus,
        actionLabel: isStandbyTarget ? 'Locate ping queued' : 'Locate ping simulated',
        actionDetail: `Action: Ring chime -> Target: ${dest}`,
        actionStatus: baseActionStatus,
        activityCategory: 'device',
      };
    }
    return {
      text: `Simulated notification policy update sent to ${dest}. Do Not Disturb / mute state is mocked locally.${standbyNote}`,
      intent: 'Mobile Control',
      category: 'mobile',
      targetDevice: dest,
      status: baseStatus,
      actionLabel: isStandbyTarget ? 'Mobile toggle queued' : 'Mobile control simulated',
      actionDetail: `Notification mode updated -> ${dest}`,
      actionStatus: baseActionStatus,
      activityCategory: 'device',
    };
  }

  // General AI assistance
  if (lower.includes('explain') || lower.includes('pair')) {
    return {
      text: 'Synapse AI pairs Windows and Android companions using mock passkeys or biometric checks in this prototype. Later phases will replace these mocks with signed device certificates and an encrypted local relay.',
      intent: 'AI Guidance',
      category: 'general',
      targetDevice: fallbackTarget,
      status: 'info',
      actionLabel: 'Guidance generated (mock)',
      actionDetail: 'Architecture overview · local prototype',
      actionStatus: 'simulated',
      activityCategory: 'voice',
    };
  }
  if (lower.includes('draft') || lower.includes('reply')) {
    return {
      text: 'Suggested quick reply (simulated): "Got it — I am stepping away from my desk now and will follow up from my laptop in 15 minutes."',
      intent: 'Draft Reply',
      category: 'general',
      targetDevice: fallbackTarget,
      status: 'success',
      actionLabel: 'Reply draft created (mock)',
      actionDetail: `Ready for handoff to ${fallbackTarget}`,
      actionStatus: 'simulated',
      activityCategory: 'voice',
    };
  }
  if (lower.includes('routine') || lower.includes('focus')) {
    return {
      text: 'Recommended simulated focus routine: enable Do Not Disturb on Android, set Atlas Workstation brightness to 70%, pause ambient media, and queue non-urgent notifications.',
      intent: 'Workflow Suggestion',
      category: 'general',
      targetDevice: fallbackTarget,
      status: 'success',
      actionLabel: 'Routine plan generated (mock)',
      actionDetail: '4 optional cross-device actions proposed',
      actionStatus: 'simulated',
      activityCategory: 'voice',
    };
  }

  return {
    text: `Understood (simulated): "${prompt}". I routed this mock intent toward ${fallbackTarget}. Connect a backend agent in a future phase to execute live actions.${standbyNote}`,
    intent: 'General AI Assistant',
    category: 'general',
    targetDevice: fallbackTarget,
    status: baseStatus,
    actionLabel: isStandbyTarget ? 'Intent queued (standby)' : 'Intent routed (mock)',
    actionDetail: `Context target: ${fallbackTarget}`,
    actionStatus: baseActionStatus,
    activityCategory: 'voice',
  };
}

interface UseVoiceSimulationOptions {
  messages: VoiceMessage[];
  setMessages: React.Dispatch<React.SetStateAction<VoiceMessage[]>>;
  devices: Device[];
  selectedTargetId: string;
  voicePreferences: Pick<
    AppPreferences,
    'voiceLanguage' | 'voiceStyle' | 'speechSpeed' | 'voiceResponsesEnabled'
  >;
  onActivityLog: (entry: {
    title: string;
    description: string;
    category: ActivityCategory;
    sourceDevice: string;
    targetDevice?: string;
    status: 'simulated' | 'completed' | 'attention';
  }) => void;
  onFeedback?: (event: VoiceFeedbackEvent) => void;
}

const SIMULATED_TRANSCRIPTS = [
  'Send my clipboard to Pixel 9 Pro',
  'Check battery on all Android devices',
  'Open VS Code on Atlas Workstation',
  'Send latest PDF to Galaxy Tab S10',
  'Summarize recent device activity',
  'Lock Surface Laptop Studio',
];

export function useVoiceSimulation({
  messages,
  setMessages,
  devices,
  selectedTargetId,
  voicePreferences,
  onActivityLog,
  onFeedback,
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
    (rawText: string, categoryHint?: VoiceCommandCategoryId) => {
      const prompt = rawText.trim();
      if (!prompt) {
        onFeedback?.({
          type: 'error',
          title: 'Empty command',
          description: 'Type a command or choose one from Command Categories before sending.',
        });
        return false;
      }

      clearTimers();
      setLiveTranscript('');

      const userMsg: VoiceMessage = {
        id: `msg-u-${Date.now()}`,
        role: 'user',
        text: prompt,
        timestamp: formatNow(),
        category: categoryHint,
      };
      setMessages((prev) => [...prev, userMsg]);
      setVoiceState('processing');

      const t1 = window.setTimeout(() => {
        const reply = buildSimulatedReply(prompt, selectedTargetId, devices, categoryHint);
        const speakOutput = reply.status !== 'error' && voicePreferences.voiceResponsesEnabled;

        const aiMsg: VoiceMessage = {
          id: `msg-a-${Date.now() + 1}`,
          role: 'assistant',
          text: reply.text,
          timestamp: formatNow(),
          intent: reply.intent,
          category: reply.category,
          targetDevice: reply.targetDevice,
          status: reply.status,
          voiceDelivered: speakOutput,
          simulatedAction: {
            label: reply.actionLabel,
            detail: reply.actionDetail,
            status: reply.actionStatus,
          },
        };
        setMessages((prev) => [...prev, aiMsg]);

        onActivityLog({
          title: `Voice: ${reply.intent}`,
          description: reply.actionDetail,
          category: reply.activityCategory,
          sourceDevice: 'Web Console',
          targetDevice: reply.targetDevice,
          status: reply.status === 'error' ? 'attention' : 'simulated',
        });

        if (reply.status === 'error') {
          onFeedback?.({
            type: 'error',
            title: reply.actionLabel,
            description: `${reply.targetDevice} is unavailable. Reconnect it or choose another device.`,
          });
          setVoiceState('idle');
          return;
        }

        if (reply.status === 'warning') {
          onFeedback?.({
            type: 'warning',
            title: reply.actionLabel,
            description: `Queued for ${reply.targetDevice} while in standby.`,
          });
        } else {
          onFeedback?.({
            type: 'success',
            title: reply.actionLabel,
            description: speakOutput
              ? `Simulated ${voicePreferences.voiceStyle} response at ${voicePreferences.speechSpeed.toFixed(2)}×.`
              : 'Delivered as text only (voice response disabled).',
          });
        }

        if (speakOutput) {
          setVoiceState('speaking');
          setLiveTranscript(
            `Responding with ${voicePreferences.voiceStyle} · ${voicePreferences.speechSpeed.toFixed(2)}× (${voicePreferences.voiceLanguage})`,
          );
          const speakMs = Math.round(
            Math.max(1000, Math.min(2800, 1900 / Math.max(0.5, voicePreferences.speechSpeed))),
          );
          const t2 = window.setTimeout(() => {
            setVoiceState('idle');
            setLiveTranscript('');
          }, speakMs);
          timersRef.current.push(t2);
        } else {
          setVoiceState('idle');
          setLiveTranscript(
            voicePreferences.voiceResponsesEnabled
              ? ''
              : 'Voice output muted — text response delivered.',
          );
          const t2 = window.setTimeout(() => {
            setLiveTranscript('');
          }, 2000);
          timersRef.current.push(t2);
        }
      }, 850);

      timersRef.current.push(t1);
      return true;
    },
    [
      clearTimers,
      devices,
      onActivityLog,
      onFeedback,
      selectedTargetId,
      setMessages,
      voicePreferences.speechSpeed,
      voicePreferences.voiceLanguage,
      voicePreferences.voiceResponsesEnabled,
      voicePreferences.voiceStyle,
    ],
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
    setLiveTranscript(`Listening in ${voicePreferences.voiceLanguage} (simulated)…`);

    const t1 = window.setTimeout(() => {
      setLiveTranscript(`Heard: "${chosen}"`);
    }, 850);

    const t2 = window.setTimeout(() => {
      processPrompt(chosen);
    }, 1850);

    timersRef.current.push(t1, t2);
  }, [clearTimers, processPrompt, stopSimulation, voicePreferences.voiceLanguage, voiceState]);

  const previewVoice = useCallback(() => {
    if (!voicePreferences.voiceResponsesEnabled) {
      onFeedback?.({
        type: 'warning',
        title: 'Voice responses are disabled',
        description: 'Enable "Voice responses" to preview the simulated speaking state.',
      });
      return;
    }
    clearTimers();
    setVoiceState('speaking');
    setLiveTranscript(
      `Previewing ${voicePreferences.voiceStyle} · ${voicePreferences.speechSpeed.toFixed(2)}× (${voicePreferences.voiceLanguage}) — visual simulation`,
    );
    const previewMs = Math.round(
      Math.max(1100, Math.min(2600, 1800 / Math.max(0.5, voicePreferences.speechSpeed))),
    );
    const timer = window.setTimeout(() => {
      setVoiceState('idle');
      setLiveTranscript('');
    }, previewMs);
    timersRef.current.push(timer);
    onFeedback?.({
      type: 'info',
      title: 'Simulated voice preview',
      description: `${voicePreferences.voiceStyle} at ${voicePreferences.speechSpeed.toFixed(2)}× (no audio API called).`,
    });
  }, [clearTimers, onFeedback, voicePreferences]);

  return {
    voiceState,
    liveTranscript,
    messages,
    toggleMicrophone,
    stopSimulation,
    sendTextPrompt: processPrompt,
    previewVoice,
  };
}
