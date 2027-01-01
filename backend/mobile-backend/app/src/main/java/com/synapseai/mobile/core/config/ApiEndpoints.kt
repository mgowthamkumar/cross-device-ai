package com.synapseai.mobile.core.config

/**
 * Centralized endpoint path constants reserved for future backend integration (Phase M1.2+).
 *
 * Paths are kept relative to [ApiConfig.apiBaseUrl] so switching environments only updates base URLs.
 */
object ApiEndpoints {
    const val HEALTH = "health"

    object Auth {
        const val REGISTER_DEVICE = "auth/device/register"
        const val REFRESH_TOKEN = "auth/token/refresh"
        const val REVOKE_SESSION = "auth/session/revoke"
    }

    object Pairing {
        const val REQUEST_CODE = "pairing/request"
        const val VERIFY_CODE = "pairing/verify"
        const val STATUS = "pairing/status"
    }

    object Devices {
        const val LIST = "devices"
        const val HEARTBEAT = "devices/heartbeat"
        const val TELEMETRY = "devices/telemetry"
    }

    object Voice {
        const val COMMAND = "voice/command"
        const val TRANSCRIPT = "voice/transcript"
    }

    /**
     * Resolves a relative endpoint path against [baseUrl] with normalized slashes.
     */
    fun resolve(baseUrl: String, relativePath: String): String {
        val normalizedBase = baseUrl.trimEnd('/')
        val normalizedPath = relativePath.trimStart('/')
        return "$normalizedBase/$normalizedPath"
    }
}
