/**
 * Centralised frontend service layer prepared for future integration with:
 *   1. Windows laptop backend (backend/laptop-backend/)
 *   2. Android mobile backend (backend/mobile-backend/)
 *   3. Central integration backend (backend/integration-backend/)
 *
 * All adapters currently run in mock-only mode with zero live network calls.
 */

export { INTEGRATION_STATUS, SERVICE_CONFIG, type BackendServiceConfig } from './config';
export {
  createApiClient,
  createErrorResponse,
  createSuccessResponse,
  defaultApiClient,
  makeRequestId,
} from './apiClient';
export {
  createMockDeviceService,
  type DeviceCommandRequest,
  type DeviceCommandResult,
  type DeviceCommunicationService,
  type PairingRequest,
  type PairingSession,
} from './deviceService';
export {
  createMockAuthService,
  type AuthService,
  type VerificationChallengeResult,
} from './authService';
export {
  createMockWebSocketClient,
  type WebSocketClient,
  type WebSocketListener,
  type WebSocketStateListener,
} from './wsClient';
export type {
  ApiClient,
  ApiError,
  ApiErrorCode,
  ApiResponse,
  ConnectionStatus,
  RequestOptions,
  WebSocketMessage,
  WebSocketState,
} from './types';
