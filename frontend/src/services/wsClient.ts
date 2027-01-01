import type { WebSocketMessage, WebSocketState } from './types';

export type WebSocketListener = (message: WebSocketMessage) => void;
export type WebSocketStateListener = (state: WebSocketState) => void;

export interface WebSocketClient {
  readonly state: WebSocketState;
  connect(): void;
  disconnect(): void;
  send<T>(message: WebSocketMessage<T>): boolean;
  subscribe(listener: WebSocketListener): () => void;
  onStateChange(listener: WebSocketStateListener): () => void;
}

/**
 * Local-only WebSocket client abstraction prepared for future real-time relay
 * between the frontend, Windows backend, Android backend, and integration backend.
 *
 * Opens NO network socket in prototype mode.
 */
export function createMockWebSocketClient(): WebSocketClient {
  let state: WebSocketState = 'disconnected';
  const listeners = new Set<WebSocketListener>();
  const stateListeners = new Set<WebSocketStateListener>();

  const setState = (next: WebSocketState) => {
    state = next;
    stateListeners.forEach((fn) => fn(next));
  };

  return {
    get state() {
      return state;
    },

    connect() {
      if (state === 'connected') return;
      setState('connecting');
      setState('connected');
    },

    disconnect() {
      setState('disconnected');
    },

    send<T>(message: WebSocketMessage<T>) {
      if (state !== 'connected') return false;
      const echo: WebSocketMessage = {
        ...message,
        timestamp: new Date().toISOString(),
        source: 'mock',
      };
      listeners.forEach((fn) => fn(echo));
      return true;
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    onStateChange(listener) {
      stateListeners.add(listener);
      return () => {
        stateListeners.delete(listener);
      };
    },
  };
}
