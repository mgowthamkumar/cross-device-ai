package com.synapseai.mobile.core.logging

/**
 * Severity levels for centralized logging across the mobile backend app.
 */
enum class LogLevel(val priority: Int) {
    VERBOSE(2),
    DEBUG(3),
    INFO(4),
    WARN(5),
    ERROR(6),
}
