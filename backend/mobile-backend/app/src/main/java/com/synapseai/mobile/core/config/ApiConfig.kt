package com.synapseai.mobile.core.config

/**
 * Immutable runtime configuration shared across networking, logging, and future relay layers.
 *
 * Contains zero secrets or credentials.
 */
data class ApiConfig(
    val environment: AppEnvironment,
    val apiBaseUrl: String,
    val wsBaseUrl: String,
    val connectTimeoutMs: Long,
    val readTimeoutMs: Long,
    val writeTimeoutMs: Long,
    val enableVerboseLogging: Boolean,
    val apiClientVersion: String,
) {
    init {
        require(apiBaseUrl.isNotBlank()) { "apiBaseUrl must not be blank" }
        require(wsBaseUrl.isNotBlank()) { "wsBaseUrl must not be blank" }
        require(connectTimeoutMs > 0L) { "connectTimeoutMs must be positive" }
        require(readTimeoutMs > 0L) { "readTimeoutMs must be positive" }
        require(writeTimeoutMs > 0L) { "writeTimeoutMs must be positive" }
    }

    /**
     * Builds a normalized full URL for the given relative path from [ApiEndpoints].
     */
    fun endpointUrl(relativePath: String): String = ApiEndpoints.resolve(apiBaseUrl, relativePath)

    /**
     * Returns true when [apiBaseUrl] uses the placeholder domain rather than a real backend host.
     */
    val isPlaceholderEndpoint: Boolean
        get() = apiBaseUrl.contains(".invalid", ignoreCase = true) ||
            apiBaseUrl.contains("10.0.2.2")
}
