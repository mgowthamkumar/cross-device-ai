package com.synapseai.mobile.core.model

/**
 * Shared connection state model prepared for future WebSocket relay and companion monitoring.
 */
enum class ConnectionState {
    DISCONNECTED,
    CONNECTING,
    CONNECTED,
    RECONNECTING,
    ERROR,
}
