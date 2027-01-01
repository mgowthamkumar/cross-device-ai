package com.synapseai.mobile.core.network

import com.synapseai.mobile.core.config.ApiConfig
import com.synapseai.mobile.core.logging.AppLogger
import com.synapseai.mobile.core.model.ApiError
import com.synapseai.mobile.core.model.ApiErrorCode
import com.synapseai.mobile.core.model.ApiMeta
import com.synapseai.mobile.core.model.ApiResponse
import java.util.UUID

/**
 * Fail-safe [ApiClient] placeholder used during Phase M1.1.
 *
 * Intentionally makes NO live network calls and NEVER fabricates successful responses.
 */
class UnconfiguredApiClient(
    override val config: ApiConfig,
    private val logger: AppLogger,
) : ApiClient {

    override val isConfigured: Boolean = false

    override fun execute(request: ApiRequest): ApiResponse<String> {
        val targetUrl = config.endpointUrl(request.path)
        logger.w(
            tag = TAG,
            message = "Blocked ${request.method} $targetUrl — API transport not integrated in Phase M1.1.",
        )
        return ApiResponse.Failure(
            error = ApiError(
                code = ApiErrorCode.NOT_CONFIGURED,
                message = "API client is not yet connected (Phase M1.1 foundation only).",
                retryable = false,
                details = mapOf(
                    "environment" to config.environment.key,
                    "method" to request.method.name,
                    "path" to request.path,
                ),
            ),
            meta = ApiMeta(
                requestId = UUID.randomUUID().toString(),
                timestampEpochMs = System.currentTimeMillis(),
                source = "unconfigured-stub",
            ),
        )
    }

    private companion object {
        const val TAG = "ApiClient"
    }
}
