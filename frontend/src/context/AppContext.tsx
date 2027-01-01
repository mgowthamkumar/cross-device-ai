import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_DEVICE_PERMISSIONS,
  DEVICE_PERMISSION_DEFINITIONS,
  INITIAL_ACTIVITIES,
  INITIAL_AUTH_METHODS,
  INITIAL_CONVERSATION,
  INITIAL_DEVICES,
  INITIAL_LOGIN_HISTORY,
  INITIAL_NOTIFICATIONS,
  INITIAL_PERMISSIONS,
  INITIAL_PREFERENCES,
  INITIAL_SECURITY_EVENTS,
  INITIAL_SESSIONS,
  INITIAL_USERS,
} from '../data/mockData';
import { useToasts, type ToastInput } from '../hooks/useToasts';
import type {
  ActiveSession,
  ActivityCategory,
  ActivityEntry,
  AppPreferences,
  AssistantMode,
  AuthMethod,
  AuthorizedUser,
  ConnectionHistoryEvent,
  Device,
  DevicePermissionKey,
  DevicePlatform,
  DeviceStatus,
  LoginActivityEntry,
  NotificationItem,
  PermissionSetting,
  SecurityEvent,
  ToastItem,
  UserRole,
  VoiceMessage,
} from '../types';

const STORAGE_KEY = 'synapse_ai_mock_state_v1';

interface PersistedState {
  devices: Device[];
  activities: ActivityEntry[];
  conversation: VoiceMessage[];
  users: AuthorizedUser[];
  sessions: ActiveSession[];
  loginHistory: LoginActivityEntry[];
  securityEvents: SecurityEvent[];
  notifications: NotificationItem[];
  authMethods: AuthMethod[];
  permissions: PermissionSetting[];
  preferences: AppPreferences;
  assistantMode: AssistantMode;
}

function formatTimeNow(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

function makeHistoryEvent(
  event: ConnectionHistoryEvent['event'],
  detail: string,
  latencyMs?: number | null,
): ConnectionHistoryEvent {
  return {
    id: `ch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: formatTimeNow(),
    event,
    detail,
    latencyMs,
  };
}

function generateMockDeviceCode(platform: DevicePlatform): string {
  const prefix = platform === 'windows' ? 'WIN' : 'AND';
  const seg = () => Math.floor(0x1000 + Math.random() * 0xefff).toString(16).toUpperCase();
  return `SYN-${prefix}-${seg()}-${seg()}`;
}

function generateMockFingerprint(): string {
  const seg = () => Math.floor(0x1000 + Math.random() * 0xefff).toString(16);
  return `SHA256:${seg()}·${seg()}·${seg()}·${seg()}`;
}

function hydrateDevice(raw: Partial<Device>): Device {
  const fallback = INITIAL_DEVICES.find((d) => d.id === raw.id);
  const platform: DevicePlatform = raw.platform ?? fallback?.platform ?? 'android';
  const status: DeviceStatus = raw.status ?? fallback?.status ?? 'offline';
  const trusted = raw.trusted ?? fallback?.trusted ?? true;

  return {
    id: raw.id ?? `dev-${Date.now()}`,
    deviceCode: raw.deviceCode ?? fallback?.deviceCode ?? generateMockDeviceCode(platform),
    name: raw.name ?? fallback?.name ?? 'Paired Device',
    platform,
    formFactor: raw.formFactor ?? fallback?.formFactor ?? (platform === 'windows' ? 'laptop' : 'phone'),
    osVersion: raw.osVersion ?? fallback?.osVersion ?? (platform === 'windows' ? 'Windows 11 Pro 24H2' : 'Android 15'),
    model: raw.model ?? fallback?.model ?? 'Generic Device',
    status,
    batteryPercent: raw.batteryPercent !== undefined ? raw.batteryPercent : (fallback?.batteryPercent ?? null),
    isCharging: raw.isCharging ?? fallback?.isCharging ?? false,
    latencyMs: raw.latencyMs !== undefined ? raw.latencyMs : (fallback?.latencyMs ?? null),
    networkStatus:
      raw.networkStatus ??
      fallback?.networkStatus ??
      (status === 'offline' ? 'Unreachable' : 'Wi-Fi 6 · Local Mesh'),
    lastSeen: raw.lastSeen ?? fallback?.lastSeen ?? 'Unknown',
    lastSynced: raw.lastSynced ?? fallback?.lastSynced ?? (status === 'offline' ? raw.lastSeen ?? 'Unknown' : 'Just now'),
    lastHeartbeat: raw.lastHeartbeat ?? fallback?.lastHeartbeat ?? (raw.lastSeen ?? 'Unknown'),
    localAddress: raw.localAddress ?? fallback?.localAddress ?? '192.168.1.99',
    agentVersion: raw.agentVersion ?? fallback?.agentVersion ?? 'v0.1.0-mock',
    capabilities: Array.isArray(raw.capabilities) ? raw.capabilities : (fallback?.capabilities ?? ['voice', 'files']),
    trusted,
    authorizationStatus:
      raw.authorizationStatus ?? fallback?.authorizationStatus ?? (trusted ? 'authorised' : 'unauthorised'),
    verificationStatus:
      raw.verificationStatus ?? fallback?.verificationStatus ?? (trusted ? 'verified' : 'unverified'),
    keyFingerprint: raw.keyFingerprint ?? fallback?.keyFingerprint ?? generateMockFingerprint(),
    devicePermissions: {
      ...DEFAULT_DEVICE_PERMISSIONS,
      ...(fallback?.devicePermissions ?? {}),
      ...(raw.devicePermissions ?? {}),
    },
    connectionHistory: Array.isArray(raw.connectionHistory)
      ? raw.connectionHistory
      : (fallback?.connectionHistory ?? []),
  };
}

function hydrateUser(raw: Partial<AuthorizedUser> & { role?: string }): AuthorizedUser {
  const fallback = INITIAL_USERS.find((u) => u.id === raw.id);
  const rawRole: string = raw.role ?? fallback?.role ?? 'Guest';
  const role: UserRole =
    rawRole === 'Owner' || rawRole === 'Primary Admin'
      ? 'Primary Admin'
      : rawRole === 'Trusted Member' || rawRole === 'Secondary User'
        ? 'Secondary User'
        : 'Guest';
  const allowedDeviceIds = Array.isArray(raw.allowedDeviceIds)
    ? raw.allowedDeviceIds
    : (fallback?.allowedDeviceIds ?? []);

  return {
    id: raw.id ?? `usr-${Date.now()}`,
    name: raw.name ?? fallback?.name ?? 'User',
    email: raw.email ?? fallback?.email ?? 'user@example.local',
    initials: raw.initials ?? fallback?.initials ?? 'U',
    role,
    allowedDeviceIds,
    linkedDevices: allowedDeviceIds.length,
    status: raw.status ?? fallback?.status ?? 'pending',
    lastVerified: raw.lastVerified ?? fallback?.lastVerified ?? 'Never verified',
  };
}

function loadInitialState(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      return {
        devices: Array.isArray(parsed.devices)
          ? parsed.devices.map((item) => hydrateDevice(item))
          : INITIAL_DEVICES,
        activities: Array.isArray(parsed.activities) ? parsed.activities : INITIAL_ACTIVITIES,
        conversation: Array.isArray(parsed.conversation) ? parsed.conversation : INITIAL_CONVERSATION,
        users: Array.isArray(parsed.users)
          ? parsed.users.map((u) => hydrateUser(u))
          : INITIAL_USERS,
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : INITIAL_SESSIONS,
        loginHistory: Array.isArray(parsed.loginHistory)
          ? parsed.loginHistory
          : INITIAL_LOGIN_HISTORY,
        securityEvents: Array.isArray(parsed.securityEvents)
          ? parsed.securityEvents
          : INITIAL_SECURITY_EVENTS,
        notifications: Array.isArray(parsed.notifications)
          ? parsed.notifications
          : INITIAL_NOTIFICATIONS,
        authMethods: Array.isArray(parsed.authMethods) ? parsed.authMethods : INITIAL_AUTH_METHODS,
        permissions: Array.isArray(parsed.permissions) ? parsed.permissions : INITIAL_PERMISSIONS,
        preferences: { ...INITIAL_PREFERENCES, ...(parsed.preferences ?? {}) },
        assistantMode: parsed.assistantMode ?? 'online',
      };
    }
  } catch {
    // Ignore storage read errors in restricted contexts
  }
  return {
    devices: INITIAL_DEVICES,
    activities: INITIAL_ACTIVITIES,
    conversation: INITIAL_CONVERSATION,
    users: INITIAL_USERS,
    sessions: INITIAL_SESSIONS,
    loginHistory: INITIAL_LOGIN_HISTORY,
    securityEvents: INITIAL_SECURITY_EVENTS,
    notifications: INITIAL_NOTIFICATIONS,
    authMethods: INITIAL_AUTH_METHODS,
    permissions: INITIAL_PERMISSIONS,
    preferences: INITIAL_PREFERENCES,
    assistantMode: 'online',
  };
}

interface LogActivityInput {
  title: string;
  description: string;
  category: ActivityCategory;
  sourceDevice: string;
  targetDevice?: string;
  status?: ActivityEntry['status'];
}

interface AddDeviceInput {
  name: string;
  platform: DevicePlatform;
  formFactor: Device['formFactor'];
  model: string;
}

interface AddUserInput {
  name: string;
  email: string;
  role: UserRole;
}

interface AppContextValue {
  devices: Device[];
  activities: ActivityEntry[];
  conversation: VoiceMessage[];
  setConversation: React.Dispatch<React.SetStateAction<VoiceMessage[]>>;
  users: AuthorizedUser[];
  sessions: ActiveSession[];
  loginHistory: LoginActivityEntry[];
  securityEvents: SecurityEvent[];
  notifications: NotificationItem[];
  authMethods: AuthMethod[];
  permissions: PermissionSetting[];
  preferences: AppPreferences;
  assistantMode: AssistantMode;
  setAssistantMode: (mode: AssistantMode) => void;
  toasts: ToastItem[];
  notify: (input: ToastInput) => void;
  dismissToast: (id: string) => void;
  pauseToast: (id: string) => void;
  resumeToast: (id: string) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  dismissNotification: (id: string) => void;
  clearNotifications: () => void;
  logActivity: (input: LogActivityInput) => void;
  clearActivities: () => void;
  pingDevice: (deviceId: string) => void;
  syncDevice: (deviceId: string) => void;
  renameDevice: (deviceId: string, nextName: string) => void;
  sendMockHandoff: (deviceId: string, payloadType: 'clipboard' | 'file') => void;
  toggleDeviceStatus: (deviceId: string) => void;
  toggleDeviceTrust: (deviceId: string) => void;
  toggleDevicePermission: (deviceId: string, key: DevicePermissionKey) => void;
  setAllDevicePermissions: (deviceId: string, enabled: boolean) => void;
  verifyDevice: (deviceId: string) => void;
  revokeDeviceAccess: (deviceId: string) => void;
  authoriseDevice: (deviceId: string) => void;
  pairMockDevice: (input: AddDeviceInput) => Device;
  removeDevice: (deviceId: string) => void;
  addMockUser: (input: AddUserInput) => void;
  approveMockUser: (userId: string) => void;
  toggleUserSuspension: (userId: string) => void;
  revokeUserAccess: (userId: string) => void;
  restoreUserAccess: (userId: string) => void;
  revokeUser: (userId: string) => void;
  toggleUserDeviceAccess: (userId: string, deviceId: string) => void;
  revokeSession: (sessionId: string) => void;
  revokeOtherSessions: () => void;
  logLoginEvent: (input: Omit<LoginActivityEntry, 'id' | 'timestamp'>) => void;
  acknowledgeSecurityEvent: (eventId: string) => void;
  simulateSuspiciousAlert: () => void;
  toggleAuthMethod: (methodId: string) => void;
  togglePermission: (permissionId: string) => void;
  updatePreferences: (patch: Partial<AppPreferences>) => void;
  resetPreferencesOnly: () => void;
  clearConversation: () => void;
  resetMockData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const initial = useMemo(() => loadInitialState(), []);

  const [devices, setDevices] = useState<Device[]>(initial.devices);
  const [activities, setActivities] = useState<ActivityEntry[]>(initial.activities);
  const [conversation, setConversation] = useState<VoiceMessage[]>(initial.conversation);
  const [users, setUsers] = useState<AuthorizedUser[]>(initial.users);
  const [sessions, setSessions] = useState<ActiveSession[]>(initial.sessions);
  const [loginHistory, setLoginHistory] = useState<LoginActivityEntry[]>(initial.loginHistory);
  const [securityEvents, setSecurityEvents] = useState<SecurityEvent[]>(initial.securityEvents);
  const [notifications, setNotifications] = useState<NotificationItem[]>(initial.notifications);
  const [authMethods, setAuthMethods] = useState<AuthMethod[]>(initial.authMethods);
  const [permissions, setPermissions] = useState<PermissionSetting[]>(initial.permissions);
  const [preferences, setPreferences] = useState<AppPreferences>(initial.preferences);
  const [assistantMode, setAssistantModeState] = useState<AssistantMode>(initial.assistantMode);

  const { toasts, pushToast, dismissToast, pauseToast, resumeToast } = useToasts();

  const notify = useCallback(
    (input: ToastInput) => {
      const kind = input.kind ?? 'activity';
      const entry: NotificationItem = {
        id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: input.title,
        description: input.description,
        variant: input.variant ?? 'info',
        kind,
        timestamp: formatTimeNow(),
        read: false,
      };
      setNotifications((prev) => [entry, ...prev].slice(0, 30));

      if (kind === 'system') {
        pushToast(input);
        return;
      }
      if (kind === 'security') {
        if (preferences.securityAlerts) pushToast(input);
        return;
      }
      if (kind === 'offline') {
        if (preferences.offlineAlerts) pushToast(input);
        return;
      }
      if (preferences.activityToasts) {
        pushToast(input);
      }
    },
    [preferences.activityToasts, preferences.offlineAlerts, preferences.securityAlerts, pushToast],
  );

  const markNotificationRead = useCallback((id: string) => {
    setNotifications((prev) => prev.map((item) => (item.id === id ? { ...item, read: true } : item)));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
  }, []);

  const dismissNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearNotifications = useCallback(() => {
    setNotifications([]);
    pushToast({
      title: 'Notifications cleared',
      description: 'Global notification history emptied.',
      variant: 'info',
    });
  }, [pushToast]);

  // Sync visual preference attributes to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.accent = preferences.accentTheme;
    root.dataset.density = preferences.compactDensity ? 'compact' : 'comfortable';
    root.dataset.effects = preferences.reducedEffects ? 'reduced' : 'full';
  }, [preferences.accentTheme, preferences.compactDensity, preferences.reducedEffects]);

  // Persist mock state cleanly
  useEffect(() => {
    try {
      const payload: PersistedState = {
        devices,
        activities,
        conversation: preferences.saveLocalHistory ? conversation : [],
        users,
        sessions,
        loginHistory,
        securityEvents,
        notifications,
        authMethods,
        permissions,
        preferences,
        assistantMode,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage write errors
    }
  }, [
    devices,
    activities,
    conversation,
    users,
    sessions,
    loginHistory,
    securityEvents,
    notifications,
    authMethods,
    permissions,
    preferences,
    assistantMode,
  ]);

  const logActivity = useCallback((input: LogActivityInput) => {
    const entry: ActivityEntry = {
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: input.title,
      description: input.description,
      category: input.category,
      sourceDevice: input.sourceDevice,
      targetDevice: input.targetDevice,
      timestamp: formatTimeNow(),
      status: input.status ?? 'simulated',
    };
    setActivities((prev) => [entry, ...prev].slice(0, 20));
  }, []);

  const clearActivities = useCallback(() => {
    setActivities([]);
    notify({ title: 'Activity log cleared', variant: 'info' });
  }, [notify]);

  const setAssistantMode = useCallback(
    (mode: AssistantMode) => {
      setAssistantModeState(mode);
      const label = mode === 'online' ? 'Online' : mode === 'standby' ? 'Standby' : 'Do Not Disturb';
      logActivity({
        title: `Assistant mode: ${label}`,
        description: `Core status updated locally in simulation mode.`,
        category: 'voice',
        sourceDevice: 'Web Console',
        status: 'completed',
      });
      notify({
        title: `Synapse AI is now ${label}`,
        description: 'Simulated core status updated.',
        variant: 'info',
      });
    },
    [logActivity, notify],
  );

  const pingDevice = useCallback(
    (deviceId: string) => {
      const device = devices.find((d) => d.id === deviceId);
      if (!device) return;
      if (device.status === 'offline') {
        notify({
          title: `${device.name} is offline`,
          description: 'Mock ping timed out. Reconnect this device to simulate reachability.',
          variant: 'warning',
          kind: 'offline',
        });
        return;
      }
      const simulatedMs = Math.max(8, (device.latencyMs ?? 20) + Math.floor(Math.random() * 9 - 4));
      setDevices((prev) =>
        prev.map((item) =>
          item.id === deviceId
            ? {
                ...item,
                latencyMs: simulatedMs,
                lastSeen: 'Active now',
                lastHeartbeat: 'Just now',
                connectionHistory: [
                  makeHistoryEvent('heartbeat', 'Manual ping acknowledged', simulatedMs),
                  ...item.connectionHistory,
                ].slice(0, 12),
              }
            : item,
        ),
      );
      logActivity({
        title: `Pinged ${device.name}`,
        description: `Simulated mesh round-trip responded in ${simulatedMs} ms.`,
        category: 'device',
        sourceDevice: 'Web Console',
        targetDevice: device.name,
        status: 'simulated',
      });
      notify({
        title: `${device.name} responded (${simulatedMs} ms)`,
        description: 'Simulated mesh health check succeeded.',
        variant: 'success',
      });
    },
    [devices, logActivity, notify],
  );

  const syncDevice = useCallback(
    (deviceId: string) => {
      const device = devices.find((d) => d.id === deviceId);
      if (!device) return;
      if (device.status === 'offline') {
        notify({
          title: `Cannot sync ${device.name}`,
          description: 'Device is offline. Reconnect before running a simulated sync.',
          variant: 'error',
          kind: 'system',
        });
        return;
      }
      const simulatedMs = device.latencyMs ?? 22;
      setDevices((prev) =>
        prev.map((item) =>
          item.id === deviceId
            ? {
                ...item,
                lastSynced: 'Just now',
                lastHeartbeat: 'Just now',
                lastSeen: 'Active now',
                connectionHistory: [
                  makeHistoryEvent('synced', 'State & permissions synced (mock)', simulatedMs),
                  ...item.connectionHistory,
                ].slice(0, 12),
              }
            : item,
        ),
      );
      logActivity({
        title: `Synced ${device.name}`,
        description: 'Simulated device metadata and permission snapshot refreshed.',
        category: 'device',
        sourceDevice: 'Web Console',
        targetDevice: device.name,
        status: 'simulated',
      });
      notify({
        title: `${device.name} synchronised`,
        description: 'Simulated state sync completed cleanly.',
        variant: 'success',
        kind: 'system',
      });
    },
    [devices, logActivity, notify],
  );

  const renameDevice = useCallback(
    (deviceId: string, nextName: string) => {
      const trimmed = nextName.trim();
      const device = devices.find((d) => d.id === deviceId);
      if (!device || !trimmed || trimmed === device.name) return;
      setDevices((prev) =>
        prev.map((item) => (item.id === deviceId ? { ...item, name: trimmed } : item)),
      );
      logActivity({
        title: `Renamed device to ${trimmed}`,
        description: `Previous name: ${device.name} (mock workspace update).`,
        category: 'device',
        sourceDevice: 'Web Console',
        targetDevice: trimmed,
        status: 'completed',
      });
      notify({
        title: `Renamed to ${trimmed}`,
        description: 'Device label updated locally.',
        variant: 'success',
        kind: 'system',
      });
    },
    [devices, logActivity, notify],
  );

  const toggleDeviceStatus = useCallback(
    (deviceId: string) => {
      const device = devices.find((d) => d.id === deviceId);
      if (!device) return;
      const nextStatus: DeviceStatus = device.status === 'offline' ? 'online' : 'offline';
      const nextLatency = nextStatus === 'online' ? 16 + Math.floor(Math.random() * 18) : null;
      const nextNetwork =
        nextStatus === 'online'
          ? device.formFactor === 'desktop'
            ? 'Ethernet · Local Mesh'
            : 'Wi-Fi 6 · Local Mesh'
          : 'Unreachable';

      setDevices((prev) =>
        prev.map((item) =>
          item.id === deviceId
            ? {
                ...item,
                status: nextStatus,
                latencyMs: nextLatency,
                networkStatus: nextNetwork,
                lastSeen: nextStatus === 'online' ? 'Active now' : 'Just went offline',
                lastHeartbeat: nextStatus === 'online' ? 'Just now' : item.lastHeartbeat,
                lastSynced: nextStatus === 'online' ? 'Just now' : item.lastSynced,
                connectionHistory: [
                  makeHistoryEvent(
                    nextStatus === 'online' ? 'reconnected' : 'disconnected',
                    nextStatus === 'online'
                      ? `Reconnected over ${nextNetwork}`
                      : 'Disconnected manually from Device Manager',
                    nextLatency,
                  ),
                  ...item.connectionHistory,
                ].slice(0, 12),
              }
            : item,
        ),
      );
      logActivity({
        title: `${device.name} marked ${nextStatus}`,
        description: `Simulated connection state changed for preview.`,
        category: 'device',
        sourceDevice: device.name,
        status: nextStatus === 'online' ? 'completed' : 'attention',
      });
      notify({
        title: `${device.name} is now ${nextStatus}`,
        description:
          nextStatus === 'online'
            ? 'Simulated mesh connection restored.'
            : 'Offline warning active until reconnected.',
        variant: nextStatus === 'online' ? 'success' : 'warning',
        kind: nextStatus === 'offline' ? 'offline' : 'activity',
      });
    },
    [devices, logActivity, notify],
  );

  const sendMockHandoff = useCallback(
    (deviceId: string, payloadType: 'clipboard' | 'file') => {
      const device = devices.find((d) => d.id === deviceId);
      if (!device) return;
      if (device.status === 'offline') {
        notify({
          title: `${device.name} is offline`,
          description: 'Reconnect this mock device before sending a handoff.',
          variant: 'warning',
          kind: 'offline',
        });
        return;
      }
      const label = payloadType === 'clipboard' ? 'Clipboard snippet' : 'Sample document';
      logActivity({
        title: `Sent ${label.toLowerCase()} to ${device.name}`,
        description: `Simulated ${payloadType} handoff preview completed.`,
        category: payloadType === 'clipboard' ? 'clipboard' : 'device',
        sourceDevice: 'Web Console',
        targetDevice: device.name,
        status: 'simulated',
      });
      notify({
        title: `${label} sent to ${device.name}`,
        description: 'Simulated local mesh handoff complete.',
        variant: 'success',
      });
    },
    [devices, logActivity, notify],
  );

  const toggleDeviceTrust = useCallback(
    (deviceId: string) => {
      const device = devices.find((d) => d.id === deviceId);
      if (!device) return;
      const nextTrusted = !device.trusted;
      setDevices((prev) =>
        prev.map((item) =>
          item.id === deviceId
            ? {
                ...item,
                trusted: nextTrusted,
                authorizationStatus: nextTrusted ? 'authorised' : 'unauthorised',
                verificationStatus: nextTrusted
                  ? item.verificationStatus === 'revoked'
                    ? 'verified'
                    : item.verificationStatus
                  : 'unverified',
              }
            : item,
        ),
      );
      logActivity({
        title: `${device.name} ${nextTrusted ? 'trusted' : 'untrusted'}`,
        description: `Mock trust badge toggled in device inspector.`,
        category: 'security',
        sourceDevice: 'Web Console',
        targetDevice: device.name,
        status: 'completed',
      });
    },
    [devices, logActivity],
  );

  const toggleDevicePermission = useCallback(
    (deviceId: string, key: DevicePermissionKey) => {
      const device = devices.find((d) => d.id === deviceId);
      if (!device) return;
      const next = !device.devicePermissions[key];
      const def = DEVICE_PERMISSION_DEFINITIONS.find((d) => d.key === key);
      setDevices((prev) =>
        prev.map((item) =>
          item.id === deviceId
            ? {
                ...item,
                devicePermissions: {
                  ...item.devicePermissions,
                  [key]: next,
                },
              }
            : item,
        ),
      );
      logActivity({
        title: `${device.name}: ${def?.label ?? key}`,
        description: `Mock permission set to ${next ? 'Allowed' : 'Blocked'}.`,
        category: 'security',
        sourceDevice: 'Web Console',
        targetDevice: device.name,
        status: 'completed',
      });
    },
    [devices, logActivity],
  );

  const setAllDevicePermissions = useCallback(
    (deviceId: string, enabled: boolean) => {
      const device = devices.find((d) => d.id === deviceId);
      if (!device) return;
      setDevices((prev) =>
        prev.map((item) =>
          item.id === deviceId
            ? {
                ...item,
                devicePermissions: {
                  appLaunching: enabled,
                  keyboardAutomation: enabled,
                  fileAccess: enabled,
                  screenInteraction: enabled,
                  systemInfo: enabled,
                  voiceExecution: enabled,
                },
              }
            : item,
        ),
      );
      logActivity({
        title: `${device.name}: all permissions ${enabled ? 'allowed' : 'blocked'}`,
        description: 'Bulk mock device permission update applied.',
        category: 'security',
        sourceDevice: 'Web Console',
        targetDevice: device.name,
        status: enabled ? 'completed' : 'attention',
      });
      notify({
        title: enabled ? 'All mock permissions enabled' : 'All mock permissions blocked',
        description: `Updated policy for ${device.name}.`,
        variant: enabled ? 'success' : 'warning',
        kind: 'system',
      });
    },
    [devices, logActivity, notify],
  );

  const verifyDevice = useCallback(
    (deviceId: string) => {
      const device = devices.find((d) => d.id === deviceId);
      if (!device) return;
      setDevices((prev) =>
        prev.map((item) =>
          item.id === deviceId
            ? {
                ...item,
                verificationStatus: 'verified',
                authorizationStatus: 'authorised',
                trusted: true,
                keyFingerprint: item.keyFingerprint.includes('pending')
                  ? generateMockFingerprint()
                  : item.keyFingerprint,
                connectionHistory: [
                  makeHistoryEvent('authorised', 'Device identity verified (mock)'),
                  ...item.connectionHistory,
                ].slice(0, 12),
              }
            : item,
        ),
      );
      logActivity({
        title: `Verified ${device.name}`,
        description: 'Mock cryptographic fingerprint approved and authorised.',
        category: 'security',
        sourceDevice: 'Web Console',
        targetDevice: device.name,
        status: 'completed',
      });
      notify({
        title: `${device.name} verified`,
        description: 'Device is now marked verified and authorised.',
        variant: 'success',
        kind: 'system',
      });
    },
    [devices, logActivity, notify],
  );

  const revokeDeviceAccess = useCallback(
    (deviceId: string) => {
      const device = devices.find((d) => d.id === deviceId);
      if (!device) return;
      setDevices((prev) =>
        prev.map((item) =>
          item.id === deviceId
            ? {
                ...item,
                status: 'offline',
                latencyMs: null,
                networkStatus: 'Access revoked',
                trusted: false,
                authorizationStatus: 'unauthorised',
                verificationStatus: 'revoked',
                lastSeen: 'Access revoked',
                devicePermissions: {
                  appLaunching: false,
                  keyboardAutomation: false,
                  fileAccess: false,
                  screenInteraction: false,
                  systemInfo: false,
                  voiceExecution: false,
                },
                connectionHistory: [
                  makeHistoryEvent('revoked', 'Device access revoked by owner (mock)', null),
                  ...item.connectionHistory,
                ].slice(0, 12),
              }
            : item,
        ),
      );
      logActivity({
        title: `Revoked access for ${device.name}`,
        description: 'Mock device disconnected and marked unauthorised.',
        category: 'security',
        sourceDevice: 'Web Console',
        targetDevice: device.name,
        status: 'attention',
      });
      notify({
        title: `Access revoked for ${device.name}`,
        description: 'Device disconnected and all mock permissions blocked.',
        variant: 'error',
        kind: 'system',
      });
    },
    [devices, logActivity, notify],
  );

  const authoriseDevice = useCallback(
    (deviceId: string) => {
      const device = devices.find((d) => d.id === deviceId);
      if (!device) return;
      setDevices((prev) =>
        prev.map((item) =>
          item.id === deviceId
            ? {
                ...item,
                trusted: true,
                authorizationStatus: 'authorised',
                verificationStatus: 'verified',
                networkStatus: item.status === 'offline' ? 'Unreachable' : item.networkStatus,
                keyFingerprint: item.keyFingerprint.includes('pending')
                  ? generateMockFingerprint()
                  : item.keyFingerprint,
                devicePermissions: { ...DEFAULT_DEVICE_PERMISSIONS },
                connectionHistory: [
                  makeHistoryEvent('authorised', 'Device re-authorised (mock)'),
                  ...item.connectionHistory,
                ].slice(0, 12),
              }
            : item,
        ),
      );
      logActivity({
        title: `Authorised ${device.name}`,
        description: 'Device access restored with default mock permissions.',
        category: 'security',
        sourceDevice: 'Web Console',
        targetDevice: device.name,
        status: 'completed',
      });
      notify({
        title: `${device.name} authorised`,
        description: 'Default mock permissions restored. Reconnect to bring online.',
        variant: 'success',
        kind: 'system',
      });
    },
    [devices, logActivity, notify],
  );

  const pairMockDevice = useCallback(
    (input: AddDeviceInput): Device => {
      const octet = 90 + Math.floor(Math.random() * 120);
      const latency = 18 + Math.floor(Math.random() * 15);
      const network =
        input.formFactor === 'desktop' ? 'Ethernet · Local Mesh' : 'Wi-Fi 6 · Local Mesh';
      const newDevice: Device = {
        id: `dev-${input.platform}-${Date.now()}`,
        deviceCode: generateMockDeviceCode(input.platform),
        name: input.name.trim(),
        platform: input.platform,
        formFactor: input.formFactor,
        osVersion: input.platform === 'windows' ? 'Windows 11 Pro 24H2' : 'Android 15',
        model: input.model.trim() || (input.platform === 'windows' ? 'Windows PC' : 'Android Device'),
        status: 'online',
        batteryPercent: input.formFactor === 'desktop' ? null : 88,
        isCharging: false,
        latencyMs: latency,
        networkStatus: network,
        lastSeen: 'Active now',
        lastSynced: 'Just now',
        lastHeartbeat: 'Just now',
        localAddress: `192.168.1.${octet}`,
        agentVersion: 'v0.1.0-mock',
        capabilities:
          input.platform === 'windows'
            ? ['voice', 'clipboard', 'files', 'media', 'lock']
            : ['voice', 'clipboard', 'files', 'notifications'],
        trusted: true,
        authorizationStatus: 'authorised',
        verificationStatus: 'verified',
        keyFingerprint: generateMockFingerprint(),
        devicePermissions: { ...DEFAULT_DEVICE_PERMISSIONS },
        connectionHistory: [
          makeHistoryEvent('connected', `Paired and joined over ${network}`, latency),
          makeHistoryEvent('authorised', 'Simulated pairing code verified'),
        ],
      };
      setDevices((prev) => [newDevice, ...prev]);
      logActivity({
        title: `Paired ${newDevice.name}`,
        description: `Added mock ${input.platform === 'windows' ? 'Windows' : 'Android'} device (${newDevice.deviceCode}).`,
        category: 'device',
        sourceDevice: newDevice.name,
        status: 'simulated',
      });
      notify({
        title: `Paired ${newDevice.name}`,
        description: 'Authorised and added as a simulated device.',
        variant: 'success',
        kind: 'system',
      });
      return newDevice;
    },
    [logActivity, notify],
  );

  const removeDevice = useCallback(
    (deviceId: string) => {
      const device = devices.find((d) => d.id === deviceId);
      if (!device) return;
      setDevices((prev) => prev.filter((item) => item.id !== deviceId));
      logActivity({
        title: `Removed ${device.name}`,
        description: `Simulated device removed from the mock mesh.`,
        category: 'device',
        sourceDevice: 'Web Console',
        targetDevice: device.name,
        status: 'attention',
      });
      notify({
        title: `Removed ${device.name}`,
        description: 'Mock device entry deleted.',
        variant: 'info',
      });
    },
    [devices, logActivity, notify],
  );

  const addMockUser = useCallback(
    (input: AddUserInput) => {
      const parts = input.name.trim().split(/\s+/);
      const initials = parts
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() ?? '')
        .join('') || 'U';
      const user: AuthorizedUser = {
        id: `usr-${Date.now()}`,
        name: input.name.trim(),
        email: input.email.trim(),
        initials,
        role: input.role,
        allowedDeviceIds: [],
        linkedDevices: 0,
        status: 'pending',
        lastVerified: 'Awaiting mock invite',
      };
      setUsers((prev) => [...prev, user]);
      logActivity({
        title: `Added mock user ${user.name}`,
        description: `Role assigned: ${user.role} (simulated UI only).`,
        category: 'security',
        sourceDevice: 'Web Console',
        status: 'simulated',
      });
      notify({
        title: `Invited ${user.name}`,
        description: 'Added to mock authorised users list.',
        variant: 'success',
      });
    },
    [logActivity, notify],
  );

  const approveMockUser = useCallback(
    (userId: string) => {
      const target = users.find((u) => u.id === userId);
      if (!target) return;
      setUsers((prev) =>
        prev.map((u) =>
          u.id === userId
            ? { ...u, status: 'active', lastVerified: `Today, ${formatTimeNow()}` }
            : u,
        ),
      );
      logActivity({
        title: `Activated ${target.name}`,
        description: 'Mock invite approved and access activated.',
        category: 'security',
        sourceDevice: 'Web Console',
        status: 'completed',
      });
      notify({
        title: `${target.name} is now active`,
        description: 'Mock account approved for paired devices.',
        variant: 'success',
        kind: 'security',
      });
    },
    [users, logActivity, notify],
  );

  const toggleUserSuspension = useCallback(
    (userId: string) => {
      const target = users.find((u) => u.id === userId);
      if (!target) return;
      const nextStatus = target.status === 'suspended' ? 'active' : 'suspended';
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, status: nextStatus } : u)),
      );
      logActivity({
        title: `${target.name} access ${nextStatus}`,
        description: `Mock access status toggled in Security console.`,
        category: 'security',
        sourceDevice: 'Web Console',
        status: nextStatus === 'active' ? 'completed' : 'attention',
      });
    },
    [users, logActivity],
  );

  const revokeUserAccess = useCallback(
    (userId: string) => {
      const target = users.find((u) => u.id === userId);
      if (!target) return;
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, status: 'revoked' } : u)),
      );
      logActivity({
        title: `Revoked access for ${target.name}`,
        description: 'Mock user access revoked; profile kept for optional restoration.',
        category: 'security',
        sourceDevice: 'Web Console',
        status: 'attention',
      });
      notify({
        title: `Access revoked for ${target.name}`,
        description: 'Use Restore Access anytime to re-authorise this mock profile.',
        variant: 'warning',
        kind: 'security',
      });
    },
    [users, logActivity, notify],
  );

  const restoreUserAccess = useCallback(
    (userId: string) => {
      const target = users.find((u) => u.id === userId);
      if (!target) return;
      setUsers((prev) =>
        prev.map((u) =>
          u.id === userId
            ? { ...u, status: 'active', lastVerified: `Today, ${formatTimeNow()}` }
            : u,
        ),
      );
      logActivity({
        title: `Restored ${target.name}`,
        description: 'Authorised mock access restored by primary admin.',
        category: 'security',
        sourceDevice: 'Web Console',
        status: 'completed',
      });
      notify({
        title: `${target.name} restored`,
        description: 'Authorised mock user access is active again.',
        variant: 'success',
        kind: 'security',
      });
    },
    [users, logActivity, notify],
  );

  const revokeUser = useCallback(
    (userId: string) => {
      const target = users.find((u) => u.id === userId);
      if (!target) return;
      setUsers((prev) => prev.filter((u) => u.id !== userId));
      logActivity({
        title: `Removed user ${target.name}`,
        description: `Deleted from mock authorised users list.`,
        category: 'security',
        sourceDevice: 'Web Console',
        status: 'attention',
      });
      notify({
        title: `Removed ${target.name}`,
        description: 'Deleted from mock security directory.',
        variant: 'info',
        kind: 'security',
      });
    },
    [users, logActivity, notify],
  );

  const toggleUserDeviceAccess = useCallback(
    (userId: string, deviceId: string) => {
      const user = users.find((u) => u.id === userId);
      const device = devices.find((d) => d.id === deviceId);
      if (!user || !device) return;
      const hadAccess = user.allowedDeviceIds.includes(deviceId);
      setUsers((prev) =>
        prev.map((u) => {
          if (u.id !== userId) return u;
          const nextIds = hadAccess
            ? u.allowedDeviceIds.filter((id) => id !== deviceId)
            : [...u.allowedDeviceIds, deviceId];
          return { ...u, allowedDeviceIds: nextIds, linkedDevices: nextIds.length };
        }),
      );
      logActivity({
        title: `${user.name} · ${device.name}`,
        description: `Mock device access ${hadAccess ? 'removed' : 'granted'}.`,
        category: 'security',
        sourceDevice: 'Web Console',
        targetDevice: device.name,
        status: 'completed',
      });
    },
    [devices, logActivity, users],
  );

  const revokeSession = useCallback(
    (sessionId: string) => {
      const session = sessions.find((s) => s.id === sessionId);
      if (!session || session.current) return;
      setSessions((prev) =>
        prev.map((s) =>
          s.id === sessionId ? { ...s, status: 'revoked', lastActive: 'Signed out' } : s,
        ),
      );
      logActivity({
        title: `Signed out session on ${session.deviceName}`,
        description: `Mock session for ${session.userName} terminated.`,
        category: 'security',
        sourceDevice: 'Web Console',
        targetDevice: session.deviceName,
        status: 'attention',
      });
      notify({
        title: `Session ended (${session.deviceName})`,
        description: `${session.userName} was signed out in mock mode.`,
        variant: 'info',
        kind: 'security',
      });
    },
    [logActivity, notify, sessions],
  );

  const revokeOtherSessions = useCallback(() => {
    setSessions((prev) =>
      prev.map((s) =>
        s.current ? s : { ...s, status: 'revoked', lastActive: 'Signed out' },
      ),
    );
    logActivity({
      title: 'Signed out all other sessions',
      description: 'Only the current mock browser console session remains active.',
      category: 'security',
      sourceDevice: 'Web Console',
      status: 'attention',
    });
    notify({
      title: 'All other sessions signed out',
      description: 'Simulated remote sessions revoked.',
      variant: 'warning',
      kind: 'security',
    });
  }, [logActivity, notify]);

  const logLoginEvent = useCallback(
    (input: Omit<LoginActivityEntry, 'id' | 'timestamp'>) => {
      const entry: LoginActivityEntry = {
        ...input,
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        timestamp: `Today, ${formatTimeNow()}`,
      };
      setLoginHistory((prev) => [entry, ...prev].slice(0, 16));
    },
    [],
  );

  const acknowledgeSecurityEvent = useCallback((eventId: string) => {
    setSecurityEvents((prev) =>
      prev.map((e) => (e.id === eventId ? { ...e, acknowledged: true } : e)),
    );
  }, []);

  const simulateSuspiciousAlert = useCallback(() => {
    const time = formatTimeNow();
    const newEvent: SecurityEvent = {
      id: `sec-${Date.now()}`,
      title: 'Suspicious device handshake attempt',
      description:
        'Unrecognised simulated endpoint attempted to request access using an expired pairing code.',
      severity: 'critical',
      timestamp: time,
      sourceDevice: 'Unknown Device (203.0.113.88)',
      acknowledged: false,
    };
    setSecurityEvents((prev) => [newEvent, ...prev].slice(0, 15));
    setLoginHistory((prev) =>
      [
        {
          id: `log-${Date.now()}`,
          userName: 'Unknown Client',
          deviceName: 'Unrecognised Endpoint',
          method: 'Expired Code (Mock)',
          timestamp: `Today, ${time}`,
          location: '203.0.113.88 · External',
          status: 'suspicious' as const,
        },
        ...prev,
      ].slice(0, 16),
    );
    notify({
      title: 'Suspicious access alert (simulated)',
      description: 'Unrecognised handshake flagged in Security.',
      variant: 'error',
      kind: 'security',
    });
  }, [notify]);

  const toggleAuthMethod = useCallback(
    (methodId: string) => {
      const method = authMethods.find((m) => m.id === methodId);
      if (!method) return;
      const next = !method.enabled;
      setAuthMethods((prev) =>
        prev.map((m) => (m.id === methodId ? { ...m, enabled: next } : m)),
      );
      logActivity({
        title: `${method.name} ${next ? 'enabled' : 'disabled'}`,
        description: `Mock authentication method setting updated.`,
        category: 'security',
        sourceDevice: 'Web Console',
        status: 'completed',
      });
    },
    [authMethods, logActivity],
  );

  const togglePermission = useCallback(
    (permissionId: string) => {
      const perm = permissions.find((p) => p.id === permissionId);
      if (!perm) return;
      const next = !perm.enabled;
      setPermissions((prev) =>
        prev.map((p) => (p.id === permissionId ? { ...p, enabled: next } : p)),
      );
      logActivity({
        title: `Permission: ${perm.name}`,
        description: `Set to ${next ? 'Allowed' : 'Blocked'} in mock policy matrix.`,
        category: 'security',
        sourceDevice: 'Web Console',
        status: 'completed',
      });
    },
    [permissions, logActivity],
  );

  const updatePreferences = useCallback((patch: Partial<AppPreferences>) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetPreferencesOnly = useCallback(() => {
    setPreferences(INITIAL_PREFERENCES);
    pushToast({
      title: 'Preferences reset to defaults',
      description: 'Devices, users, and history were kept intact.',
      variant: 'success',
    });
  }, [pushToast]);

  const clearConversation = useCallback(() => {
    setConversation([]);
    notify({
      title: 'Conversation cleared',
      description: 'Simulated transcript emptied. Start a new voice or text command anytime.',
      variant: 'info',
      kind: 'system',
    });
  }, [notify]);

  const resetMockData = useCallback(() => {
    setDevices(INITIAL_DEVICES);
    setActivities(INITIAL_ACTIVITIES);
    setConversation(INITIAL_CONVERSATION);
    setUsers(INITIAL_USERS);
    setSessions(INITIAL_SESSIONS);
    setLoginHistory(INITIAL_LOGIN_HISTORY);
    setSecurityEvents(INITIAL_SECURITY_EVENTS);
    setNotifications(INITIAL_NOTIFICATIONS);
    setAuthMethods(INITIAL_AUTH_METHODS);
    setPermissions(INITIAL_PERMISSIONS);
    setPreferences(INITIAL_PREFERENCES);
    setAssistantModeState('online');
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    pushToast({
      title: 'Mock data restored',
      description: 'All devices, permissions, users, sessions, and preferences returned to defaults.',
      variant: 'success',
    });
  }, [pushToast]);

  const value: AppContextValue = {
    devices,
    activities,
    conversation,
    setConversation,
    users,
    sessions,
    loginHistory,
    securityEvents,
    notifications,
    authMethods,
    permissions,
    preferences,
    assistantMode,
    setAssistantMode,
    toasts,
    notify,
    dismissToast,
    pauseToast,
    resumeToast,
    markNotificationRead,
    markAllNotificationsRead,
    dismissNotification,
    clearNotifications,
    logActivity,
    clearActivities,
    pingDevice,
    syncDevice,
    renameDevice,
    sendMockHandoff,
    toggleDeviceStatus,
    toggleDeviceTrust,
    toggleDevicePermission,
    setAllDevicePermissions,
    verifyDevice,
    revokeDeviceAccess,
    authoriseDevice,
    pairMockDevice,
    removeDevice,
    addMockUser,
    approveMockUser,
    toggleUserSuspension,
    revokeUserAccess,
    restoreUserAccess,
    revokeUser,
    toggleUserDeviceAccess,
    revokeSession,
    revokeOtherSessions,
    logLoginEvent,
    acknowledgeSecurityEvent,
    simulateSuspiciousAlert,
    toggleAuthMethod,
    togglePermission,
    updatePreferences,
    resetPreferencesOnly,
    clearConversation,
    resetMockData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
