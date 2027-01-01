export type ApiErrorCode =
  | 'MOCK_MODE_ACTIVE'
  | 'NOT_CONFIGURED'
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'DEVICE_OFFLINE'
  | 'UNKNOWN';

export interface ApiError {
  code: ApiErrorCode;
  message: string;
  status?: number;
  details?: Record<string, unknown>;
}

export type ApiResponse<T> =
  | {
      ok: true;
      data: T;
      meta: {
        requestId: string;
        timestamp: string;
        source: 'mock' | 'live';
      };
    }
  | {
      ok: false;
      error: ApiError;
      meta: {
        requestId: string;
        timestamp: string;
        source: 'mock' | 'live';
      };
    };

export type ConnectionStatus = 'connected' | 'connecting' | 'reconnecting' | 'disconnected' | 'error';

export type WebSocketState = ConnectionStatus;

export interface WebSocketMessage<TPayload = unknown> {
  type:
    | 'device.status'
    | 'device.telemetry'
    | 'voice.transcript'
    | 'voice.response'
    | 'security.alert'
    | 'sync.ack'
    | 'ping';
  payload: TPayload;
  timestamp: string;
  source?: 'windows-backend' | 'android-backend' | 'integration-backend' | 'mock';
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface ApiClient {
  readonly isMock: boolean;
  request<T>(path: string, options?: RequestOptions): Promise<ApiResponse<T>>;
}
