package com.synapseai.mobile.core.network

/**
 * Transport-agnostic HTTP method set prepared for future Retrofit/OkHttp adapters.
 */
enum class HttpMethod {
    GET,
    POST,
    PUT,
    PATCH,
    DELETE,
}

/**
 * Immutable request descriptor decoupled from any specific HTTP library.
 */
data class ApiRequest(
    val method: HttpMethod,
    val path: String,
    val queryParams: Map<String, String> = emptyMap(),
    val headers: Map<String, String> = emptyMap(),
    val body: String? = null,
)
