package com.synapseai.mobile.core.network

import com.synapseai.mobile.core.config.ApiConfig
import com.synapseai.mobile.core.model.ApiResponse

/**
 * Centralised API client interface designed for future Retrofit / OkHttp implementations.
 *
 * UI and domain code depend on this interface rather than concrete HTTP libraries.
 */
interface ApiClient {
    val config: ApiConfig
    val isConfigured: Boolean

    fun execute(request: ApiRequest): ApiResponse<String>
}
