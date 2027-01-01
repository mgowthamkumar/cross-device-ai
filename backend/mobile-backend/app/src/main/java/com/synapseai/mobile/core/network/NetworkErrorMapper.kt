package com.synapseai.mobile.core.network

import com.synapseai.mobile.core.model.ApiError
import com.synapseai.mobile.core.model.ApiErrorCode
import java.io.IOException
import java.net.SocketTimeoutException
import java.net.UnknownHostException

/**
 * Centralized mapping from raw HTTP status codes and transport exceptions into [ApiError].
 * Ready to be shared by future Retrofit/OkHttp interceptors and service adapters.
 */
object NetworkErrorMapper {

    fun fromHttpStatus(statusCode: Int, serverMessage: String? = null): ApiError {
        val fallback = serverMessage?.takeIf { it.isNotBlank() }
        return when (statusCode) {
            400, 422 -> ApiError(
                code = ApiErrorCode.VALIDATION_ERROR,
                message = fallback ?: "Request validation failed.",
                httpStatus = statusCode,
                retryable = false,
            )
            401 -> ApiError(
                code = ApiErrorCode.UNAUTHORIZED,
                message = fallback ?: "Authentication required or session expired.",
                httpStatus = statusCode,
                retryable = false,
            )
            403 -> ApiError(
                code = ApiErrorCode.FORBIDDEN,
                message = fallback ?: "Device does not have permission for this action.",
                httpStatus = statusCode,
                retryable = false,
            )
            404 -> ApiError(
                code = ApiErrorCode.NOT_FOUND,
                message = fallback ?: "Requested backend resource was not found.",
                httpStatus = statusCode,
                retryable = false,
            )
            409 -> ApiError(
                code = ApiErrorCode.CONFLICT,
                message = fallback ?: "Resource conflict occurred.",
                httpStatus = statusCode,
                retryable = false,
            )
            429 -> ApiError(
                code = ApiErrorCode.RATE_LIMITED,
                message = fallback ?: "Too many requests. Retry shortly.",
                httpStatus = statusCode,
                retryable = true,
            )
            in 500..599 -> ApiError(
                code = ApiErrorCode.SERVER_ERROR,
                message = fallback ?: "Backend service error ($statusCode).",
                httpStatus = statusCode,
                retryable = true,
            )
            else -> ApiError(
                code = ApiErrorCode.UNKNOWN,
                message = fallback ?: "Unexpected HTTP error ($statusCode).",
                httpStatus = statusCode,
                retryable = false,
            )
        }
    }

    fun fromThrowable(throwable: Throwable): ApiError = when (throwable) {
        is SocketTimeoutException -> ApiError(
            code = ApiErrorCode.TIMEOUT,
            message = "Network request timed out.",
            retryable = true,
        )
        is UnknownHostException -> ApiError(
            code = ApiErrorCode.NO_INTERNET,
            message = "Unable to resolve host. Check connectivity and backend URL.",
            retryable = true,
        )
        is IOException -> ApiError(
            code = ApiErrorCode.NO_INTERNET,
            message = throwable.message?.takeIf { it.isNotBlank() } ?: "Network I/O error.",
            retryable = true,
        )
        is IllegalArgumentException -> ApiError(
            code = ApiErrorCode.VALIDATION_ERROR,
            message = throwable.message?.takeIf { it.isNotBlank() } ?: "Invalid request input.",
            retryable = false,
        )
        else -> ApiError(
            code = ApiErrorCode.UNKNOWN,
            message = throwable.message?.takeIf { it.isNotBlank() } ?: "Unexpected client error.",
            retryable = false,
        )
    }
}
