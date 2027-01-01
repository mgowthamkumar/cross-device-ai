export type DevicePlatform = 'windows' | 'android';

export type DeviceFormFactor = 'desktop' | 'laptop' | 'phone' | 'tablet';

export type DeviceStatus = 'online' | 'standby' | 'offline';

export type DeviceCapability =
  | 'voice'
  | 'clipboard'
  | 'files'
  | 'media'
  | 'notifications'
  | 'lock';

export interface Device {
  id: string;
  name: string;
  platform: DevicePlatform;
  formFactor: DeviceFormFactor;
  osVersion: string;
  model: string;
  status: DeviceStatus;
  batteryPercent: number | null;
  isCharging?: boolean;
  latencyMs: number | null;
  lastSeen: string;
  localAddress: string;
  agentVersion: string;
  capabilities: DeviceCapability[];
  trusted: boolean;
}

export type AssistantMode = 'online' | 'standby' | 'dnd';

export type ActivityCategory = 'voice' | 'device' | 'security' | 'clipboard';

export interface ActivityEntry {
  id: string;
  title: string;
  description: string;
  category: ActivityCategory;
  sourceDevice: string;
  targetDevice?: string;
  timestamp: string;
  status: 'completed' | 'simulated' | 'attention';
}

export type VoiceState = 'idle' | 'listening' | 'processing' | 'speaking';

export interface VoiceMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  intent?: string;
  targetDevice?: string;
  simulatedAction?: {
    label: string;
    detail: string;
    status: 'simulated' | 'queued';
  };
}

export type UserRole = 'Owner' | 'Trusted Member' | 'Guest';

export interface AuthorizedUser {
  id: string;
  name: string;
  email: string;
  initials: string;
  role: UserRole;
  linkedDevices: number;
  status: 'active' | 'pending' | 'suspended';
  lastVerified: string;
}

export interface AuthMethod {
  id: string;
  name: string;
  platformScope: string;
  description: string;
  strength: 'Hardware-backed' | 'Biometric' | 'Fallback';
  enabled: boolean;
  configuredCount: number;
  lastUsed: string;
}

export interface PermissionSetting {
  id: string;
  category: 'Sync & Transfer' | 'Device Control' | 'Privacy & Discovery';
  name: string;
  description: string;
  enabled: boolean;
  riskLevel: 'standard' | 'elevated';
}

export type AccentTheme = 'blue-purple' | 'blue' | 'purple';

export interface AppPreferences {
  displayName: string;
  wakePhrase: string;
  defaultDeviceId: string;
  language: string;
  launchOnStartup: boolean;
  minimizeToTray: boolean;
  accentTheme: AccentTheme;
  compactDensity: boolean;
  reducedEffects: boolean;
  voiceStyle: 'Neural Calm' | 'Crisp Studio' | 'Warm Companion';
  speechSpeed: number;
  silenceDelaySec: number;
  showTimestamps: boolean;
  soundCues: boolean;
  activityToasts: boolean;
  securityAlerts: boolean;
  offlineAlerts: boolean;
  saveLocalHistory: boolean;
}

export type ToastKind = 'activity' | 'security' | 'offline' | 'system';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: 'info' | 'success' | 'warning';
}
