package com.synapseai.mobile.core.model

/**
 * Standardized error categories shared across future HTTP, pairing, WebSocket, and voice clients.
 */
enum class ApiErrorCode {
    NOT_CONFIGURED,
    NO_INTERNET,
    TIMEOUT,
    UNAUTHORIZED,
    FORBIDDEN,
    NOT_FOUND,
    CONFLICT,
    VALIDATION_ERROR,
    RATE_LIMITED,
    SERVER_ERROR,
    SERIALIZATION_ERROR,
    UNKNOWN,
}

/**
 * Immutable common error model decoupled from Retrofit/OkHttp exceptions.
 */
data class ApiError(
    val code: ApiErrorCode,
    val message: String,
    val httpStatus: Int? = null,
    val retryable: Boolean = false,
    val details: Map<String, String> = emptyMap(),
)
