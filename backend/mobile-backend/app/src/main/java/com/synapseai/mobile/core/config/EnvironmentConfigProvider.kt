package com.synapseai.mobile.core.config

import com.synapseai.mobile.BuildConfig

/**
 * Builds the active [ApiConfig] from generated [BuildConfig] fields.
 * Keeping this lookup isolated keeps BuildConfig references out of business logic and UI code.
 */
object EnvironmentConfigProvider {
    fun current(): ApiConfig = ApiConfig(
        environment = AppEnvironment.fromKey(BuildConfig.APP_ENV),
        apiBaseUrl = BuildConfig.API_BASE_URL,
        wsBaseUrl = BuildConfig.WS_BASE_URL,
        connectTimeoutMs = BuildConfig.CONNECT_TIMEOUT_MS,
        readTimeoutMs = BuildConfig.READ_TIMEOUT_MS,
        writeTimeoutMs = BuildConfig.WRITE_TIMEOUT_MS,
        enableVerboseLogging = BuildConfig.ENABLE_VERBOSE_LOGGING,
        apiClientVersion = BuildConfig.VERSION_NAME,
    )
}
