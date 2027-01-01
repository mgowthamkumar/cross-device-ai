import type { Device, DevicePermissionKey } from '../types';
import { createErrorResponse, createSuccessResponse } from './apiClient';
import type { ApiResponse, ConnectionStatus } from './types';

export interface PairingRequest {
  name: string;
  platform: Device['platform'];
  formFactor: Device['formFactor'];
  model?: string;
}

export interface PairingSession {
  pairingCode: string;
  expiresAt: string;
  platform: Device['platform'];
}

export interface DeviceCommandRequest {
  deviceId: string;
  command: string;
  category?: string;
}

export interface DeviceCommandResult {
  deviceId: string;
  acknowledged: boolean;
  latencyMs: number;
  summary: string;
}

export interface DeviceCommunicationService {
  readonly connectionStatus: ConnectionStatus;
  listDevices(): Promise<ApiResponse<Device[]>>;
  createPairingSession(request: PairingRequest): Promise<ApiResponse<PairingSession>>;
  pingDevice(deviceId: string): Promise<ApiResponse<{ deviceId: string; latencyMs: number }>>;
  syncDevice(deviceId: string): Promise<ApiResponse<{ deviceId: string; syncedAt: string }>>;
  updatePermission(
    deviceId: string,
    permission: DevicePermissionKey,
    enabled: boolean,
  ): Promise<ApiResponse<{ deviceId: string; permission: DevicePermissionKey; enabled: boolean }>>;
  sendCommand(request: DeviceCommandRequest): Promise<ApiResponse<DeviceCommandResult>>;
  revokeDevice(deviceId: string): Promise<ApiResponse<{ deviceId: string; revoked: boolean }>>;
}

/**
 * In-memory mock adapter implementing DeviceCommunicationService.
 * Performs zero network calls and never executes real Windows/Android actions.
 */
export function createMockDeviceService(
  getDevices: () => Device[],
): DeviceCommunicationService {
  return {
    connectionStatus: 'disconnected',

    async listDevices() {
      return createSuccessResponse(getDevices(), 'mock');
    },

    async createPairingSession(request) {
      if (!request.name.trim()) {
        return createErrorResponse({
          code: 'VALIDATION_ERROR',
          message: 'Device name is required to create a pairing session.',
        });
      }
      const code = `${Math.floor(100 + Math.random() * 900)}-${Math.floor(100 + Math.random() * 900)}`;
      return createSuccessResponse({
        pairingCode: code,
        expiresAt: new Date(Date.now() + 120_000).toISOString(),
        platform: request.platform,
      });
    },

    async pingDevice(deviceId) {
      const target = getDevices().find((d) => d.id === deviceId);
      if (!target) {
        return createErrorResponse({ code: 'NOT_FOUND', message: 'Device not found.' });
      }
      if (target.status === 'offline') {
        return createErrorResponse({
          code: 'DEVICE_OFFLINE',
          message: `${target.name} is offline.`,
        });
      }
      const latencyMs = Math.max(8, (target.latencyMs ?? 20) + Math.floor(Math.random() * 7 - 3));
      return createSuccessResponse({ deviceId, latencyMs });
    },

    async syncDevice(deviceId) {
      const target = getDevices().find((d) => d.id === deviceId);
      if (!target) {
        return createErrorResponse({ code: 'NOT_FOUND', message: 'Device not found.' });
      }
      if (target.status === 'offline') {
        return createErrorResponse({
          code: 'DEVICE_OFFLINE',
          message: `Cannot sync offline device ${target.name}.`,
        });
      }
      return createSuccessResponse({ deviceId, syncedAt: new Date().toISOString() });
    },

    async updatePermission(deviceId, permission, enabled) {
      const target = getDevices().find((d) => d.id === deviceId);
      if (!target) {
        return createErrorResponse({ code: 'NOT_FOUND', message: 'Device not found.' });
      }
      return createSuccessResponse({ deviceId, permission, enabled });
    },

    async sendCommand(request) {
      const target = getDevices().find((d) => d.id === request.deviceId);
      if (!target) {
        return createErrorResponse({ code: 'NOT_FOUND', message: 'Target device not found.' });
      }
      if (target.status === 'offline') {
        return createErrorResponse({
          code: 'DEVICE_OFFLINE',
          message: `${target.name} is unreachable.`,
        });
      }
      return createSuccessResponse({
        deviceId: target.id,
        acknowledged: true,
        latencyMs: target.latencyMs ?? 20,
        summary: `Mock command acknowledged by ${target.name}: "${request.command}".`,
      });
    },

    async revokeDevice(deviceId) {
      const target = getDevices().find((d) => d.id === deviceId);
      if (!target) {
        return createErrorResponse({ code: 'NOT_FOUND', message: 'Device not found.' });
      }
      return createSuccessResponse({ deviceId, revoked: true });
    },
  };
}
