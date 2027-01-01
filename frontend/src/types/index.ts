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

export type DevicePermissionKey =
  | 'appLaunching'
  | 'keyboardAutomation'
  | 'fileAccess'
  | 'screenInteraction'
  | 'systemInfo'
  | 'voiceExecution';

export type DevicePermissions = Record<DevicePermissionKey, boolean>;

export type DeviceAuthorizationStatus = 'authorised' | 'unauthorised';

export type DeviceVerificationStatus = 'verified' | 'pending' | 'unverified' | 'revoked';

export interface ConnectionHistoryEvent {
  id: string;
  timestamp: string;
  event:
    | 'connected'
    | 'reconnected'
    | 'disconnected'
    | 'standby'
    | 'heartbeat'
    | 'synced'
    | 'warning'
    | 'revoked'
    | 'authorised';
  detail: string;
  latencyMs?: number | null;
}

export interface Device {
  id: string;
  deviceCode: string;
  name: string;
  platform: DevicePlatform;
  formFactor: DeviceFormFactor;
  osVersion: string;
  model: string;
  status: DeviceStatus;
  batteryPercent: number | null;
  isCharging?: boolean;
  latencyMs: number | null;
  networkStatus: string;
  lastSeen: string;
  lastSynced: string;
  lastHeartbeat: string;
  localAddress: string;
  agentVersion: string;
  capabilities: DeviceCapability[];
  trusted: boolean;
  authorizationStatus: DeviceAuthorizationStatus;
  verificationStatus: DeviceVerificationStatus;
  keyFingerprint: string;
  devicePermissions: DevicePermissions;
  connectionHistory: ConnectionHistoryEvent[];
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

export type VoiceCommandCategoryId =
  | 'laptop'
  | 'mobile'
  | 'apps'
  | 'files'
  | 'system'
  | 'general';

export interface VoiceCommandCategory {
  id: VoiceCommandCategoryId;
  label: string;
  shortLabel: string;
  description: string;
  scope: 'Windows' | 'Android' | 'Cross-Platform';
  examples: string[];
}

export interface VoiceMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  intent?: string;
  category?: VoiceCommandCategoryId;
  targetDevice?: string;
  status?: 'success' | 'error' | 'warning' | 'info';
  voiceDelivered?: boolean;
  simulatedAction?: {
    label: string;
    detail: string;
    status: 'simulated' | 'queued' | 'failed';
  };
}

export type UserRole = 'Primary Admin' | 'Secondary User' | 'Guest';

export type UserAccessStatus = 'active' | 'pending' | 'suspended' | 'revoked';

export interface AuthorizedUser {
  id: string;
  name: string;
  email: string;
  initials: string;
  role: UserRole;
  linkedDevices: number;
  allowedDeviceIds: string[];
  status: UserAccessStatus;
  lastVerified: string;
}

export interface ActiveSession {
  id: string;
  userName: string;
  deviceName: string;
  platform: DevicePlatform;
  location: string;
  ipAddress: string;
  startedAt: string;
  lastActive: string;
  current: boolean;
  status: 'active' | 'revoked';
}

export interface LoginActivityEntry {
  id: string;
  userName: string;
  deviceName: string;
  method: string;
  timestamp: string;
  location: string;
  status: 'success' | 'failed' | 'suspicious';
}

export interface SecurityEvent {
  id: string;
  title: string;
  description: string;
  severity: 'info' | 'warning' | 'critical';
  timestamp: string;
  sourceDevice: string;
  acknowledged: boolean;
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
  profileEmail: string;
  wakePhrase: string;
  defaultDeviceId: string;
  language: string;
  launchOnStartup: boolean;
  minimizeToTray: boolean;
  accentTheme: AccentTheme;
  compactDensity: boolean;
  reducedEffects: boolean;
  voiceStyle: 'Neural Calm' | 'Crisp Studio' | 'Warm Companion';
  voiceLanguage: string;
  voiceResponsesEnabled: boolean;
  speechSpeed: number;
  silenceDelaySec: number;
  showTimestamps: boolean;
  soundCues: boolean;
  activityToasts: boolean;
  securityAlerts: boolean;
  offlineAlerts: boolean;
  saveLocalHistory: boolean;
  autoReconnectMock: boolean;
  preferredNetworkMode: 'Wi-Fi & Ethernet Mesh' | 'Wi-Fi Only' | 'Manual Approval';
  heartbeatIntervalSec: number;
  pinAuthEnabled: boolean;
  pinLength: 4 | 6 | 8;
  passwordRequireUpper: boolean;
  mfaEnabled: boolean;
  mfaMethod: 'Authenticator App' | 'Hardware Key' | 'Backup Codes';
  sessionTimeoutMin: number;
  autoLockOnIdle: boolean;
  suspiciousLoginAlerts: boolean;
  shareMockTelemetry: boolean;
}

export type ToastKind = 'activity' | 'security' | 'offline' | 'system';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: 'info' | 'success' | 'warning' | 'error';
}

export interface NotificationItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastItem['variant'];
  kind: ToastKind;
  timestamp: string;
  read: boolean;
}
