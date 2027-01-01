import { SERVICE_CONFIG, type BackendServiceConfig } from './config';
import type { ApiClient, ApiError, ApiResponse, RequestOptions } from './types';

export function makeRequestId(): string {
  return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createSuccessResponse<T>(
  data: T,
  source: 'mock' | 'live' = 'mock',
): ApiResponse<T> {
  return {
    ok: true,
    data,
    meta: {
      requestId: makeRequestId(),
      timestamp: new Date().toISOString(),
      source,
    },
  };
}

export function createErrorResponse<T = never>(
  error: ApiError,
  source: 'mock' | 'live' = 'mock',
): ApiResponse<T> {
  return {
    ok: false,
    error,
    meta: {
      requestId: makeRequestId(),
      timestamp: new Date().toISOString(),
      source,
    },
  };
}

/**
 * Reusable API client boundary prepared for future central integration backend calls.
 *
 * Intentionally does NOT perform live network requests or return fake server successes
 * while VITE_USE_MOCK_SERVICES is enabled or VITE_API_BASE_URL is empty.
 */
export function createApiClient(config: BackendServiceConfig = SERVICE_CONFIG): ApiClient {
  return {
    isMock: config.useMockServices,
    async request<T>(path: string, _options?: RequestOptions): Promise<ApiResponse<T>> {
      if (config.useMockServices) {
        return createErrorResponse<T>(
          {
            code: 'MOCK_MODE_ACTIVE',
            message: `Live request to "${path}" skipped because frontend is running in mock mode.`,
          },
          'mock',
        );
      }

      if (!config.apiBaseUrl) {
        return createErrorResponse<T>(
          {
            code: 'NOT_CONFIGURED',
            message: 'VITE_API_BASE_URL is not configured. Connect the central integration backend first.',
          },
          'live',
        );
      }

      // Integration seam: wire fetch() + auth headers + timeout handling here when backend is live.
      return createErrorResponse<T>(
        {
          code: 'NOT_CONFIGURED',
          message: `Backend client adapter for "${path}" is not activated in this prototype build.`,
        },
        'live',
      );
    },
  };
}

export const defaultApiClient = createApiClient();
