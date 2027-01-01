package com.synapseai.mobile.core.network

import com.synapseai.mobile.core.config.ApiConfig
import com.synapseai.mobile.core.logging.AppLogger

/**
 * Factory seam for constructing the active [ApiClient].
 *
 * In Phase M1.2+, swap [UnconfiguredApiClient] with an OkHttp/Retrofit-backed implementation
 * without changing callers in DI or feature layers.
 */
object ApiClientFactory {
    fun create(config: ApiConfig, logger: AppLogger): ApiClient =
        UnconfiguredApiClient(config = config, logger = logger)
}
