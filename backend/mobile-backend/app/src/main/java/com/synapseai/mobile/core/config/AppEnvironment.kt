package com.synapseai.mobile.core.config

/**
 * Supported runtime environments configured via Gradle product flavors (`dev`, `prod`).
 */
enum class AppEnvironment(val key: String) {
    DEV("DEV"),
    PROD("PROD");

    val isProduction: Boolean
        get() = this == PROD

    companion object {
        fun fromKey(raw: String?): AppEnvironment =
            entries.firstOrNull { it.key.equals(raw?.trim(), ignoreCase = true) } ?: DEV
    }
}
