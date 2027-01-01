package com.synapseai.mobile.core.model

/**
 * Metadata attached to API responses for tracing and diagnostics.
 */
data class ApiMeta(
    val requestId: String,
    val timestampEpochMs: Long,
    val source: String = "local",
)

/**
 * Common sealed response wrapper returned by all future API client operations.
 */
sealed interface ApiResponse<out T> {
    val meta: ApiMeta?

    data class Success<out T>(
        val data: T,
        override val meta: ApiMeta? = null,
    ) : ApiResponse<T>

    data class Failure(
        val error: ApiError,
        override val meta: ApiMeta? = null,
    ) : ApiResponse<Nothing>

    val isSuccess: Boolean
        get() = this is Success

    val isFailure: Boolean
        get() = this is Failure

    fun getOrNull(): T? = (this as? Success)?.data

    fun errorOrNull(): ApiError? = (this as? Failure)?.error

    fun <R> map(transform: (T) -> R): ApiResponse<R> = when (this) {
        is Success -> Success(transform(data), meta)
        is Failure -> this
    }
}
