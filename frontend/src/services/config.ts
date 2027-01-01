export type AppEnvironment = 'development' | 'staging' | 'production';

export interface BackendServiceConfig {
  env: AppEnvironment;
  appVersion: string;
  useMockServices: boolean;
  apiBaseUrl: string;
  wsBaseUrl: string;
  windowsAgentUrl: string;
  androidBridgeUrl: string;
  requestTimeoutMs: number;
}

const rawEnv = import.meta.env;

function parseEnvName(value: string | undefined): AppEnvironment {
  if (value === 'production' || value === 'staging') return value;
  return 'development';
}

function parseTimeout(value: string | undefined): number {
  const num = Number(value);
  return Number.isFinite(num) && num >= 1000 ? num : 10000;
}

export const SERVICE_CONFIG: BackendServiceConfig = {
  env: parseEnvName(rawEnv.VITE_APP_ENV),
  appVersion: '0.4.0-prototype',
  // Defaults to true until the real backend services are deployed and configured.
  useMockServices: rawEnv.VITE_USE_MOCK_SERVICES !== 'false',
  apiBaseUrl: (rawEnv.VITE_API_BASE_URL ?? '').trim(),
  wsBaseUrl: (rawEnv.VITE_WS_BASE_URL ?? '').trim(),
  windowsAgentUrl: (rawEnv.VITE_WINDOWS_AGENT_URL ?? '').trim(),
  androidBridgeUrl: (rawEnv.VITE_ANDROID_BRIDGE_URL ?? '').trim(),
  requestTimeoutMs: parseTimeout(rawEnv.VITE_REQUEST_TIMEOUT_MS),
};

export const INTEGRATION_STATUS = {
  windowsBackend: Boolean(SERVICE_CONFIG.windowsAgentUrl && !SERVICE_CONFIG.useMockServices),
  androidBackend: Boolean(SERVICE_CONFIG.androidBridgeUrl && !SERVICE_CONFIG.useMockServices),
  integrationBackend: Boolean(SERVICE_CONFIG.apiBaseUrl && !SERVICE_CONFIG.useMockServices),
} as const;
