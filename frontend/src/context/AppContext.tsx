import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  INITIAL_ACTIVITIES,
  INITIAL_AUTH_METHODS,
  INITIAL_CONVERSATION,
  INITIAL_DEVICES,
  INITIAL_PERMISSIONS,
  INITIAL_PREFERENCES,
  INITIAL_USERS,
} from '../data/mockData';
import { useToasts, type ToastInput } from '../hooks/useToasts';
import type {
  ActivityCategory,
  ActivityEntry,
  AppPreferences,
  AssistantMode,
  AuthMethod,
  AuthorizedUser,
  Device,
  DevicePlatform,
  DeviceStatus,
  PermissionSetting,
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
  authMethods: AuthMethod[];
  permissions: PermissionSetting[];
  preferences: AppPreferences;
  assistantMode: AssistantMode;
}

function formatTimeNow(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

function loadInitialState(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      return {
        devices: Array.isArray(parsed.devices) ? parsed.devices : INITIAL_DEVICES,
        activities: Array.isArray(parsed.activities) ? parsed.activities : INITIAL_ACTIVITIES,
        conversation: Array.isArray(parsed.conversation) ? parsed.conversation : INITIAL_CONVERSATION,
        users: Array.isArray(parsed.users) ? parsed.users : INITIAL_USERS,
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
  logActivity: (input: LogActivityInput) => void;
  clearActivities: () => void;
  pingDevice: (deviceId: string) => void;
  sendMockHandoff: (deviceId: string, payloadType: 'clipboard' | 'file') => void;
  toggleDeviceStatus: (deviceId: string) => void;
  toggleDeviceTrust: (deviceId: string) => void;
  pairMockDevice: (input: AddDeviceInput) => void;
  removeDevice: (deviceId: string) => void;
  addMockUser: (input: AddUserInput) => void;
  approveMockUser: (userId: string) => void;
  toggleUserSuspension: (userId: string) => void;
  revokeUser: (userId: string) => void;
  toggleAuthMethod: (methodId: string) => void;
  togglePermission: (permissionId: string) => void;
  updatePreferences: (patch: Partial<AppPreferences>) => void;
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
  const [authMethods, setAuthMethods] = useState<AuthMethod[]>(initial.authMethods);
  const [permissions, setPermissions] = useState<PermissionSetting[]>(initial.permissions);
  const [preferences, setPreferences] = useState<AppPreferences>(initial.preferences);
  const [assistantMode, setAssistantModeState] = useState<AssistantMode>(initial.assistantMode);

  const { toasts, pushToast, dismissToast, pauseToast, resumeToast } = useToasts();

  const notify = useCallback(
    (input: ToastInput) => {
      const kind = input.kind ?? 'activity';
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
        conversation: preferences.saveLocalHistory ? conversation : INITIAL_CONVERSATION.slice(0, 1),
        users,
        authMethods,
        permissions,
        preferences,
        assistantMode,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage write errors
    }
  }, [devices, activities, conversation, users, authMethods, permissions, preferences, assistantMode]);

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
          description: 'Mock ping timed out. Toggle device online to simulate reachability.',
          variant: 'warning',
        });
        return;
      }
      const simulatedMs = Math.max(8, (device.latencyMs ?? 20) + Math.floor(Math.random() * 9 - 4));
      setDevices((prev) =>
        prev.map((item) =>
          item.id === deviceId ? { ...item, latencyMs: simulatedMs, lastSeen: 'Active now' } : item,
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

  const toggleDeviceStatus = useCallback(
    (deviceId: string) => {
      const device = devices.find((d) => d.id === deviceId);
      if (!device) return;
      const nextStatus: DeviceStatus = device.status === 'offline' ? 'online' : 'offline';
      setDevices((prev) =>
        prev.map((item) =>
          item.id === deviceId
            ? {
                ...item,
                status: nextStatus,
                latencyMs: nextStatus === 'online' ? 16 + Math.floor(Math.random() * 18) : null,
                lastSeen: nextStatus === 'online' ? 'Active now' : 'Just went offline',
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
        description: 'Mock device status updated.',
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
        prev.map((item) => (item.id === deviceId ? { ...item, trusted: nextTrusted } : item)),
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

  const pairMockDevice = useCallback(
    (input: AddDeviceInput) => {
      const octet = 90 + Math.floor(Math.random() * 120);
      const newDevice: Device = {
        id: `dev-${input.platform}-${Date.now()}`,
        name: input.name.trim(),
        platform: input.platform,
        formFactor: input.formFactor,
        osVersion: input.platform === 'windows' ? 'Windows 11 Pro 24H2' : 'Android 15',
        model: input.model.trim() || (input.platform === 'windows' ? 'Windows PC' : 'Android Device'),
        status: 'online',
        batteryPercent: input.formFactor === 'desktop' ? null : 88,
        isCharging: false,
        latencyMs: 18 + Math.floor(Math.random() * 15),
        lastSeen: 'Active now',
        localAddress: `192.168.1.${octet}`,
        agentVersion: 'v0.1.0-mock',
        capabilities:
          input.platform === 'windows'
            ? ['voice', 'clipboard', 'files', 'media', 'lock']
            : ['voice', 'clipboard', 'files', 'notifications'],
        trusted: true,
      };
      setDevices((prev) => [newDevice, ...prev]);
      logActivity({
        title: `Paired ${newDevice.name}`,
        description: `Added mock ${input.platform === 'windows' ? 'Windows' : 'Android'} device to workspace.`,
        category: 'device',
        sourceDevice: newDevice.name,
        status: 'simulated',
      });
      notify({
        title: `Paired ${newDevice.name}`,
        description: 'Added as a simulated device.',
        variant: 'success',
      });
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

  const revokeUser = useCallback(
    (userId: string) => {
      const target = users.find((u) => u.id === userId);
      if (!target) return;
      setUsers((prev) => prev.filter((u) => u.id !== userId));
      logActivity({
        title: `Revoked ${target.name}`,
        description: `Removed from mock authorised users list.`,
        category: 'security',
        sourceDevice: 'Web Console',
        status: 'attention',
      });
      notify({
        title: `Access revoked for ${target.name}`,
        description: 'Removed from mock security directory.',
        variant: 'info',
        kind: 'security',
      });
    },
    [users, logActivity, notify],
  );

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

  const clearConversation = useCallback(() => {
    setConversation([
      {
        id: `msg-welcome-${Date.now()}`,
        role: 'assistant',
        text: 'Conversation cleared. Tap the microphone or enter a prompt to simulate a new cross-device workflow.',
        timestamp: formatTimeNow(),
        intent: 'System Ready',
        targetDevice: 'All Devices',
      },
    ]);
    notify({ title: 'Conversation cleared', variant: 'info' });
  }, [notify]);

  const resetMockData = useCallback(() => {
    setDevices(INITIAL_DEVICES);
    setActivities(INITIAL_ACTIVITIES);
    setConversation(INITIAL_CONVERSATION);
    setUsers(INITIAL_USERS);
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
      description: 'All devices, permissions, and preferences returned to defaults.',
      variant: 'success',
    });
  }, [pushToast]);

  const value: AppContextValue = {
    devices,
    activities,
    conversation,
    setConversation,
    users,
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
    logActivity,
    clearActivities,
    pingDevice,
    sendMockHandoff,
    toggleDeviceStatus,
    toggleDeviceTrust,
    pairMockDevice,
    removeDevice,
    addMockUser,
    approveMockUser,
    toggleUserSuspension,
    revokeUser,
    toggleAuthMethod,
    togglePermission,
    updatePreferences,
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
