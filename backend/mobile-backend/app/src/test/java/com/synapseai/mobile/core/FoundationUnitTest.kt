package com.synapseai.mobile.core

import com.synapseai.mobile.core.config.ApiConfig
import com.synapseai.mobile.core.config.ApiEndpoints
import com.synapseai.mobile.core.config.AppEnvironment
import com.synapseai.mobile.core.logging.AppLogger
import com.synapseai.mobile.core.logging.LogLevel
import com.synapseai.mobile.core.logging.LogSanitizer
import com.synapseai.mobile.core.model.ApiErrorCode
import com.synapseai.mobile.core.model.ApiResponse
import com.synapseai.mobile.core.network.ApiRequest
import com.synapseai.mobile.core.network.HttpMethod
import com.synapseai.mobile.core.network.NetworkErrorMapper
import com.synapseai.mobile.core.network.UnconfiguredApiClient
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.net.SocketTimeoutException
import java.net.UnknownHostException

class FoundationUnitTest {

    private class RecordingLogger(override val minLevel: LogLevel = LogLevel.DEBUG) : AppLogger {
        val entries = mutableListOf<String>()
        override fun log(level: LogLevel, tag: String, message: String, throwable: Throwable?) {
            if (level.priority >= minLevel.priority) {
                entries += "${level.name}/$tag: $message"
            }
        }
    }

    private val devConfig = ApiConfig(
        environment = AppEnvironment.DEV,
        apiBaseUrl = "http://10.0.2.2:8080/api/v1/",
        wsBaseUrl = "ws://10.0.2.2:8080/ws",
        connectTimeoutMs = 15_000L,
        readTimeoutMs = 20_000L,
        writeTimeoutMs = 20_000L,
        enableVerboseLogging = true,
        apiClientVersion = "0.1.0-m1.1-dev",
    )

    @Test
    fun resolveEndpointNormalizesSlashes() {
        assertEquals(
            "http://10.0.2.2:8080/api/v1/auth/device/register",
            devConfig.endpointUrl("/" + ApiEndpoints.Auth.REGISTER_DEVICE),
        )
        assertTrue(devConfig.isPlaceholderEndpoint)
    }

    @Test
    fun environmentParsingDefaultsToDev() {
        assertEquals(AppEnvironment.PROD, AppEnvironment.fromKey("prod"))
        assertEquals(AppEnvironment.DEV, AppEnvironment.fromKey("unknown"))
        assertTrue(AppEnvironment.PROD.isProduction)
        assertFalse(AppEnvironment.DEV.isProduction)
    }

    @Test
    fun unconfiguredClientReturnsFailureWithoutFakingSuccess() {
        val logger = RecordingLogger()
        val client = UnconfiguredApiClient(devConfig, logger)
        val result = client.execute(ApiRequest(HttpMethod.GET, ApiEndpoints.HEALTH))

        assertTrue(result.isFailure)
        assertEquals(ApiErrorCode.NOT_CONFIGURED, result.errorOrNull()?.code)
        assertEquals(1, logger.entries.size)
    }

    @Test
    fun networkErrorMapperTranslatesHttpAndExceptions() {
        val unauthorized = NetworkErrorMapper.fromHttpStatus(401)
        assertEquals(ApiErrorCode.UNAUTHORIZED, unauthorized.code)
        assertFalse(unauthorized.retryable)

        val serverError = NetworkErrorMapper.fromHttpStatus(503)
        assertEquals(ApiErrorCode.SERVER_ERROR, serverError.code)
        assertTrue(serverError.retryable)

        assertEquals(
            ApiErrorCode.TIMEOUT,
            NetworkErrorMapper.fromThrowable(SocketTimeoutException("timeout")).code,
        )
        assertEquals(
            ApiErrorCode.NO_INTERNET,
            NetworkErrorMapper.fromThrowable(UnknownHostException("host")).code,
        )
    }

    @Test
    fun apiResponseMapTransformsSuccessOnly() {
        val ok: ApiResponse<Int> = ApiResponse.Success(21).map { it * 2 }
        assertEquals(42, ok.getOrNull())

        val fail: ApiResponse<Int> = ApiResponse.Failure(NetworkErrorMapper.fromHttpStatus(404))
        assertTrue(fail.map { it * 2 }.isFailure)
    }

    @Test
    fun logSanitizerRedactsSensitiveFields() {
        val raw = "token=abc123 authorization: BearerXYZ password=secretval ok=true"
        val clean = LogSanitizer.redact(raw)
        assertFalse(clean.contains("abc123"))
        assertFalse(clean.contains("BearerXYZ"))
        assertFalse(clean.contains("secretval"))
        assertTrue(clean.contains("ok=true"))
    }
}
