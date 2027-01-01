package com.synapseai.mobile.core.network

import com.synapseai.mobile.core.model.ConnectionState

/**
 * Boundary contracts prepared for later implementation phases.
 *
 * Intentionally contains NO concrete implementations in Phase M1.1.
 */
interface AuthApiContract {
    val isReady: Boolean
        get() = false
}

interface DevicePairingContract {
    val isReady: Boolean
        get() = false
}

interface WebSocketClientContract {
    val connectionState: ConnectionState
        get() = ConnectionState.DISCONNECTED
}

interface VoicePipelineContract {
    val isReady: Boolean
        get() = false
}
