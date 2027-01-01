import type { ActiveSession, AuthorizedUser } from '../types';
import { createErrorResponse, createSuccessResponse } from './apiClient';
import type { ApiResponse } from './types';

export interface VerificationChallengeResult {
  method: 'fingerprint' | 'voice' | 'pin' | 'mfa';
  verified: boolean;
  checkedAt: string;
  note: string;
}

export interface AuthService {
  listAuthorizedUsers(): Promise<ApiResponse<AuthorizedUser[]>>;
  listSessions(): Promise<ApiResponse<ActiveSession[]>>;
  simulateVerification(
    method: VerificationChallengeResult['method'],
    shouldSucceed?: boolean,
  ): Promise<ApiResponse<VerificationChallengeResult>>;
  revokeSession(sessionId: string): Promise<ApiResponse<{ sessionId: string; revoked: boolean }>>;
  revokeUserAccess(userId: string): Promise<ApiResponse<{ userId: string; revoked: boolean }>>;
}

/**
 * Mock authentication service boundary.
 * Does NOT perform real biometric scanning, voiceprint matching, or credential checks.
 */
export function createMockAuthService(
  getUsers: () => AuthorizedUser[],
  getSessions: () => ActiveSession[],
): AuthService {
  return {
    async listAuthorizedUsers() {
      return createSuccessResponse(getUsers(), 'mock');
    },

    async listSessions() {
      return createSuccessResponse(getSessions(), 'mock');
    },

    async simulateVerification(method, shouldSucceed = true) {
      if (!shouldSucceed) {
        return createErrorResponse({
          code: 'UNAUTHORIZED',
          message: `Simulated ${method} check did not match (mock preview).`,
        });
      }
      return createSuccessResponse({
        method,
        verified: true,
        checkedAt: new Date().toISOString(),
        note: `Simulated ${method} verification passed. No real biometric or credential data was processed.`,
      });
    },

    async revokeSession(sessionId) {
      const found = getSessions().some((s) => s.id === sessionId);
      if (!found) {
        return createErrorResponse({ code: 'NOT_FOUND', message: 'Session not found.' });
      }
      return createSuccessResponse({ sessionId, revoked: true });
    },

    async revokeUserAccess(userId) {
      const found = getUsers().some((u) => u.id === userId);
      if (!found) {
        return createErrorResponse({ code: 'NOT_FOUND', message: 'User not found.' });
      }
      return createSuccessResponse({ userId, revoked: true });
    },
  };
}
