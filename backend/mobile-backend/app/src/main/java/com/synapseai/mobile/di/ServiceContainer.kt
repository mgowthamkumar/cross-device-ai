package com.synapseai.mobile.di

import com.synapseai.mobile.core.config.ApiConfig
import com.synapseai.mobile.core.config.EnvironmentConfigProvider
import com.synapseai.mobile.core.logging.AndroidAppLogger
import com.synapseai.mobile.core.logging.AppLogger
import com.synapseai.mobile.core.logging.LogLevel
import com.synapseai.mobile.core.network.ApiClient
import com.synapseai.mobile.core.network.ApiClientFactory

/**
 * Lightweight manual dependency container keeping configuration, logging, and networking
 * cleanly separated from Android UI components.
 */
class ServiceContainer(
    val apiConfig: ApiConfig = EnvironmentConfigProvider.current(),
) {
    val logger: AppLogger = AndroidAppLogger(
        minLevel = if (apiConfig.enableVerboseLogging) LogLevel.DEBUG else LogLevel.INFO,
    )

    val apiClient: ApiClient = ApiClientFactory.create(
        config = apiConfig,
        logger = logger,
    )
}
